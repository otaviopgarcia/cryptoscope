package br.com.cryptoscope;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;
import java.time.Instant;

class CollectorTest {
    long t=Instant.parse("2026-12-01T00:00:00Z").toEpochMilli();

    @Test void month() {
        var u=Collector.JSON.createObjectNode();
        for(String id:Collector.CORE) for(int interval:new int[]{60,360,1440})
            Collector.reserve(u,id+"-"+(interval==60?1:interval==360?30:365),t-1,interval);
        for(int n=0;n<31*144;n++){
            long now=t+n*600000L;
            Collector.reserve(u,"market",now,10);
            for(String id:Collector.CORE) for(int interval:new int[]{60,360,1440})
                Collector.reserve(u,id+"-"+(interval==60?1:interval==360?30:365),now,interval);
            assertFalse(Collector.reserve(u,"market",now,10));
        }
        assertEquals(6262,u.get("calls").asInt());
        u.put("calls",8000);
        assertFalse(Collector.reserve(u,"new",t,10));
        assertTrue(Collector.reserve(u,"market",t+31*24*Radar.HOUR,10));
        assertEquals(1,u.get("calls").asInt());
    }

    @Test void confirmationAndCooldown() throws Exception {
        var state=Collector.JSON.createObjectNode();
        var coins=Collector.JSON.createArrayNode();
        var c=coins.addObject().put("id","test").put("symbol","test").put("total_volume",6e8)
                .put("1h",1).put("24h",8).put("7d",10).put("market_cap",2e10)
                .put("low_24h",100).put("high_24h",110);
        Radar.evaluate(state,coins,t);
        assertFalse(c.has("score"));
        c.put("total_volume",1e9);
        t+=24*Radar.HOUR;
        Radar.evaluate(state,coins,t);
        assertEquals(0,state.get("events").size());
        Radar.evaluate(state,coins,t+600000);
        assertEquals(1,state.get("events").size());
        Radar.evaluate(state,coins,t+1200000);
        assertEquals(1,state.get("events").size());
    }
}
