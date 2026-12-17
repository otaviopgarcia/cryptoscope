import { useState, useRef, useLayoutEffect } from "react";
import { date, money, percent, type Point } from "./data";

type Line = { name: string; color: string; points: Point[] };
export function Spark({ line }: { line: Line }) {
  const vs = line.points.map((p) => p[1]),
    low = Math.min(...vs),
    range = Math.max(...vs) - low || 1;
  return (
    <svg
      className="spark"
      viewBox="0 0 174 54"
      preserveAspectRatio="none"
      aria-label="Preço nas últimas 24 horas"
      role="img"
    >
      <polyline
        points={vs
          .map((v, i) =>
            [
              (i * 174) / (vs.length - 1 || 1),
              51 - ((v - low) * 48) / range,
            ].join(","),
          )
          .join(" ")}
        stroke={line.color}
        strokeWidth={1.6}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        fill="none"
      />
    </svg>
  );
}
export default function Chart({
  lines,
  days,
  dailyFx = false,
}: {
  dailyFx?: boolean;
  lines: Line[];
  days: number;
}) {
  const el = useRef<HTMLDivElement>(null),
    [w, setWidth] = useState(720),
    [hover, setHover] = useState<number | null>(null);
  useLayoutEffect(() => {
    let ro = new ResizeObserver(([e]) =>
      setWidth(Math.max(200, e.contentRect.width)),
    );
    ro.observe(el.current!);
    return () => ro.disconnect();
  }, []);
  const currency = dailyFx
    ? (value: number) =>
        "R$ " +
        value.toLocaleString("pt-BR", {
          minimumFractionDigits: 4,
          maximumFractionDigits: 4,
        })
    : money;
  const isPct = lines.length > 1,
    left = isPct ? 52 : 75,
    right = w - 12,
    h = 246,
    b = 14 + h;
  const values = lines.flatMap((l) => l.points.map((p) => p[1])),
    max = Math.max(...values),
    min = Math.min(...values);
  const step0 = (max - min || 1) / 5,
    base = 10 ** Math.floor(Math.log10(step0));
  const step =
    base *
    ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => x >= step0 / base) ?? 10);
  const lo = Math.floor(min / step) * step,
    hi = Math.ceil(max / step) * step || step;
  const t0 = Math.min(...lines.map((l) => l.points[0][0])),
    t1 = Math.max(...lines.map((l) => l.points.at(-1)![0]));
  const x = (t: number) => left + ((t - t0) / (t1 - t0 || 1)) * (right - left),
    y = (v: number) => b - (h * (v - lo)) / (hi - lo || 1);
  const amount = w < 500 ? 4 : 7;
  const fmt = (t: number) => (days === 1 ? date(t).slice(-5) : date(t, false));
  const t =
    hover === null
      ? null
      : t0 +
        Math.min(1, Math.max(0, (hover - left) / (right - left))) * (t1 - t0);
  const nearest = (l: Line) =>
    l.points.reduce((a, p) =>
      Math.abs(p[0] - t!) < Math.abs(a[0] - t!) ? p : a,
    );
  if (lines.some((l) => l.points.length < 2))
    return <p>Histórico indisponível para o período.</p>;
  return (
    <div
      className="plot"
      ref={el}
      onPointerMove={(e) =>
        setHover(e.clientX - e.currentTarget.getBoundingClientRect().left)
      }
      onPointerLeave={() => setHover(null)}
      onBlur={() => setHover(null)}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Escape") setHover(null);
        if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
          e.preventDefault();
          setHover(
            Math.max(
              left,
              Math.min(
                right,
                (hover ?? right) +
                  ((e.key === "ArrowRight" ? 1 : -1) * (right - left)) /
                    (lines[0].points.length - 1),
              ),
            ),
          );
        }
      }}
    >
      <svg
        role="img"
        aria-label={lines
          .map(
            (l) =>
              l.name + " " + (isPct ? percent : currency)(l.points.at(-1)![1]),
          )
          .join(", ")}
        width="100%"
        height="298"
      >
        {Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => {
          const v = lo + i * step;
          return (
            <g key={i}>
              <text x={left - 12} y={y(v) + 4} textAnchor="end">
                {v.toLocaleString("pt-BR", {
                  maximumFractionDigits: dailyFx ? 4 : 3,
                })}
                {isPct ? "%" : ""}
              </text>
              <line
                x1={left}
                x2={right}
                y1={y(v)}
                y2={y(v)}
                stroke={isPct && Math.abs(v) < 1e-9 ? "#515762" : "#292e36"}
                strokeDasharray={
                  isPct && Math.abs(v) < 1e-9 ? "4 3" : undefined
                }
              />
            </g>
          );
        })}
        {Array.from({ length: amount }, (_, i) => {
          const time = t0 + ((t1 - t0) * i) / (amount - 1);
          return (
            <text
              key={i}
              x={x(time)}
              y={289}
              textAnchor={
                i === 0 ? "start" : i === amount - 1 ? "end" : "middle"
              }
            >
              {fmt(time)}
            </text>
          );
        })}
        {lines.map((l) => (
          <polyline
            key={l.name}
            stroke={l.color}
            strokeWidth={1.9}
            fill="none"
            strokeLinejoin="round"
            points={l.points.map(([a, v]) => x(a) + "," + y(v)).join(" ")}
          />
        ))}
        {t !== null && (
          <line
            x1={x(t)}
            x2={x(t)}
            y1="6"
            y2={b}
            stroke="#858c99"
            strokeDasharray="4 4"
          />
        )}
        {lines.map((l) => {
          let p = t === null ? l.points.at(-1)! : nearest(l);
          return (
            <circle
              key={l.name}
              cx={x(p[0])}
              cy={y(p[1])}
              r={4}
              stroke="#13161a"
              strokeWidth="1.5"
              fill={l.color}
            />
          );
        })}
      </svg>
      {t !== null && (
        <div
          className="tip"
          style={{
            left: Math.max(
              0,
              Math.min(w - 174, x(t) > w / 2 ? x(t) - 186 : x(t) + 12),
            ),
          }}
        >
          {date(nearest(lines[0])[0], !dailyFx)}
          {lines.map((l) => (
            <div key={l.name} style={{ color: l.color }}>
              {l.name} <b>{(isPct ? percent : currency)(nearest(l)[1])}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
