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

/** Uma página de resultados e o total que existe no banco (cabeçalho X-Total-Count). */
export type Pagina<T> = {
  itens: T[];
  total: number;
};
