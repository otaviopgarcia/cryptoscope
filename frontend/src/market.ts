import type { Market } from "./data";

export const url =
  "https://raw.githubusercontent.com/otaviopgarcia/cryptoscope/market-data/market.json";
export const maxBytes = 512 * 1024;
const finite = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 1e24;
const text = (s: unknown, length: number) =>
  typeof s === "string" &&
  s.trim().length > 0 &&
  s.length <= length &&
  !/[\x00-\x1f\x7f]/.test(s);
const score = (n: number) => Number.isInteger(n) && n >= 0 && n <= 100;
const metrics = [
  "1h",
  "24h",
  "7d",
  "30d",
  "1y",
  "market_cap",
  "market_cap_rank",
  "total_volume",
  "low_24h",
  "high_24h",
] as const;

export function parseMarket(raw: string, now = Date.now()): Market {
  if (raw.length > maxBytes) throw Error("Cache excessivo");
  const d: Market = JSON.parse(raw);
  const time = (t: number) =>
    Number.isSafeInteger(t) && t > 0 && t <= now + 300000;
  const points = (a: unknown) =>
    Array.isArray(a) &&
    a.length >= 2 &&
    a.length <= 1500 &&
    a.every(
      (p, i) =>
        Array.isArray(p) &&
        p.length === 2 &&
        time(p[0]) &&
        finite(p[1]) &&
        p[1] > 0 &&
        (!i || a[i - 1][0] < p[0]),
    );
  const ids = new Set<string>();
  if (
    !time(d?.updated) ||
    !Array.isArray(d.coins) ||
    d.coins.length > 50 ||
    !Array.isArray(d.events) ||
    d.events.length > 50 ||
    !d.events.every(
      (e) =>
        text(e?.symbol, 32) &&
        score(e.score) &&
        time(e.time) &&
        e.time <= d.updated &&
        finite(e.change),
    ) ||
    (d.usd !== undefined && !points(d.usd))
  )
    throw Error("Leitura inválida");
  for (const c of d.coins) {
    if (
      !text(c?.id, 128) ||
      !/^[a-z0-9][a-z0-9._-]*$/.test(c.id) ||
      ids.has(c.id) ||
      !text(c.name, 128) ||
      !text(c.symbol, 32) ||
      !text(c.last_updated, 40) ||
      !time(Date.parse(c.last_updated)) ||
      !finite(c.current_price) ||
      c.current_price <= 0 ||
      (c.score != null && !score(c.score)) ||
      !metrics.every((k) => c[k] == null || finite(c[k]))
    )
      throw Error("Ativo inválido");
    ids.add(c.id);
    if (
      typeof c.image !== "string" ||
      c.image.length > 512 ||
      !/^https:\/\/coin-images\.coingecko\.com\/coins\/images\/\d+\/large\/[\w.%()+-]+(?:\?\d+)?$/.test(
        c.image,
      )
    )
      c.image = "";
  }
  for (const id of ["bitcoin", "ethereum"]) {
    if (!ids.has(id)) throw Error("Mercado incompleto");
    for (const days of [1, 30, 365]) {
      const history = d[`${id}-${days}`];
      if (history !== undefined && !points(history))
        throw Error("Histórico inválido");
    }
  }
  return d;
}

export async function requestMarket(): Promise<Market> {
  const response = await fetch(url, {
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(12000),
  });
  // GitHub Raw serves JSON as text/plain. Validate the body itself.
  if (
    response.status !== 200 ||
    !response.body ||
    Number(response.headers.get("content-length")) > maxBytes
  ) {
    await response.body?.cancel();
    throw Error("Resposta inválida");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0,
    raw = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw Error("Resposta excessiva");
      raw += decoder.decode(value, { stream: true });
    }
    return parseMarket(raw + decoder.decode());
  } finally {
    await reader.cancel();
  }
}
