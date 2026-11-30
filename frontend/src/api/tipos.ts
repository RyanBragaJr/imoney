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
