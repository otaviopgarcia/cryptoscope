package br.com.cryptoscope;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import java.net.*;
import java.net.http.HttpClient;
import java.time.LocalDate;
import static org.junit.jupiter.api.Assertions.*;

class ApiTest {
    @Test void credentialsAreScopedAndErrorsRedacted() {
        var coin = Api.coinRequest("markets?vs_currency=brl","example-key");
        assertEquals("api.coingecko.com",coin.uri().getHost());
        assertFalse(coin.uri().toString().contains("example-key"));
        assertEquals("example-key",coin.headers().firstValue("x-cg-demo-api-key").orElseThrow());
        assertTrue(Api.coinRequest("markets",null).headers().firstValue("x-cg-demo-api-key").isEmpty());
        assertTrue(Api.request(URI.create("https://api.bcb.gov.br/"),25).build()
                .headers().firstValue("x-cg-demo-api-key").isEmpty());
        var error = assertThrows(IllegalArgumentException.class, () -> Api.coinRequest("markets","example-key\n"));
        assertFalse(error.getMessage().contains("example-key"));
        assertFalse(Api.failure("market",new Exception("sensitive")).contains("sensitive"));
        assertEquals("market HTTP 429",Api.failure("market",new Api.Status(429,"")));
    }

    @Test void throttlingPausesOnlyCoinGeckoAndDoesNotChargeSkippedCalls() {
        long now = java.time.Instant.parse("2026-01-01T00:00:00Z").toEpochMilli();
        var usage = Collector.JSON.createObjectNode();
        assertTrue(Collector.reserve(usage,"market",now,10));
        assertEquals(now+600000,new Api.Status(429,"invalid").pauseUntil(now));
        assertEquals(now+1201000,new Api.Status(429,"Thu, 1 Jan 2026 00:20:00 GMT").pauseUntil(now));
        usage.put("retryAt",new Api.Status(429,"1200").pauseUntil(now));
        assertFalse(Collector.reserve(usage,"bitcoin-365",now+600000,1440));
        assertEquals(1,usage.get("calls").asInt());
        assertTrue(Collector.reserve(usage,"bitcoin-365",now+1200000,1440));
        assertFalse(usage.has("retryAt"));
    }

    @Test void rejectsRedirectsAndOversizedChunkedBodies() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/", exchange -> {
            try (exchange) {
                String path = exchange.getRequestURI().getPath();
                if (path.equals("/redirect")) exchange.getResponseHeaders().add("Location","/ok");
                exchange.sendResponseHeaders(path.equals("/redirect") ? 302 : 200,0);
                try (var out = exchange.getResponseBody()) {
                    out.write("[]".getBytes());
                    if (path.equals("/large")) out.write(" ".repeat(Api.LIMIT).getBytes());
                }
            }
        });
        server.start();
        try (HttpClient client = new Collector().http) {
            String url = "http://127.0.0.1:" + server.getAddress().getPort();
            assertTrue(Api.fetch(client,Api.request(URI.create(url+"/ok"),3).build()).isArray());
            assertEquals(302,assertThrows(Api.Status.class,()-> Api.fetch(client,
                    Api.request(URI.create(url+"/redirect"),3).build())).code);
            var error = assertThrows(java.util.concurrent.ExecutionException.class,()-> Api.fetch(client,
                    Api.request(URI.create(url+"/large"),3).build()));
            assertTrue(error.getCause() instanceof java.io.IOException);
        } finally { server.stop(0); }
    }

    @Test void invalidUpdatesKeepPreviousData() throws Exception {
        var collector = new Collector();
        collector.data = Collector.JSON.createObjectNode();
        var series = Collector.JSON.readTree("{\"prices\":[[10,100],[20,200]]}");
        collector.history("bitcoin-1",series);
        var original = collector.data.deepCopy();
        var bad = Collector.JSON.readTree("{\"prices\":[[30,200],[20,100]]}");
        assertThrows(IllegalArgumentException.class,()->collector.history("bitcoin-1",bad));
        assertThrows(IllegalArgumentException.class,()->collector.markets(Collector.JSON.readTree(
                "[{\"current_price\":30,\"id\":\"bitcoin\",\"last_updated\":\"2026-01-01T00:00:00Z\",\"name\":{},\"symbol\":\"btc\"}]")));
        assertEquals(original,collector.data);
        assertThrows(IllegalArgumentException.class,()->Dollar.parse(Collector.JSON.readTree(
                "[{\"data\":\"01/01/2026\",\"valor\":\"1e9999\"}]"), LocalDate.of(2026,1,2)));
    }
}
