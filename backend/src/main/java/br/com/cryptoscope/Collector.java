package br.com.cryptoscope;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import com.fasterxml.jackson.core.StreamReadConstraints;
import java.net.http.*;
import java.nio.file.*;
import java.time.*;
import java.util.*;
import java.math.RoundingMode;

@SpringBootApplication
public class Collector implements CommandLineRunner {
    static final ObjectMapper JSON = new ObjectMapper();
    static final List<String> CORE = List.of("bitcoin","ethereum");
    static {
        JSON.getFactory().setStreamReadConstraints(StreamReadConstraints.builder()
                .maxNestingDepth(16).maxStringLength(16384).maxNumberLength(64).build());
        JSON.enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);
    }
    static final int CAP = 8000;
    final HttpClient http = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NEVER).connectTimeout(Duration.ofSeconds(10)).build();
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
        if (usage.path("retryAt").asLong() > time) return false;
        usage.remove("retryAt");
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
        if (minutes>10) Thread.sleep(13000);
        save(budget,usage);
        try {
            return Api.fetch(http, Api.coinRequest(path, System.getenv("COINGECKO_DEMO_KEY")));
        } catch (Api.Status status) {
            if (status.code == 429) {
                usage.put("retryAt", status.pauseUntil(System.currentTimeMillis()));
                save(budget,usage);
            }
            throw status;
        }
    }

    static boolean positive(JsonNode n) {
        return n.isNumber() && n.asDouble() > 0 && n.asDouble() <= 1e24;
    }

    static String text(JsonNode row, String key, int limit) {
        var value = row.path(key);
        if (!value.isTextual() || value.textValue().isBlank() || value.textValue().length() > limit
                || value.textValue().chars().anyMatch(Character::isISOControl))
            throw new IllegalArgumentException("Texto inválido");
        return value.textValue();
    }

    static void metric(ObjectNode coin, String key, JsonNode value) {
        if (value.isNull() || value.isMissingNode()) coin.putNull(key);
        else if (value.isNumber() && Math.abs(value.asDouble()) <= 1e24) coin.set(key, value);
        else throw new IllegalArgumentException("Indicador inválido");
    }

    void markets(JsonNode rows) {
        if (!rows.isArray() || rows.isEmpty() || rows.size() > 50)
            throw new IllegalArgumentException("Mercado indisponível");
        var coins = JSON.createArrayNode();
        var ids = new HashSet<String>();
        for (JsonNode row : rows) {
            if (!positive(row.path("current_price"))) continue;
            String id = text(row,"id",128);
            if (!id.matches("[a-z0-9][a-z0-9._-]*") || !ids.add(id))
                throw new IllegalArgumentException("Ativo inválido");
            var updated = text(row,"last_updated",40);
            long time = Instant.parse(updated).toEpochMilli();
            if (time <= 0 || time > now + 300000) throw new IllegalArgumentException("Data inválida");
            var c = coins.addObject().put("id",id).put("name",text(row,"name",128))
                    .put("symbol",text(row,"symbol",32)).put("last_updated",updated);
            var image = row.path("image").asText("");
            c.put("image",image.length() <= 512 && image.startsWith("https://coin-images.coingecko.com/coins/images/")
                    ? image : "");
            for (String field:List.of("current_price","market_cap","total_volume","high_24h","low_24h","market_cap_rank"))
                metric(c,field,row.path(field));
            for(String p:List.of("1h","24h","7d","30d","1y"))
                metric(c,p,row.path("price_change_percentage_"+p+"_in_currency"));
        }
        if (!ids.containsAll(CORE)) throw new IllegalStateException("Mercado incompleto");
        long stamp = Instant.parse(coins.get(0).get("last_updated").asText()).toEpochMilli();
        if (stamp <= data.path("updated").asLong()) return;
        Radar.evaluate(data,coins,stamp);
        data.set("coins",coins);
        data.put("updated",stamp);
    }

    void history(String id, JsonNode response) {
        var prices = response.path("prices");
        if (!prices.isArray() || prices.size()<2 || prices.size()>1500) throw new IllegalArgumentException(id);
        var points = JSON.createArrayNode();
        long last = 0;
        for (var p : prices) {
            long time = p.path(0).asLong();
            if (!p.path(0).isIntegralNumber() || time <= last || time > now + 300000 || !positive(p.path(1)))
                throw new IllegalArgumentException(id);
            var value = p.get(1).decimalValue().setScale(2,RoundingMode.HALF_UP);
            if (value.signum() <= 0) throw new IllegalArgumentException(id);
            points.addArray().add(time).add(value);
            last = time;
        }
        var old = data.path(id);
        if (old.isEmpty() || last >= old.path(old.size()-1).path(0).asLong()) data.set(id,points);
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
            System.err.println(Api.failure("market",ex));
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
                System.err.println(Api.failure(id,ex));
                failed=true;
            }
        }
        if(source==null) {
            try { Dollar.update(http,data,now); }
            catch(Exception ex) { System.err.println(Api.failure("BCB",ex)); failed=true; }
        }
        if(data.has("coins")) save(snapshot,data);
        if(failed) throw new IllegalStateException("Coleta incompleta. Dados anteriores preservados.");
    }
}
