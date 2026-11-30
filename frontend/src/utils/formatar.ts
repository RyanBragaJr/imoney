// Formatação no padrão brasileiro: R$ 1.234,56 e 05/11/2026

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatarDinheiro(valor: number): string {
  return moeda.format(valor);
}

/** "2026-11-05" vira "05/11/2026" (sem passar por Date, para não sofrer com fuso horário). */
export function formatarData(iso: string): string {
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

/** Data de hoje no fuso da pessoa, no formato AAAA-MM-DD. */
export function hojeIso(): string {
  const hoje = new Date();
  const mes = String(hoje.getMonth() + 1).padStart(2, "0");
  const dia = String(hoje.getDate()).padStart(2, "0");
  return `${hoje.getFullYear()}-${mes}-${dia}`;
}

/** 1234.5 vira "1234,50", o jeito que a pessoa digitaria o valor. */
export function valorParaEditar(valor: number): string {
  return valor.toFixed(2).replace(".", ",");
}

/**
 * Lê o valor digitado do jeito brasileiro ou não: "49,90", "1.234,56", "1234.56", "1.500".
 * Devolve null se não for um número com no máximo 2 casas decimais.
 */
export function lerValor(texto: string): number | null {
  let limpo = texto.replace(/\s|R\$/g, "");
  if (limpo === "") return null;
  if (limpo.includes(",")) {
    // Vírgula é o decimal; os pontos são só separadores de milhar
    limpo = limpo.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(limpo)) {
    // "1.500" sem vírgula: ponto de milhar
    limpo = limpo.replace(/\./g, "");
  }
  if (!/^\d+(\.\d{1,2})?$/.test(limpo)) return null;
  return Number(limpo);
}

/** "2026-11" vira o primeiro e o último dia do mês, no formato que a API espera. */
export function intervaloDoMes(mes: string): { inicio: string; fim: string } {
  const [ano, numero] = mes.split("-").map(Number);
  const ultimoDia = new Date(ano, numero, 0).getDate();
  return { inicio: `${mes}-01`, fim: `${mes}-${String(ultimoDia).padStart(2, "0")}` };
}
