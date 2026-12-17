package br.com.cryptoscope;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import java.net.URI;
import java.net.http.*;
import java.nio.file.*;
import java.time.*;
import java.util.*;
import java.math.RoundingMode;

@SpringBootApplication
public class Collector implements CommandLineRunner {
    static final ObjectMapper JSON = new ObjectMapper();
    static final List<String> CORE = List.of("bitcoin","ethereum");
    static final String BASE = "https://api.coingecko.com/api/v3/coins/";
    static final int CAP = 8000;
    final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    final long now = System.currentTimeMillis();
    final Path dir = Path.of(System.getenv().getOrDefault("STATE_DIR", "state"));
    final Path budget = dir.resolve("usage.json");
    final Path snapshot = dir.resolve("market.json");
    ObjectNode usage, data;

    public static void main(String[] args) {
        SpringApplication.run(Collector.class, args).close();
    }

    static ObjectNode load(Path path) throws Exception {
        return Files.exists(path) ? (ObjectNode) JSON.readTree(path.toFile()) : JSON.createObjectNode();
    }

    static void save(Path path, JsonNode value) throws Exception {
        Path tmp = path.resolveSibling(path.getFileName()+".tmp");
        JSON.writeValue(tmp.toFile(), value);
        Files.move(tmp, path, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
    }

    static boolean reserve(ObjectNode usage, String key, long time, int minutes) {
        String month = YearMonth.from(Instant.ofEpochMilli(time).atZone(ZoneOffset.UTC)).toString();
        if (!month.equals(usage.path("month").asText())) {
            usage.put("calls",0);
            usage.put("month",month);
        }
        int count = usage.path("calls").asInt();
        // Different UTC windows prevent all six historical calls hitting one runner.
        int offset = switch (key) {
            case "bitcoin-1" -> 10;
            case "ethereum-1" -> 20;
            case "bitcoin-30" -> 30;
            case "ethereum-30" -> 40;
            case "bitcoin-365" -> 50;
            case "ethereum-365" -> 60;
            default -> 0;
        };
        long slot = Math.floorDiv(time - offset * 60000L, minutes * 60000L);
        if (count >= CAP || usage.path(key).asLong(-1) >= slot) return false;
        usage.put(key,slot);
        usage.put("calls",count+1);
        return true;
    }

    JsonNode query(String id, String path, int minutes) throws Exception {
        if (!reserve(usage,id,now,minutes)) return null;
        if (minutes>10 && System.getenv("GITHUB_ACTIONS")!=null) Thread.sleep(13000);
        save(budget,usage);
        var request = HttpRequest.newBuilder(URI.create(BASE+path)).timeout(Duration.ofSeconds(22))
                .header("Accept","application/json").header("User-Agent","CryptoScope/1.0");
        String key = System.getenv("COINGECKO_DEMO_KEY");
        if (key!=null && !key.isBlank()) request.header("x-cg-demo-api-key",key);
        var response = http.send(request.build(), HttpResponse.BodyHandlers.ofString());
        if (response.statusCode()!=200) throw new IllegalStateException(id+" HTTP "+response.statusCode());
        return JSON.readTree(response.body());
    }

    void markets(JsonNode rows) {
        if (!rows.isArray() || rows.isEmpty()) throw new IllegalArgumentException("Mercado indisponível");
        var coins = JSON.createArrayNode();
        for (JsonNode row : rows) {
            if (!(row.path("current_price").asDouble()>0)) continue;
            var c = coins.addObject();
            for (String field:List.of("id","name","symbol","image","current_price","market_cap","total_volume",
                    "high_24h","low_24h","last_updated","market_cap_rank")) c.set(field,row.path(field));
            for(String p:List.of("1h","24h","7d","30d","1y"))
                c.set(p,row.path("price_change_percentage_"+p+"_in_currency"));
        }
        for (String id:CORE) if (coins.findValuesAsText("id").stream().noneMatch(id::equals))
            throw new IllegalStateException("Falta "+id);
        long stamp = Instant.parse(coins.get(0).get("last_updated").asText()).toEpochMilli();
        if (stamp <= data.path("updated").asLong()) return;
        Radar.evaluate(data,coins,stamp);
        data.set("coins",coins);
        data.put("updated",stamp);
    }

    void history(String id, JsonNode response) {
        var prices = response.path("prices");
        if (prices.size()<2) throw new IllegalArgumentException(id);
        var points = JSON.createArrayNode();
        for (var p : prices) if(p.path(0).asLong()>0 && p.path(1).asDouble()>0)
            points.addArray().add(p.get(0).asLong()).add(p.get(1).decimalValue().setScale(2,RoundingMode.HALF_UP));
        if(points.size()>1) data.set(id,points);
    }

    @Override public void run(String... args) throws Exception {
        Files.createDirectories(dir);
        usage=load(budget);
        data=load(snapshot);
        var source=System.getenv("IMPORT_DIR");
        boolean failed=false;
        try {
            JsonNode rows = source==null ? query("market",
                    "markets?vs_currency=brl&order=market_cap_desc&per_page=50&page=1&sparkline=false&price_change_percentage=1h,24h,7d,30d,1y",10)
                    : JSON.readTree(Path.of(source,"market.json").toFile());
            if(rows!=null) markets(rows);
        } catch(Exception ex) {
            System.err.println(ex.getMessage());
            failed=true;
        }
        for(int days:List.of(1,30,365)) for(String coin:CORE) {
            String id=coin+"-"+days;
            try {
                int interval = days==1?60:days==30?360:1440;
                var result=source==null ? query(id,coin+"/market_chart?vs_currency=brl&days="+days,interval)
                        : JSON.readTree(Path.of(source,id+".json").toFile());
                if(result!=null) history(id,result);
            } catch(Exception ex) {
                System.err.println(ex.getMessage());
                failed=true;
            }
        }
        if(source==null) {
            try { Dollar.update(http,data,now); }
            catch(Exception ex) { System.err.println("BCB: "+ex.getMessage()); failed=true; }
        }
        if(data.has("coins")) save(snapshot,data);
        if(failed) throw new IllegalStateException("Coleta incompleta. Dados anteriores preservados.");
    }
}
