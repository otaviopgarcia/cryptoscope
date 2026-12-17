type Point = [number, number];
const day = 86400000;
export const labels = {
  up: "Alta",
  down: "Baixa",
  mixed: "Indefinida",
  missing: "Sem dados",
};
export type Direction = keyof typeof labels;

export function direction(week: number, month: number, fx = false): Direction {
  if (!Number.isFinite(week) || !Number.isFinite(month)) return "missing";
  const threshold = fx ? 0.25 : 1;
  if (week >= threshold && month >= threshold) return "up";
  if (week <= -threshold && month <= -threshold) return "down";
  return "mixed";
}

export function dollarChange(quotes: Point[], days: number) {
  const current = quotes.at(-1);
  if (!current) return NaN;
  const target = current[0] - days * day;
  const base = quotes.findLast(([time]) => time <= target);
  if (!base || target - base[0] > 4 * day || base[1] <= 0) return NaN;
  return 100 * (current[1] / base[1] - 1);
}

// Only closed, consecutive weekly intervals. No price after t enters its signal.
export function compareWeeks(
  history: Point[],
  signal: Direction,
  fx: boolean,
  asOf: number,
) {
  const daily = new Map<number, number>();
  if (!Number.isFinite(asOf)) return { all: [], similar: [] };
  for (const [time, value] of history) {
    if (
      !Number.isFinite(value) ||
      value <= 0 ||
      time > asOf ||
      time < asOf - 366 * day
    )
      continue;
    if (!fx && time % day !== 0) continue;
    daily.set(Math.floor(time / day), value);
  }
  const end = Math.max(...daily.keys());
  const reference = (t: number) => {
    for (let i = 0; i <= (fx ? 4 : 0); i++) {
      const v = daily.get(t - i);
      if (v != null) return v;
    }
  };
  const all: number[] = [],
    similar: number[] = [];
  if (
    !Number.isFinite(end) ||
    asOf / day - end > (fx ? 5 : 2) ||
    signal === "missing"
  )
    return { all, similar };
  for (let t = end - 7; t >= end - 336; t -= 7) {
    const price = daily.get(t),
      last = daily.get(t + 7),
      week = reference(t - 7),
      month = reference(t - 30);
    if (!price || !last || !week || !month) continue;
    const trend = direction(
      (price / week - 1) * 100,
      (price / month - 1) * 100,
      fx,
    );
    const result = (last / price - 1) * 100;
    all.push(result);
    if (signal === trend) similar.push(result);
  }
  return { all, similar };
}
