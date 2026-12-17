package br.com.cryptoscope;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.*;

final class Radar {
    static final long HOUR = 3600000;
    static double unit(double x) {return Math.clamp(x,0d,1d);}

    static int score(JsonNode c, double btc, double priorVolume) {
        double daily = c.path("24h").asDouble();
        double volume = c.path("total_volume").asDouble();
        double cap = c.path("market_cap").asDouble();
        double range = c.path("high_24h").asDouble()/c.path("low_24h").asDouble()-1;
        double trend = (c.path("1h").asDouble()>0?5:0)+(daily>0?8:0)+(c.path("7d").asDouble()>0?7:0);
        return (int)Math.round(25*unit(volume/priorVolume-.5)+25*unit(.5+(daily-btc)/12)+trend
                + 7*unit(cap/1e10) + 8*unit(volume/5e8) + 15*unit(1-range/.20));
    }

    static void evaluate(ObjectNode state, ArrayNode coins, long now) {
        var baseline = state.withObject("/baseline");
        var events = state.withArray("/events");
        ObjectNode next = Collector.JSON.createObjectNode();
        double btc = 0;
        for(var coin:coins) if(coin.path("id").asText().equals("bitcoin")) btc=coin.path("24h").asDouble();
        for(var item:coins) {
            var coin=(ObjectNode)item;
            String id=coin.get("id").asText();
            var b=baseline.path(id);
            long age=now-b.path("time").asLong();
            double volume=coin.path("total_volume").asDouble();
            double reference=b.path("previous").asDouble();
            var record=next.putObject(id);
            record.put("last",now);
            record.put("alert",b.path("alert").asLong());
            if(age>=24*HOUR || b.isMissingNode()) {
                reference=age<=30*HOUR ? b.path("volume").asDouble():0;
                record.put("time",now).put("volume",volume);
            } else record.put("time",b.path("time").asLong()).put("volume",b.path("volume").asDouble());
            record.put("previous",reference);
            if(reference<=0 || volume<=0 || !coin.path("24h").isNumber() || !coin.path("7d").isNumber()
                    || !coin.path("1h").isNumber() || coin.path("low_24h").asDouble()<=0
                    || coin.path("high_24h").asDouble()<coin.path("low_24h").asDouble()
                    || coin.path("market_cap").asDouble()<=0) continue;
            int score=score(coin,btc,reference);
            coin.put("score",score).put("ratio",volume/reference);
            record.put("score",score);
            if(score>=80 && b.path("score").asInt()>=80 && now-b.path("last").asLong()<=30*60000
                    && now-b.path("alert").asLong()>=6*HOUR) {
                events.insertObject(0).put("symbol",coin.path("symbol").asText()).put("score",score)
                        .put("time",now).put("change",coin.path("24h").asDouble());
                record.put("alert",now);
            }
        }
        while(events.size()>50) events.remove(events.size()-1);
        state.set("baseline",next);
    }
}
