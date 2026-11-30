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

/** "2026-11" vira o primeiro e o último dia do mês, no formato que a API espera. */
export function intervaloDoMes(mes: string): { inicio: string; fim: string } {
  const [ano, numero] = mes.split("-").map(Number);
  const ultimoDia = new Date(ano, numero, 0).getDate();
  return { inicio: `${mes}-01`, fim: `${mes}-${String(ultimoDia).padStart(2, "0")}` };
}
