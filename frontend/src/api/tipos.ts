// Formatos dos dados que a API devolve (espelham os schemas do back-end)

export type Usuario = {
  id: number;
  nome: string;
  email: string;
};

export type RespostaToken = {
  access_token: string;
  token_type: "bearer";
  usuario: Usuario;
};

/** Onde ficam os dados: o espaço pessoal ou o de uma empresa. */
export type Espaco = {
  id: number;
  nome: string;
  tipo: "pessoal" | "empresa";
  /** O que a pessoa logada pode fazer neste espaço */
  papel: "dono" | "editor" | "leitor";
};

/** Dono só há um, quem criou; os outros entram como editor (lança e edita) ou leitor (só vê). */
export type PapelMembro = "editor" | "leitor";

export type Membro = {
  usuario_id: number;
  nome: string;
  email: string;
  papel: Espaco["papel"];
};

export type TipoTransacao = "receita" | "despesa";

export type Categoria = {
  id: number;
  nome: string;
  tipo: TipoTransacao;
  cor: string;
  /** Nome do ícone ("talher", "casa"...), desenhado pelo componente Icone */
  icone: string;
};

export type TipoConta = "corrente" | "poupanca" | "carteira" | "investimento";

export type ContaResumo = {
  id: number;
  nome: string;
  tipo: TipoConta;
  cor: string;
};

export type Conta = ContaResumo & {
  saldo_inicial: number;
  /** Até hoje */
  saldo_atual: number;
  /** Contando o que já foi lançado para os próximos dias */
  saldo_previsto: number;
};

export type StatusFatura = "aberta" | "fechada" | "vencida" | "paga" | "sem_gastos";

export type Fatura = {
  /** Mês do vencimento, AAAA-MM */
  mes: string;
  inicio: string;
  fechamento: string;
  vencimento: string;
  total: number;
  pago: number;
  restante: number;
  status: StatusFatura;
};

export type CartaoResumo = {
  id: number;
  nome: string;
  cor: string;
};

export type Cartao = CartaoResumo & {
  limite: number;
  dia_fechamento: number;
  dia_vencimento: number;
  fatura_atual: Fatura;
  /** A anterior, se já fechou e ainda falta pagar */
  fatura_fechada: Fatura | null;
  limite_usado: number;
  disponivel: number;
};

export type Meta = {
  id: number;
  categoria: Categoria;
  limite_mensal: number;
  gasto: number;
  /** Negativo quando passou do limite */
  restante: number;
  percentual: number;
};

export type Transacao = {
  id: number;
  descricao: string;
  valor: number;
  tipo: TipoTransacao;
  /** Data no formato AAAA-MM-DD */
  data: string;
  categoria: Categoria;
  conta: ContaResumo | null;
  cartao: CartaoResumo | null;
  /** false: conta a pagar (ou a receber) que ainda não mexeu no saldo; a data é o vencimento */
  pago: boolean;
  /** Quem pagou ou recebeu: o cliente de uma receita, o fornecedor de uma despesa */
  contraparte: string | null;
  /** Quem lançou (numa empresa, cada membro vê quem fez o quê) */
  criado_por: { id: number; nome: string } | null;
};

export type FaturaDetalhe = Fatura & { transacoes: Transacao[] };

// ---------- Dashboard ----------

export type TotaisPendentes = {
  vencido: number;
  quantidade_vencida: number;
  /** De hoje até daqui a 7 dias */
  proximos_7_dias: number;
  total: number;
};

export type ContasPendentes = { a_pagar: TotaisPendentes; a_receber: TotaisPendentes };

export type LinhaDre = {
  nome: string;
  /** Janeiro a dezembro */
  meses: number[];
  total: number;
};

/** DRE simplificada do ano; categorias da maior para a menor */
export type Dre = {
  ano: number;
  receita_bruta: LinhaDre;
  receitas: LinhaDre[];
  total_despesas: LinhaDre;
  despesas: LinhaDre[];
  resultado: LinhaDre;
};

export type Resumo = {
  /** AAAA-MM */
  mes: string;
  receitas: number;
  despesas: number;
  saldo: number;
  quantidade_transacoes: number;
  /** Tudo o que entrou menos tudo o que saiu, desde o começo */
  saldo_acumulado: number;
};

export type TotalPorCategoria = {
  categoria_id: number;
  nome: string;
  cor: string;
  icone: string;
  total: number;
  /** Fatia do total do mês, de 0 a 100 */
  percentual: number;
};

export type TotalDoMes = {
  /** AAAA-MM */
  mes: string;
  receitas: number;
  despesas: number;
  saldo: number;
};

/** Uma página de resultados e o total que existe no banco (cabeçalho X-Total-Count). */
export type Pagina<T> = {
  itens: T[];
  total: number;
};

export type LinhaPlanilha = {
  /** Número da linha no Excel, para a pessoa achar onde corrigir */
  linha: number;
  /** Data, descrição, valor, tipo, categoria e conta/cartão, como estavam escritos */
  celulas: string[];
  erro: string | null;
  /** Igual a uma transação que já está no IMoney: é pulada */
  repetida: boolean;
};

export type ResultadoImportacao = {
  linhas: LinhaPlanilha[];
  novas: number;
  repetidas: number;
  com_erro: number;
  importadas: number;
};
