import { direction, labels, compareWeeks } from "./trend";
import { percent, type Point } from "./data";

type Props = { week: number; month: number; fx?: boolean };
export function TrendLabel({ week, month, fx = false }: Props) {
  const signal = direction(week, month, fx);
  return <span className={"direction " + signal}>{labels[signal]}</span>;
}

function counts(rows: number[]) {
  const up = rows.filter((v) => v > 0).length,
    down = rows.filter((v) => v < 0).length;
  const same = rows.length - up - down;
  return (
    <>
      {up} {up === 1 ? "alta" : "altas"} · {down}{" "}
      {down === 1 ? "queda" : "quedas"}
      {same > 0 ? " · " + same + " sem mudança" : ""}
    </>
  );
}
export function TrendView({
  week,
  month,
  history,
  asOf,
  fx = false,
}: Props & { history: Point[]; asOf: number }) {
  const signal = direction(week, month, fx);
  const { all, similar } = compareWeeks(history, signal, fx, asOf);
  const limit = fx ? "0,25%" : "1%";
  return (
    <section className="panel outlook">
      <div className="outlookRow">
        <div>
          <small>Tendência recente</small>
          <h2>
            <TrendLabel week={week} month={month} fx={fx} />
          </h2>
        </div>
        <div>
          <small>7 dias</small>
          <strong>{percent(week)}</strong>
        </div>
        <div>
          <small>30 dias</small>
          <strong>{percent(month)}</strong>
        </div>
        <div className="outcome">
          <small>
            {similar.length
              ? "Semana seguinte em " +
                similar.length +
                (similar.length === 1
                  ? " caso semelhante"
                  : " casos semelhantes")
              : "Semana seguinte"}
          </small>
          <strong>
            {similar.length ? <>{counts(similar)}</> : "Histórico insuficiente"}
          </strong>
        </div>
      </div>
      <p>
        {similar.length < 10 ? "Amostra pequena para avaliar o sinal. " : ""}A
        tendência descreve o movimento passado. Sozinha, não indica compra ou
        venda.
      </p>
      <details>
        <summary>Como interpretar</summary>
        <p>
          Alta exige ganho de pelo menos {limit} em 7 e 30 dias. Baixa exige
          perda de pelo menos {limit} nos dois períodos. Nos demais casos, a
          direção é indefinida. Essas janelas são fixas, independentemente do
          filtro do gráfico.
        </p>
        {all.length > 0 && (
          <p>
            Em todas as {all.length} semanas avaliadas, houve {counts(all)}. O
            recorte acima considera apenas as semanas que começaram com a mesma
            classificação da última leitura.
          </p>
        )}
        <p>
          Usamos até um ano de dados diários, com intervalos de sete dias sem
          sobreposição. A contagem considera qualquer variação positiva ou
          negativa, sem taxas.{" "}
          {fx
            ? "Semanas sem cotação nas pontas são descartadas."
            : "O histórico usa observações diárias em UTC. A leitura mais recente pode ser intradiária."}
        </p>
      </details>
    </section>
  );
}
