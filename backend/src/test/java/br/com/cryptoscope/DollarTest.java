package br.com.cryptoscope;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;
import java.time.*;

class DollarTest {
    @Test void preservePrecisionAndOrder() throws Exception {
        var d=LocalDate.of(2026,12,16);
        var rows=Collector.JSON.readTree("""
            [{"data":"16/12/2026","valor":"5.7691"},{"data":"15/12/2026","valor":"5.7868"}]
            """);
        var points=Dollar.parse(rows,d);
        assertEquals("5.7691",points.get(1).get(1).asText());
        assertEquals(d,Instant.ofEpochMilli(points.get(1).get(0).asLong()).atZone(Dollar.BRT).toLocalDate());
        assertThrows(IllegalArgumentException.class,()->Dollar.parse(rows,d.minusDays(1)));
        assertThrows(IllegalArgumentException.class,()->Dollar.parse(Collector.JSON.createArrayNode(),d));
    }
}
