import { test } from "node:test";
import assert from "node:assert/strict";
import snapshot from "../src/initial.json" with { type: "json" };
import { maxBytes, parseMarket, requestMarket, url } from "../src/market.ts";

const raw = JSON.stringify(snapshot);
const now = snapshot.updated + 86400000;

test("valida a amostra e limita origens das imagens", () => {
  const d = parseMarket(raw, now);
  assert.equal(d.coins.length, 50);
  assert.ok(d.coins[0].image);
  d.coins[0].image = "https://example.org/test.png";
  assert.equal(parseMarket(JSON.stringify(d), now).coins[0].image, "");
});

test("rejeita cache corrompido, datas futuras e campos inválidos", () => {
  for (const change of [
    (d) => (d.events = null),
    (d) => (d.coins[0].symbol = []),
    (d) => (d.coins[0].current_price = 0),
    (d) => (d.coins[0].score = 101),
    (d) => (d.coins[0].last_updated = "invalid"),
    (d) => (d.coins[1].id = "bitcoin"),
    (d) => (d.updated = now + 3600000),
    (d) => (d.usd = [[1, 5]]),
    (d) =>
      (d["bitcoin-1"] = [
        [2, 1],
        [1, 1],
      ]),
    (d) =>
      (d["ethereum-30"] = [
        [1, 1],
        [2, -1],
      ]),
    (d) =>
      (d.events = [{ symbol: "btc", score: 80, change: 2, time: now + 1 }]),
  ]) {
    const data = JSON.parse(raw);
    change(data);
    assert.throws(() => parseMarket(JSON.stringify(data), now));
  }
});

test("uma leitura pública sem credenciais, redirecionamento ou referenciador", async (t) => {
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(raw),
  );
  t.mock.method(Date, "now", () => now);
  assert.equal((await requestMarket()).updated, snapshot.updated);
  assert.equal(mock.mock.callCount(), 1);
  const [address, options] = mock.mock.calls[0].arguments;
  assert.equal(address, url);
  assert.equal(options.redirect, "error");
  assert.equal(options.credentials, "omit");
  assert.equal(options.referrerPolicy, "no-referrer");
  assert.ok(options.signal);
});

test("bloqueia leituras parciais ou excessivas mesmo sem Content-Length", async (t) => {
  for (const response of [
    new Response(raw, { status: 206 }),
    new Response(raw, { status: 429 }),
    new Response(raw, { headers: { "Content-Length": maxBytes + 1 } }),
    new Response(raw + " ".repeat(maxBytes)),
  ]) {
    const mock = t.mock.method(globalThis, "fetch", async () => response);
    await assert.rejects(requestMarket());
    mock.mock.restore();
  }
});
