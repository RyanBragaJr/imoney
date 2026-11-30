import { useState, type CSSProperties } from "react";

import type { TotalDoMes } from "../../api/tipos";
import { formatarCompacto, formatarDinheiro, nomeDoMes } from "../../utils/formatar";

type Props = {
  meses: TotalDoMes[];
  mesSelecionado: string;
  aoSelecionar: (mes: string) => void;
};

/** Escolhe um topo "redondo" para o eixo (ex.: 6 mil em vez de 5.050) e as marcas até ele. */
function escalaBonita(maximo: number, quantidade = 4) {
  if (maximo <= 0) return { topo: 1000, marcas: [0, 250, 500, 750, 1000] };
  const bruto = maximo / quantidade;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * potencia).find((p) => p >= bruto) ?? bruto;
  const topo = Math.ceil(maximo / passo) * passo;
  const marcas = Array.from({ length: Math.round(topo / passo) + 1 }, (_, i) => i * passo);
  return { topo, marcas };
}

/**
 * Receitas e despesas dos últimos meses em colunas lado a lado, num eixo só (os dois em reais).
 * Passar o mouse ou o foco num mês mostra os valores; clicar escolhe aquele mês para o painel todo.
 */
export function GraficoEvolucao({ meses, mesSelecionado, aoSelecionar }: Props) {
  const [ativo, setAtivo] = useState<number | null>(null);
  const maximo = Math.max(...meses.flatMap((m) => [m.receitas, m.despesas]), 0);
  const { topo, marcas } = escalaBonita(maximo);
  const altura = (valor: number) => (valor > 0 ? `max(2px, ${(valor / topo) * 100}%)` : "0px");
  const quantidade = meses.length;
  const mesAtivo = ativo !== null ? meses[ativo] : null;

  return (
    <article className="cartao cartao-grafico">
      <header className="topo-grafico">
        <div>
          <h2>Últimos {quantidade} meses</h2>
          <p>Receitas e despesas de cada mês. Clique num mês para vê-lo.</p>
        </div>
        <div className="legenda" aria-hidden="true">
          <span>
            <i className="receita" />
            Receitas
          </span>
          <span>
            <i className="despesa" />
            Despesas
          </span>
        </div>
      </header>

      <div className="evolucao" style={{ "--n": quantidade } as CSSProperties}>
        <div className="eixo-y" aria-hidden="true">
          {/* Cópia invisível do maior rótulo: dá a largura certa para a coluna do eixo */}
          <span className="medida">{formatarCompacto(topo)}</span>
          {marcas.map((marca) => (
            <span key={marca} style={{ "--pos": `${(marca / topo) * 100}%` } as CSSProperties}>
              {formatarCompacto(marca)}
            </span>
          ))}
        </div>

        <div className="plot" onPointerLeave={() => setAtivo(null)}>
          {marcas.slice(1).map((marca) => (
            <span
              key={marca}
              className="linha-grade"
              style={{ "--pos": `${(marca / topo) * 100}%` } as CSSProperties}
              aria-hidden="true"
            />
          ))}

          {maximo === 0 && <p className="plot-vazio">Sem movimentação nesses meses</p>}

          <div className="colunas">
            {meses.map((mes, indice) => (
              <button
                key={mes.mes}
                type="button"
                className={`grupo-mes ${mes.mes === mesSelecionado ? "selecionado" : ""} ${ativo === indice ? "ativo" : ""}`}
                onPointerEnter={() => setAtivo(indice)}
                onFocus={() => setAtivo(indice)}
                onBlur={() => setAtivo(null)}
                onClick={() => aoSelecionar(mes.mes)}
                aria-pressed={mes.mes === mesSelecionado}
                aria-label={`${nomeDoMes(mes.mes)}: receitas ${formatarDinheiro(mes.receitas)}, despesas ${formatarDinheiro(mes.despesas)}, saldo ${formatarDinheiro(mes.saldo)}`}
              >
                <span className="coluna receita" style={{ "--altura": altura(mes.receitas) } as CSSProperties} />
                <span className="coluna despesa" style={{ "--altura": altura(mes.despesas) } as CSSProperties} />
              </button>
            ))}
          </div>

          {/* A dica fica ao lado do mês (nunca por cima das colunas dele) */}
          {mesAtivo && ativo !== null && (
            <div
              className="dica-grafico"
              role="presentation"
              style={
                (ativo < quantidade / 2
                  ? { left: `calc(${((ativo + 1) / quantidade) * 100}% + 6px)` }
                  : { right: `calc(${((quantidade - ativo) / quantidade) * 100}% + 6px)` }) as CSSProperties
              }
            >
              <strong className="dica-titulo">{nomeDoMes(mesAtivo.mes)}</strong>
              <span className="dica-linha">
                <i className="receita" />
                <b>{formatarDinheiro(mesAtivo.receitas)}</b>
                <span>Receitas</span>
              </span>
              <span className="dica-linha">
                <i className="despesa" />
                <b>{formatarDinheiro(mesAtivo.despesas)}</b>
                <span>Despesas</span>
              </span>
              <span className="dica-linha dica-saldo">
                <i />
                <b>{formatarDinheiro(mesAtivo.saldo)}</b>
                <span>Saldo</span>
              </span>
            </div>
          )}
        </div>

        <div className="eixo-x" aria-hidden="true">
          {meses.map((mes) => (
            <span key={mes.mes} className={mes.mes === mesSelecionado ? "selecionado" : ""}>
              {nomeDoMes(mes.mes, "curto")}
            </span>
          ))}
        </div>
      </div>

      <details className="tabela-dados">
        <summary>Ver como tabela</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Mês</th>
              <th scope="col">Receitas</th>
              <th scope="col">Despesas</th>
              <th scope="col">Saldo</th>
            </tr>
          </thead>
          <tbody>
            {meses.map((mes) => (
              <tr key={mes.mes}>
                <td>{nomeDoMes(mes.mes)}</td>
                <td>{formatarDinheiro(mes.receitas)}</td>
                <td>{formatarDinheiro(mes.despesas)}</td>
                <td>{formatarDinheiro(mes.saldo)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </article>
  );
}
