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

export type TipoTransacao = "receita" | "despesa";

export type Categoria = {
  id: number;
  nome: string;
  tipo: TipoTransacao;
  cor: string;
};

export type Transacao = {
  id: number;
  descricao: string;
  valor: number;
  tipo: TipoTransacao;
  /** Data no formato AAAA-MM-DD */
  data: string;
  categoria: Categoria;
};

// ---------- Dashboard ----------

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
