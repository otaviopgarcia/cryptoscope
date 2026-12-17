import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft,
  ArrowUpRight,
  ArrowRight,
  Bell,
  Clock3,
  RefreshCw,
  Search,
  ArrowDown,
  ArrowUp,
  X,
} from "lucide-react";
import Chart, { Spark } from "./Chart";
import {
  money,
  percent,
  date,
  volume,
  labels,
  periods,
  series,
  toChange,
  colors,
  core,
  initial,
  type Coin,
  type Market,
} from "./data";
import { parseMarket, requestMarket } from "./market";
import Dollar, { fallback, usdSource } from "./Dollar";
import PushSettings from "./PushSettings";
import { TrendLabel, TrendView } from "./TrendView";
import "./style.css";

function Change({ v }: { v: number }) {
  return (
    <span className={v > 0 ? "up" : v < 0 ? "down" : ""}>{percent(v)}</span>
  );
}
function Token({ c, large = false }: { c: Coin; large?: boolean }) {
  const [error, set] = useState(false);
  return (
    <span className={"token " + (large ? "big" : "")}>
      {!error && c.image?.startsWith("https://coin-images.coingecko.com/") ? (
        <img
          alt=""
          referrerPolicy="no-referrer"
          src={c.image}
          onError={() => set(true)}
        />
      ) : (
        <b className="fallback">{c.symbol.slice(0, 1).toUpperCase()}</b>
      )}
      <span className="tokenName">{c.name}</span>
      <small>{c.symbol.toUpperCase()}</small>
    </span>
  );
}
const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, val: string) => {
  try {
    localStorage.setItem(key, val);
  } catch {}
};
function cached(): Market {
  try {
    const d = parseMarket(
      read("cryptoscope:market") || read("market") || "null",
    );
    return d?.updated >= initial.updated ? d : initial;
  } catch {
    return initial;
  }
}
function Top({ coins }: { coins: Coin[] }) {
  const [period, setPeriod] = useState<"1h" | "24h" | "7d">("24h");
  return (
    <section className="panel top">
      <div className="split">
        <h2>Maiores altas</h2>
        <select
          aria-label="Período das maiores altas"
          value={period}
          onChange={(e) => setPeriod(e.target.value as typeof period)}
        >
          {["1h", "24h", "7d"].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </div>
      <div className="ranks">
        {coins
          .filter((c) => Number.isFinite(c[period]) && c[period] > 0)
          .sort((a, b) => b[period] - a[period])
          .slice(0, 6)
          .map((c) => (
            <div key={c.id} className="quote">
              <Token c={c} />
              <Change v={c[period]} />
            </div>
          ))}
        {!coins.some((c) => c[period] > 0) && <p>Sem altas neste período.</p>}
      </div>
      <a className="more" href="#radar">
        Ver radar completo <ArrowRight size={16} />
      </a>
    </section>
  );
}
const sortKeys = [
  "current_price",
  "1h",
  "24h",
  "7d",
  "30d",
  "total_volume",
  "score",
] as const;
const titles = ["Preço", "1h", "24h", "7d", "30d", "Volume 24h", "Score"];
function Table({ coins, full = false }: { coins: Coin[]; full?: boolean }) {
  const [text, search] = useState(""),
    [key, order] = useState<(typeof sortKeys)[number]>("24h"),
    [asc, toggle] = useState(false);
  const arr = full
    ? coins
        .filter((c) =>
          (c.name + " " + c.symbol)
            .toLowerCase()
            .includes(text.toLowerCase().trim()),
        )
        .sort((a, b) =>
          a[key] == null
            ? 1
            : b[key] == null
              ? -1
              : ((a[key] ?? 0) - (b[key] ?? 0)) * (asc ? 1 : -1),
        )
    : coins;
  return (
    <section className="panel table">
      <div className="split">
        <h2>{full ? "Ranking de mercado" : "Indicadores de mercado"}</h2>
        {full && (
          <label className="search">
            <Search size={16} />
            <input
              aria-label="Buscar moeda"
              placeholder="Buscar moeda"
              value={text}
              onChange={(e) => search(e.target.value)}
            />
            {text && (
              <button aria-label="Limpar busca" onClick={() => search("")}>
                <X size={15} />
              </button>
            )}
          </label>
        )}
      </div>
      {full && !coins.some((c) => c.score != null) && (
        <p className="warmup">
          O score estará disponível após 24 horas de coleta de volume.
        </p>
      )}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Ativo</th>
              <th>Tendência</th>
              {sortKeys.map((k, i) =>
                !full && k === "score" ? null : (
                  <th key={k}>
                    {full ? (
                      <button
                        onClick={() => {
                          toggle(k === key ? !asc : false);
                          order(k);
                        }}
                      >
                        {titles[i]}
                        {k === key &&
                          (asc ? (
                            <ArrowUp size={12} />
                          ) : (
                            <ArrowDown size={12} />
                          ))}
                      </button>
                    ) : (
                      titles[i]
                    )}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {arr.map((c) => (
              <tr key={c.id}>
                <td>
                  {core.includes(c.id) ? (
                    <a href={"#" + c.id}>
                      <Token c={c} />
                    </a>
                  ) : (
                    <Token c={c} />
                  )}
                </td>
                <td>
                  <TrendLabel week={c["7d"]} month={c["30d"]} />
                </td>
                <td>{money(c.current_price)}</td>
                {(["1h", "24h", "7d", "30d"] as const).map((k) => (
                  <td key={k}>
                    <Change v={c[k]} />
                  </td>
                ))}
                <td>{volume(c.total_volume)}</td>
                {full && <td>{c.score ?? "—"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!arr.length && <p>Nenhuma moeda encontrada.</p>}
      {full && (
        <details>
          <summary>Como interpretar tendência e score?</summary>
          <p>
            Alta exige ganho de pelo menos 1% em 7 e 30 dias. Baixa exige perda
            de pelo menos 1% nos dois períodos. Nos demais casos, a direção é
            indefinida. A classificação descreve a última leitura disponível.
          </p>
          <p>
            A nota de 0 a 100 combina volume relativo (25), desempenho frente ao
            Bitcoin (25), tendência (20), porte e volume (15) e amplitude diária
            (15). O cálculo precisa de uma referência de volume coletada após 24
            horas. Uma nota alta indica destaque recente e não prevê retornos.
          </p>
        </details>
      )}
    </section>
  );
}
function Alerts({ data }: { data: Market }) {
  const [enabled, set] = useState(
    read("notify") === "yes" &&
      "Notification" in window &&
      Notification.permission === "granted",
  );
  const [message, report] = useState("");
  useEffect(() => {
    const reset = () => set(false);
    window.addEventListener("pushpaired", reset);
    return () => window.removeEventListener("pushpaired", reset);
  }, []);
  async function enable() {
    if (enabled) {
      write("notify", "no");
      set(false);
      return;
    }
    try {
      if (!("Notification" in window) || !window.isSecureContext) throw Error();
      if ((await Notification.requestPermission()) !== "granted") {
        report("Permissão negada. Revise as permissões do navegador.");
        return;
      }
      new Notification("CryptoScope", {
        body: "Notificações ativadas para esta página.",
      }).close();
      write("notify", "yes");
      set(true);
      report("");
    } catch {
      report(
        "Notificações indisponíveis neste navegador. Os alertas continuam aqui.",
      );
    }
  }
  return (
    <>
      <PushSettings />
      <section className="panel alert">
        <h2>Alertas de mercado</h2>
        <p>
          Uma moeda precisa atingir 80 pontos em duas leituras consecutivas. O
          intervalo entre alertas do mesmo ativo é de seis horas.
        </p>
        <button className="action" onClick={enable}>
          {enabled ? "Desativar" : "Ativar"} avisos com a aba aberta
        </button>
        <p>
          {message || "Opção local para computador. Não requer pareamento."}
        </p>
        <h2>Histórico</h2>
        {!data.events.length ? (
          <p>Ainda não há sinais confirmados.</p>
        ) : (
          data.events.map((e) => (
            <div className="quote" key={e.time + e.symbol}>
              <b>{e.symbol.toUpperCase()}</b>
              <span>{e.score}/100</span>
              <Change v={e.change} />
              <small>{date(e.time)}</small>
            </div>
          ))
        )}
      </section>
    </>
  );
}
function App() {
  const [route, go] = useState(location.hash.slice(1)),
    [data, put] = useState<Market>(cached),
    [days, select] = useState(7),
    [busy, spin] = useState(false),
    [error, warn] = useState(false);
  const active = core.includes(route) ? route : "",
    radar = route === "radar",
    alerts = route === "alertas";
  const pair = core.map((id) => data.coins.find((c) => c.id === id)!);
  const current = pair.find((c) => c.id === active);
  const dollar = route === "dolar",
    quotes = data.usd?.length ? data.usd : fallback;
  const names = dollar
    ? "Dólar americano"
    : alerts
      ? "Alertas"
      : radar
        ? "Radar de mercado"
        : current?.name || "Visão geral";
  const pending = useRef(false);
  const latest = useRef(data);
  async function refresh() {
    if (pending.current) return;
    pending.current = true;
    spin(true);
    try {
      const d = await requestMarket();
      const saved = cached();
      const previous =
        saved.updated > latest.current.updated ? saved : latest.current;
      if (previous.updated <= d.updated) {
        if (
          read("notify") === "yes" &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          for (let ev of d.events.filter(
            (e) => e.time > previous.updated && Date.now() - e.time < 1800000,
          )) {
            try {
              new Notification("CryptoScope · " + ev.symbol.toUpperCase(), {
                body:
                  "Score " +
                  ev.score +
                  "/100 · " +
                  percent(ev.change) +
                  " em 24h",
                tag: ev.symbol + ev.time,
              });
            } catch {
              write("notify", "no");
            }
          }
        }
        latest.current = d;
        write("cryptoscope:market", JSON.stringify(d));
      } else latest.current = previous;
      put(latest.current);
      warn(false);
    } catch {
      warn(true);
    } finally {
      pending.current = false;
      spin(false);
    }
  }
  useEffect(() => {
    const listener = () => {
      go(location.hash.slice(1));
      scrollTo(0, 0);
    };
    addEventListener("hashchange", listener);
    refresh();
    let id = setInterval(refresh, 300000);
    return () => {
      removeEventListener("hashchange", listener);
      clearInterval(id);
    };
  }, []);
  const lines = (current ? [current] : pair).map((c) => {
    const pts = series(data, c, days);
    return {
      name: c.symbol.toUpperCase(),
      color: colors[core.indexOf(c.id)],
      points: current ? pts : toChange(pts),
    };
  });
  return (
    <>
      <header>
        <div className="wrap bar">
          <a className="brand" href="#inicio">
            <svg
              viewBox="0 0 32 32"
              width="29"
              height="29"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M27 9a13 13 0 1 0 0 14"
                stroke="#92adff"
                strokeWidth="4.5"
              />
              <path
                d="M21.5 12a6.65 6.65 0 1 0 0 8"
                stroke="#92adff"
                strokeWidth="3.5"
              />
            </svg>
            CryptoScope
          </a>
          <nav>
            <a
              href="#inicio"
              className={!radar && !alerts && !dollar ? "on" : ""}
            >
              Painel
            </a>
            <a href="#dolar" className={dollar ? "on" : ""}>
              Dólar
            </a>
            <a href="#radar" className={radar ? "on" : ""}>
              Radar
            </a>
            <a href="#alertas" className={alerts ? "on" : ""}>
              <Bell size={16} />
              Alertas
            </a>
          </nav>
          <span className="currency">
            BRL <span>Real brasileiro</span>
          </span>
        </div>
      </header>
      <main className="wrap">
        <div className="heading">
          <div>
            {current && (
              <a className="back" href="#inicio">
                <ArrowLeft size={16} />
                Voltar ao painel
              </a>
            )}
            <h1>{names}</h1>
          </div>
          <div className="status">
            <Clock3 size={15} />
            {dollar ? (
              <span>
                BCB · Venda de{" "}
                {new Date(quotes.at(-1)![0]).toLocaleDateString("pt-BR", {
                  timeZone: "America/Sao_Paulo",
                })}
              </span>
            ) : (
              <span>
                {error
                  ? "Último registro"
                  : Date.now() - data.updated > 1800000
                    ? "Dados defasados"
                    : "Atualizado"}{" "}
                {date(data.updated)} BRT
              </span>
            )}
            <button
              disabled={busy}
              onClick={refresh}
              aria-label="Atualizar dados"
              title="Buscar última coleta"
            >
              <RefreshCw size={15} />
            </button>
          </div>
        </div>
        {error && (
          <p role="status">
            Não foi possível consultar a última coleta. Exibindo os dados
            salvos.
          </p>
        )}
        {dollar ? (
          <Dollar quotes={quotes} />
        ) : alerts ? (
          <Alerts data={data} />
        ) : radar ? (
          <Table coins={data.coins} full />
        ) : (
          <>
            <div className="cards">
              {pair.map((c, i) => (
                <a
                  key={c.id}
                  className={
                    "asset panel " + (active === c.id ? "selected" : "")
                  }
                  href={"#" + c.id}
                >
                  <div>
                    <Token large c={c} />
                    <div className="price">{money(c.current_price)}</div>
                    <span className="move">
                      <Change v={c["24h"]} /> <small>24h</small>
                    </span>
                    <span className="quickTrend">
                      Tendência <TrendLabel week={c["7d"]} month={c["30d"]} />
                    </span>
                  </div>
                  <Spark
                    line={{
                      name: c.name,
                      color: colors[i],
                      points: series(data, c, 1),
                    }}
                  />
                  <ArrowUpRight size={18} />
                </a>
              ))}
            </div>
            {current && (
              <TrendView
                week={current["7d"]}
                month={current["30d"]}
                asOf={Date.parse(current.last_updated)}
                history={data[`${current.id}-365`] || []}
              />
            )}
            <div className="layout">
              <section className="panel performance">
                <div className="split">
                  <h2>{current ? "Preço em reais" : "Desempenho comparado"}</h2>
                  <div className="tabs">
                    {periods.map((n, i) => (
                      <button
                        key={n}
                        aria-pressed={n === days}
                        onClick={() => select(n)}
                      >
                        {labels[i]}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="legend">
                  {lines.map((l) => (
                    <span key={l.name}>
                      <i style={{ background: l.color }} />
                      {l.name}
                      <b>{(current ? money : percent)(l.points.at(-1)![1])}</b>
                    </span>
                  ))}
                </div>
                <Chart key={days + active} days={days} lines={lines} />
                {lines.some(
                  (l) =>
                    l.points.length > 1 &&
                    l.points.at(-1)![0] - l.points.at(-2)![0] >
                      (days === 1 ? 2 : days <= 30 ? 8 : 48) * 3600000,
                ) && (
                  <small>
                    Histórico parcial. Último ponto atualizado pela cotação.
                  </small>
                )}
              </section>
              {current ? (
                <section className="panel metrics">
                  <h2>Dados de {current.name}</h2>
                  {Object.entries({
                    "Máxima em 24h": money(current.high_24h),
                    "Mínima em 24h": money(current.low_24h),
                    "Volume em 24h": volume(current.total_volume),
                    Capitalização: volume(current.market_cap),
                    "Posição no mercado": "#" + current.market_cap_rank,
                    "Variação anual": percent(current["1y"]),
                  }).map(([k, v]) => (
                    <div className="quote" key={k}>
                      <small>{k}</small>
                      {v}
                    </div>
                  ))}
                </section>
              ) : (
                <Top coins={data.coins} />
              )}
            </div>
            <Table coins={current ? [current] : pair} />
          </>
        )}
        <footer>
          {dollar ? (
            <a href={usdSource} target="_blank" rel="noreferrer">
              Banco Central do Brasil · SGS 1 <ArrowUpRight size={13} />
            </a>
          ) : (
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
            >
              Powered by CoinGecko <ArrowUpRight size={13} />
            </a>
          )}
          <span>Cotações de referência em reais</span>
        </footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
