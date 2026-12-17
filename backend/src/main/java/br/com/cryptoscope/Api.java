package br.com.cryptoscope;

import com.fasterxml.jackson.databind.JsonNode;
import java.io.IOException;
import java.net.URI;
import java.net.http.*;
import java.nio.ByteBuffer;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.concurrent.*;

final class Api {
    static final int LIMIT = 1024 * 1024;
    private static final String BASE = "https://api.coingecko.com/api/v3/coins/";

    static HttpRequest coinRequest(String path, String key) {
        var request = request(URI.create(BASE + path), 22);
        if (key != null && !key.isBlank()) {
            if (!key.matches("[a-zA-Z0-9_-]{1,128}"))
                throw new IllegalArgumentException("Configuração da CoinGecko inválida");
            request.header("x-cg-demo-api-key", key);
        }
        return request.build();
    }

    static HttpRequest.Builder request(URI uri, int seconds) {
        return HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(seconds))
                .header("Accept", "application/json").header("User-Agent", "CryptoScope/1.0");
    }

    static final class Status extends IOException {
        final int code;
        final String retryAfter;
        Status(int code, String retryAfter) {
            this.code = code;
            this.retryAfter = retryAfter;
        }

        long pauseUntil(long now) {
            long seconds;
            try {
                seconds = Long.parseLong(retryAfter);
            } catch (NumberFormatException ex) {
                try {
                    var until = ZonedDateTime.parse(retryAfter, DateTimeFormatter.RFC_1123_DATE_TIME);
                    seconds = Duration.between(Instant.ofEpochMilli(now), until.toInstant()).toSeconds() + 1;
                } catch (DateTimeException invalid) {
                    seconds = 600;
                }
            }
            return now + Math.clamp(seconds, 600L, 86400L) * 1000L;
        }
    }

    // Provider errors, malformed headers and JSON exceptions can include sensitive values.
    static String failure(String source, Exception error) {
        return source + (error instanceof Status s ? " HTTP " + s.code : " coleta indisponível");
    }

    static JsonNode fetch(HttpClient client, HttpRequest request) throws Exception {
        var pending = client.sendAsync(request, info -> new LimitedBody());
        try {
            var response = pending.get(request.timeout().orElseThrow().toMillis(), TimeUnit.MILLISECONDS);
            if (response.statusCode() != 200) throw new Status(response.statusCode(),
                    response.headers().firstValue("Retry-After").orElse(""));
            return Collector.JSON.readTree(response.body());
        } finally {
            pending.cancel(true);
        }
    }

    // Enforce the bound before buffering each chunk, even without Content-Length.
    static final class LimitedBody implements HttpResponse.BodySubscriber<byte[]> {
        private final HttpResponse.BodySubscriber<byte[]> body = HttpResponse.BodySubscribers.ofByteArray();
        private Flow.Subscription subscription;
        private int remaining = LIMIT;

        public CompletionStage<byte[]> getBody() { return body.getBody(); }
        public void onSubscribe(Flow.Subscription s) {
            subscription = s;
            body.onSubscribe(s);
        }
        public void onNext(List<ByteBuffer> buffers) {
            for (var buffer : buffers) {
                if (buffer.remaining() > remaining) {
                    subscription.cancel();
                    body.onError(new IOException("Resposta excessiva"));
                    return;
                }
                remaining -= buffer.remaining();
            }
            body.onNext(buffers);
        }
        public void onError(Throwable error) { body.onError(error); }
        public void onComplete() { body.onComplete(); }
    }
}
