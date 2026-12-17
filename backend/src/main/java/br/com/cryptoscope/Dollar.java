package br.com.cryptoscope;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.TreeMap;

final class Dollar {
    private static final String SOURCE =
            "https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados?formato=json";
    static final ZoneId BRT = ZoneId.of("America/Sao_Paulo");
    static final DateTimeFormatter BR = DateTimeFormatter.ofPattern("dd/MM/uuuu")
            .withResolverStyle(java.time.format.ResolverStyle.STRICT);

    static ArrayNode parse(JsonNode rows, LocalDate today) {
        var daily = new TreeMap<LocalDate,BigDecimal>();
        for (var row : rows) {
            var day = LocalDate.parse(row.path("data").asText(), BR);
            var rate = new BigDecimal(row.path("valor").asText());
            if (rate.signum()<=0 || day.isAfter(today)) throw new IllegalArgumentException("Dólar inválido");
            daily.put(day,rate);
        }
        if (daily.size()<2) throw new IllegalArgumentException("Série de câmbio incompleta");
        var output = Collector.JSON.createArrayNode();
        // Noon is a date anchor, not an intraday quote.
        daily.forEach((day,rate)->output.addArray()
                .add(day.atTime(12,0).atZone(BRT).toInstant().toEpochMilli()).add(rate));
        return output;
    }

    static void update(HttpClient http, ObjectNode data, long now) throws Exception {
        var local = Instant.ofEpochMilli(now).atZone(BRT);
        var day = local.toLocalDate();
        var old = data.path("usd");
        if (old.size()>0) {
            var last = Instant.ofEpochMilli(old.get(old.size()-1).get(0).asLong()).atZone(BRT).toLocalDate();
            if (!last.isBefore(day) || local.getDayOfWeek().getValue()>5 || local.getHour()<13) return;
        }
        if (now-data.path("usdAttempt").asLong()<7200000) return;
        data.put("usdAttempt",now);
        String path = SOURCE+"&dataInicial="+BR.format(day.minusDays(410))+"&dataFinal="+BR.format(day);
        var req = HttpRequest.newBuilder(URI.create(path)).timeout(Duration.ofSeconds(25))
                .header("Accept","application/json").header("User-Agent","CryptoScope/1.0").build();
        var response = http.send(req,HttpResponse.BodyHandlers.ofString());
        if(response.statusCode()!=200) throw new IllegalStateException("BCB HTTP "+response.statusCode());
        var series = parse(Collector.JSON.readTree(response.body()),day);
        if(series.size()<220 || series.get(0).get(0).asLong()>now-365L*86400000
                || (old.size()>0 && series.get(series.size()-1).get(0).asLong()<old.get(old.size()-1).get(0).asLong()))
            throw new IllegalStateException("Histórico parcial do BCB");
        data.set("usd",series);
    }
}
