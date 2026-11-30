import type { CSSProperties } from "react";
import { Link } from "react-router";

import type { TotalPorCategoria } from "../../api/tipos";
import { formatarDinheiro, nomeDoMes } from "../../utils/formatar";

type Props = {
  mes: string;
  itens: TotalPorCategoria[];
};

// Mais de 7 barras vira ruído: as menores se juntam em "Outras"
const MAXIMO_DE_BARRAS = 7;

type Linha = { chave: string; nome: string; total: number; percentual: number; categoriaId: number | null };

function agrupar(itens: TotalPorCategoria[]): Linha[] {
  const linhas: Linha[] = itens.map((item) => ({
    chave: String(item.categoria_id),
    nome: item.nome,
    total: item.total,
    percentual: item.percentual,
    categoriaId: item.categoria_id,
  }));
  if (linhas.length <= MAXIMO_DE_BARRAS) return linhas;

  const principais = linhas.slice(0, MAXIMO_DE_BARRAS - 1);
  const resto = linhas.slice(MAXIMO_DE_BARRAS - 1);
  const outras: Linha = {
    chave: "outras",
    nome: `Outras (${resto.length})`,
    total: resto.reduce((soma, l) => soma + l.total, 0),
    percentual: resto.reduce((soma, l) => soma + l.percentual, 0),
    categoriaId: null,
  };
  return [...principais, outras];
}

const porcentagem = (valor: number) => `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/**
 * Despesas por categoria em barras horizontais: uma cor só (a de despesas), da maior para a menor,
 * com o valor na ponta. A barra maior ocupa o trilho inteiro; a porcentagem mostra a fatia do mês.
 */
export function GraficoCategorias({ mes, itens }: Props) {
  const linhas = agrupar(itens);
  const total = itens.reduce((soma, item) => soma + item.total, 0);
  const maior = Math.max(...linhas.map((l) => l.total), 0);

  return (
    <article className="cartao cartao-grafico">
      <header>
        <h2>Despesas por categoria</h2>
        <p>
          {total > 0
            ? `${formatarDinheiro(total)} em ${nomeDoMes(mes, "mes")}. Clique para ver as transações.`
            : `Nenhuma despesa em ${nomeDoMes(mes, "mes")}.`}
        </p>
      </header>

      {linhas.length > 0 ? (
        <>
          <ul className="barras-categoria">
            {linhas.map((linha) => {
              const conteudo = (
                <>
                  <span className="nome-barra">{linha.nome}</span>
                  <span className="trilho-barra" aria-hidden="true">
                    <span style={{ "--largura": `${(linha.total / maior) * 100}%` } as CSSProperties} />
                  </span>
                  <span className="valor-barra">
                    {formatarDinheiro(linha.total)}
                    <small>{porcentagem(linha.percentual)}</small>
                  </span>
                </>
              );
              return (
                <li key={linha.chave}>
                  {linha.categoriaId !== null ? (
                    <Link
                      className="linha-barra"
                      to={`/transacoes?mes=${mes}&tipo=despesa&categoria=${linha.categoriaId}`}
                      aria-label={`${linha.nome}: ${formatarDinheiro(linha.total)}, ${porcentagem(linha.percentual)} das despesas. Ver transações`}
                    >
                      {conteudo}
                    </Link>
                  ) : (
                    <div className="linha-barra">{conteudo}</div>
                  )}
                </li>
              );
            })}
          </ul>

          <details className="tabela-dados">
            <summary>Ver como tabela</summary>
            <table>
              <thead>
                <tr>
                  <th scope="col">Categoria</th>
                  <th scope="col">Total</th>
                  <th scope="col">Fatia</th>
                </tr>
              </thead>
              <tbody>
                {itens.map((item) => (
                  <tr key={item.categoria_id}>
                    <td>{item.nome}</td>
                    <td>{formatarDinheiro(item.total)}</td>
                    <td>{porcentagem(item.percentual)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      ) : (
        <div className="estado-vazio estado-vazio-compacto">
          <Link to="/transacoes?nova=1" className="botao-secundario">
            Adicionar transação
          </Link>
        </div>
      )}
    </article>
  );
}
