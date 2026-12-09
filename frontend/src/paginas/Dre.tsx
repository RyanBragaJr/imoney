import { useState } from "react";
import { Download } from "lucide-react";

import { baixarArquivo, ErroApi } from "../api/cliente";
import type { Dre as DadosDre, LinhaDre } from "../api/tipos";
import { useApi } from "../api/useApi";
import { useApp } from "../app/useApp";

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
// Na tela, reais inteiros para caber o ano numa linha; os centavos vão no Excel
const reais = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const porcento = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });

function Celula({ valor }: { valor: number | null }) {
  const { oculto } = useApp();
  if (oculto) return <td>••••</td>;
  if (valor === null || valor === 0) return <td className="vazio">–</td>;
  return <td className={valor < 0 ? "negativo" : undefined}>{reais.format(valor)}</td>;
}

function Linha({ linha, classe }: { linha: LinhaDre; classe?: "total" | "resultado" }) {
  return (
    <tr className={classe}>
      <th scope="row">{linha.nome}</th>
      {linha.meses.map((valor, indice) => (
        <Celula key={MESES[indice]} valor={valor} />
      ))}
      <Celula valor={linha.total} />
    </tr>
  );
}

/** DRE simplificada do ano: de onde veio o dinheiro, para onde foi e o que sobrou, mês a mês. */
export function Dre() {
  const { mostrarAviso, oculto } = useApp();
  const [ano, setAno] = useState(() => new Date().getFullYear());
  const { dados: dre, erro } = useApi<DadosDre>(`/dashboard/dre?ano=${ano}`);

  async function baixar() {
    try {
      await baixarArquivo(`/planilha/dre?ano=${ano}`, `imoney-dre-${ano}.xlsx`);
    } catch (falha) {
      mostrarAviso(falha instanceof ErroApi ? falha.message : "Não foi possível baixar a planilha.");
    }
  }

  const receitas = dre ? [...dre.receita_bruta.meses, dre.receita_bruta.total] : [];
  const margens = dre ? [...dre.resultado.meses, dre.resultado.total].map((r, i) => (receitas[i] ? r / receitas[i] : null)) : [];

  return (
    <section className="pagina">
      <header className="pagina-topo">
        <div>
          <h1>Resultado (DRE)</h1>
          <p className="subtitulo">
            Receitas menos despesas, mês a mês. Conta pela data de cada lançamento, pago ou não.
          </p>
        </div>
        <div className="pagina-topo-acoes">
          <div className="seletor-mes" role="group" aria-label="Ano exibido">
            <button type="button" className="seta-mes" onClick={() => setAno(ano - 1)} aria-label="Ano anterior">
              <svg width="8" height="12" viewBox="0 0 8 12" aria-hidden="true">
                <path d="M6.5 1L1.5 6l5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <span className="rotulo-mes" aria-live="polite">
              {ano}
            </span>
            <button type="button" className="seta-mes" onClick={() => setAno(ano + 1)} aria-label="Próximo ano">
              <svg width="8" height="12" viewBox="0 0 8 12" aria-hidden="true">
                <path d="M1.5 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
          <button type="button" className="botao-secundario" onClick={baixar}>
            <Download size={16} />
            Baixar no Excel
          </button>
        </div>
      </header>

      {erro && (
        <p className="mensagem-erro" role="alert">
          {erro}
        </p>
      )}

      {dre && (
        <article className="cartao bloco">
          <div className="tabela-rolavel">
            <table className="tabela-dre">
              <caption className="sr-only">DRE de {ano}, em reais</caption>
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr-only">Linha</span>
                  </th>
                  {MESES.map((mes) => (
                    <th key={mes} scope="col">
                      {mes}
                    </th>
                  ))}
                  <th scope="col">Total</th>
                </tr>
              </thead>
              <tbody>
                <Linha linha={dre.receita_bruta} classe="total" />
                {dre.receitas.map((linha) => (
                  <Linha key={linha.nome} linha={linha} />
                ))}
                <Linha linha={dre.total_despesas} classe="total" />
                {dre.despesas.map((linha) => (
                  <Linha key={linha.nome} linha={linha} />
                ))}
                <Linha linha={dre.resultado} classe="resultado" />
                <tr className="margem">
                  <th scope="row">Margem</th>
                  {margens.map((margem, indice) => (
                    <td key={indice}>{oculto ? "••••" : margem === null ? "–" : porcento.format(margem)}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </article>
      )}
    </section>
  );
}
