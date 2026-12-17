import { dollarChange } from "./trend";
import { TrendView } from "./TrendView";
import { useState } from "react";
import Chart from "./Chart";
import { percent, date, money, type Point } from "./data";
import seed from "./usd.json";

export const usdSource =
  "https://dadosabertos.bcb.gov.br/dataset/1-taxa-de-cambio---livre---dolar-americano-venda---diario";
export const fallback = seed as Point[];
const fx = (n: number) =>
  "R$ " +
  n.toLocaleString("pt-BR", {
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  });
const fullDate = (time: number) =>
  new Date(time).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
const windows = [7, 30, 90, 180, 365];
const change = (from: number, to: number) => 100 * (to / from - 1);

export default function Dollar({ quotes }: { quotes: Point[] }) {
  const [days, select] = useState(30);
  const [amount, edit] = useState("1000");
  const [last, rate] = quotes.at(-1)!;
  const previous = quotes.at(-2)![1];
  function slice(period: number) {
    const start = last - period * 86400000;
    const i = quotes.findLastIndex(([time]) => time <= start);
    return quotes.slice(Math.max(0, i));
  }
  const points = slice(days);
  const prices = points.map((p) => p[1]);
  const high = Math.max(...prices),
    low = Math.min(...prices);
  const daily = change(previous, rate);
  const value = Number(amount.trim().replace(",", "."));
  const valid =
    amount.trim().length > 0 &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1e12;
  const delta = (n: number) => (
    <span className={n > 0 ? "up" : n < 0 ? "down" : ""}>{percent(n)}</span>
  );
  return (
    <>
      <TrendView
        fx
        asOf={last}
        week={dollarChange(quotes, 7)}
        month={dollarChange(quotes, 30)}
        history={quotes}
      />
      <div className="layout">
        <section className="panel performance fx">
          <div className="split">
            <div>
              <h2>USD / BRL</h2>
              <div className="price">{fx(rate)}</div>
              <div className="move">
                {delta(daily)}{" "}
                <small>desde {date(quotes.at(-2)![0], false)}</small>
              </div>
            </div>
            <div className="tabs">
              {windows.map((n) => (
                <button
                  key={n}
                  aria-pressed={days === n}
                  onClick={() => select(n)}
                >
                  {n === 365 ? "1a" : n + "d"}
                </button>
              ))}
            </div>
          </div>
          <div className="legend">
            <span>
              <i style={{ background: "#63d6be" }} />
              Venda diária
            </span>
            <span>
              {fullDate(points[0][0])} – {fullDate(last)}
            </span>
          </div>
          <Chart
            days={days}
            key={days}
            dailyFx
            lines={[{ name: "USD", color: "#63d6be", points }]}
          />
        </section>
        <section className="panel metrics">
          <h2>Resumo do período</h2>
          <div className="quote">
            <small>Variação</small>
            {delta(change(prices[0], rate))}
          </div>
          <div className="quote">
            <small>Início</small>
            {fx(prices[0])}
          </div>
          <div className="quote">
            <small>Máxima</small>
            {fx(high)}
          </div>
          <div className="quote">
            <small>Mínima</small>
            {fx(low)}
          </div>
          <div className="quote">
            <small>Média das cotações</small>
            {fx(prices.reduce((a, b) => a + b, 0) / prices.length)}
          </div>
          <div className="quote">
            <small>Dias com cotação</small>
            {prices.length}
          </div>
        </section>
      </div>
      <div className="layout">
        <section className="panel table">
          <div className="split">
            <h2>Variação cambial</h2>
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Período</th>
                  <th>Data-base</th>
                  <th>Cotação inicial</th>
                  <th>Variação</th>
                </tr>
              </thead>
              <tbody>
                {windows.map((n) => {
                  const [t, v] = slice(n)[0];
                  return (
                    <tr key={n}>
                      <td>{n === 365 ? "1 ano" : n + " dias"}</td>
                      <td>{fullDate(t)}</td>
                      <td>{fx(v)}</td>
                      <td>{delta(change(v, rate))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
        <section className="panel converter">
          <h2>Conversor</h2>
          <label htmlFor="usd">Valor em dólares (US$)</label>
          <input
            id="usd"
            inputMode="decimal"
            value={amount}
            onChange={(e) => edit(e.target.value)}
            aria-invalid={!valid}
          />
          <output htmlFor="usd">
            {valid ? money(rate * value) : "Confira o valor em dólares."}
          </output>
          <small>
            Estimativa sem impostos, tarifas ou spread. A cotação da instituição
            pode variar.
          </small>
        </section>
      </div>
      <small>
        Em dias sem publicação, a base é a última cotação disponível até a data
        de referência.
      </small>
    </>
  );
}
