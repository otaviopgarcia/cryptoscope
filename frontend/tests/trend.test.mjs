import { test } from "node:test";
import assert from "node:assert/strict";
import { compareWeeks, direction, dollarChange } from "../src/trend.ts";
const day = 86400000;
const rows = Array.from({ length: 366 }, (_, i) => [i * day, 100 + i * 3]);
test("classifica movimentos opostos, mistos e ausentes", () => {
  assert.equal(direction(1, 2), "up");
  assert.equal(direction(-3, -1), "down");
  assert.equal(direction(10, -3), "mixed");
  assert.equal(direction(0.3, 0.4), "mixed");
  assert.equal(direction(0.3, 0.4, true), "up");
  assert.equal(direction(null, 3), "missing");
});
test("não usa dados posteriores à referência", () => {
  const ref = 200 * day;
  const past = compareWeeks(rows.slice(0, 201), "up", false, ref);
  assert.deepEqual(past, compareWeeks(rows, "up", false, ref));
  assert.equal(past.similar.length, 24);
  assert.ok(past.similar.every((r) => r > 0));
  assert.equal(compareWeeks(rows, "down", false, ref).similar.length, 0);
});
test("não conta valores parciais, intervalos sem preço ou histórico antigo", () => {
  assert.equal(compareWeeks([], "mixed", false, day).all.length, 0);
  assert.equal(compareWeeks(rows, "up", false, 380 * day).all.length, 0);
  const closed = compareWeeks(rows, "up", false, 365 * day);
  assert.deepEqual(
    compareWeeks([...rows, [365.4 * day, 1]], "up", false, 365.5 * day),
    closed,
  );
  assert.ok(
    compareWeeks(
      rows.filter(([t]) => t !== 358 * day),
      "up",
      false,
      365 * day,
    ).all.length < closed.all.length,
  );
});

test("dólar usa o último dia útil disponível sem encurtar a janela", () => {
  const quotes = [
    [0, 5],
    [28 * day, 5.25],
    [37 * day, 5.5],
  ];
  assert.ok(Math.abs(dollarChange(quotes, 7) - 100 * (5.5 / 5.25 - 1)) < 1e-9);
  assert.ok(Number.isNaN(dollarChange(quotes, 30)));
  assert.ok(Number.isNaN(dollarChange(quotes, 90)));
  assert.equal(compareWeeks(rows, "up", false, NaN).all.length, 0);
});
