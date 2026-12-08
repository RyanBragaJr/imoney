// Comunicação com a API do IMoney. Todas as telas usam `requisitar` ou `requisitarLista`.
import type { Pagina } from "./tipos";

const URL_API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
const CHAVE_TOKEN = "imoney:token";
const CHAVE_ESPACO = "imoney:espaco";

/** Erro "esperado" vindo da API, já com uma mensagem pronta para mostrar na tela. */
export class ErroApi extends Error {
  status: number;

  constructor(status: number, mensagem: string) {
    super(mensagem);
    this.status = status;
  }
}

// O localStorage pode falhar (aba anônima, armazenamento bloqueado): nesse caso
// o login só não fica salvo entre visitas, mas o app continua funcionando
export const armazenamento = {
  lerToken(): string | null {
    try {
      return localStorage.getItem(CHAVE_TOKEN);
    } catch {
      return null;
    }
  },
  salvarToken(token: string) {
    try {
      localStorage.setItem(CHAVE_TOKEN, token);
    } catch {
      /* sem armazenamento: segue só nesta aba */
    }
  },
  apagarToken() {
    try {
      localStorage.removeItem(CHAVE_TOKEN);
    } catch {
      /* nada a fazer */
    }
  },
  /** Id do espaço escolhido; sem nenhum, a API usa o pessoal */
  lerEspaco(): string | null {
    try {
      return localStorage.getItem(CHAVE_ESPACO);
    } catch {
      return null;
    }
  },
  salvarEspaco(id: number | null) {
    try {
      if (id === null) localStorage.removeItem(CHAVE_ESPACO);
      else localStorage.setItem(CHAVE_ESPACO, String(id));
    } catch {
      /* sem armazenamento: o espaço volta a ser o pessoal ao recarregar */
    }
  },
};

/** Login e espaço escolhido vão em toda chamada à API. */
function cabecalhosDaSessao(base?: HeadersInit): Headers {
  const cabecalhos = new Headers(base);
  const token = armazenamento.lerToken();
  const espaco = armazenamento.lerEspaco();
  if (token) cabecalhos.set("Authorization", `Bearer ${token}`);
  if (espaco) cabecalhos.set("X-Espaco", espaco);
  return cabecalhos;
}

type ErroDeValidacao = { loc?: (string | number)[]; msg?: string; type?: string };

// Os erros 422 do FastAPI vêm em inglês e técnicos; aqui viram frases para a pessoa
function traduzirValidacao(erro: ErroDeValidacao): string {
  const campo = String(erro.loc?.at(-1) ?? "");
  if (campo === "senha" && erro.type === "string_too_short") return "A senha precisa ter pelo menos 8 caracteres.";
  if (campo === "email") return "Digite um e-mail válido.";
  if (campo === "nome") return "Digite o seu nome.";
  if (campo === "valor") return "Digite um valor maior que zero, com no máximo 2 casas decimais.";
  if (campo === "descricao") return "Digite uma descrição.";
  return erro.msg ?? "Confira os dados digitados.";
}

function mensagemDeErro(corpo: unknown, status: number): string {
  const detalhe = (corpo as { detail?: unknown } | null)?.detail;
  if (typeof detalhe === "string") return detalhe;
  if (Array.isArray(detalhe) && detalhe.length > 0) return traduzirValidacao(detalhe[0]);
  if (status >= 500) return "O servidor teve um problema. Tente de novo em instantes.";
  return "Não foi possível concluir a ação.";
}

export async function requisitar<T>(caminho: string, opcoes: RequestInit = {}): Promise<T> {
  const { corpo } = await enviar(caminho, opcoes);
  return corpo as T;
}

/** Para listas paginadas: devolve os itens e o total informado pela API. */
export async function requisitarLista<T>(caminho: string): Promise<Pagina<T>> {
  const { corpo, resposta } = await enviar(caminho, {});
  const itens = corpo as T[];
  const total = Number(resposta.headers.get("X-Total-Count") ?? itens.length);
  return { itens, total };
}

async function enviar(caminho: string, opcoes: RequestInit): Promise<{ corpo: unknown; resposta: Response }> {
  const token = armazenamento.lerToken();
  const cabecalhos = cabecalhosDaSessao(opcoes.headers);
  if (typeof opcoes.body === "string") cabecalhos.set("Content-Type", "application/json");

  let resposta: Response;
  try {
    resposta = await fetch(URL_API + caminho, { ...opcoes, headers: cabecalhos });
  } catch {
    throw new ErroApi(0, "Sem conexão com o servidor. Confira se a API está rodando.");
  }

  // Token vencido no meio do uso: avisa o app para voltar à tela de login
  if (resposta.status === 401 && token) {
    window.dispatchEvent(new Event("imoney:sessao-expirada"));
  }

  if (resposta.status === 204) return { corpo: undefined, resposta };
  const corpo: unknown = await resposta.json().catch(() => null);
  if (!resposta.ok) throw new ErroApi(resposta.status, mensagemDeErro(corpo, resposta.status));
  return { corpo, resposta };
}

/** Baixa um arquivo da API. Precisa do token, então não dá para ser um link comum. */
export async function baixarArquivo(caminho: string, nome: string): Promise<void> {
  let resposta: Response;
  try {
    resposta = await fetch(URL_API + caminho, { headers: cabecalhosDaSessao() });
  } catch {
    throw new ErroApi(0, "Sem conexão com o servidor. Confira se a API está rodando.");
  }
  if (!resposta.ok) throw new ErroApi(resposta.status, "Não foi possível baixar o arquivo.");

  const endereco = URL.createObjectURL(await resposta.blob());
  const link = document.createElement("a");
  link.href = endereco;
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(endereco), 1000);
}
