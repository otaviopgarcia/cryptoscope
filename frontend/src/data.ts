import snapshot from "./initial.json";
export type Coin = {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number;
  total_volume: number;
  market_cap: number;
  high_24h: number;
  low_24h: number;
  market_cap_rank: number;
  last_updated: string;
  score?: number;
  ratio?: number;
  "1h": number;
  "24h": number;
  "7d": number;
  "30d": number;
  "1y": number;
};
export type Point = [number, number];
export type Notice = {
  symbol: string;
  score: number;
  time: number;
  change: number;
};
export type Market = {
  updated: number;
  coins: Coin[];
  events: Notice[];
} & Record<`${string}-${number}`, Point[]>;
export const initial = snapshot as unknown as Market;
export const url =
  "https://raw.githubusercontent.com/otaviopgarcia/cryptoscope/market-data/market.json";
const numeric = (x: number, digits = 2) =>
  x.toLocaleString("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
export const money = (x: number) =>
  Number.isFinite(x)
    ? "R$ " +
      numeric(
        x,
        x >= 1 ? 2 : Math.min(10, Math.max(4, 3 - Math.floor(Math.log10(x)))),
      )
    : "—";
export const percent = (n: number) =>
  Number.isFinite(n) ? (n > 0 ? "+" : "") + numeric(n) + "%" : "—";
export const volume = (n: number) =>
  Number.isFinite(n)
    ? "R$ " +
      new Intl.NumberFormat("pt-BR", {
        notation: "compact",
        maximumFractionDigits: 2,
      }).format(n)
    : "—";
export const date = (time: number, hour = true) =>
  new Date(time).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    ...(hour ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
export const core = ["bitcoin", "ethereum"];
export const colors = ["#f6a641", "#8f9fff"];
export const periods = [1, 7, 30, 90, 365];
export const labels = ["24h", "7d", "30d", "90d", "1a"];
export function series(data: Market, c: Coin, days: number): Point[] {
  const key = days === 1 ? 1 : days <= 30 ? 30 : 365;
  const end = Date.parse(c.last_updated);
  const start = end - days * 86400000;
  const points = (data[`${c.id}-${key}`] || []).filter(
    ([t]) => t >= start && t < end,
  );
  return [...points, [end, c.current_price]];
}
export function toChange(points: Point[]): Point[] {
  return points.map(([t, v]) => [t, 100 * (v / points[0][1] - 1)]);
}
