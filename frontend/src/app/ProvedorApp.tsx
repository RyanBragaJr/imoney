import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { armazenamento, ErroApi, requisitar } from "../api/cliente";
import type { Cartao, Categoria, Conta, Espaco, Transacao } from "../api/tipos";
import { useApi } from "../api/useApi";
import { Aviso, type DadosAviso } from "../componentes/Aviso";
import { FolhaTransacao } from "../componentes/FolhaTransacao";
import { ContextoApp, type AcaoAviso, type EstadoApp, type PedidoFolha } from "./contexto";
import { useApp } from "./useApp";

const CHAVE_OCULTO = "imoney:ocultar-valores";

function lerOculto(): boolean {
  try {
    return localStorage.getItem(CHAVE_OCULTO) === "1";
  } catch {
    return false;
  }
}

/** Estado do app inteiro: a folha de transação, os avisos, o "olhinho" e a versão dos dados. */
export function ProvedorApp({ children }: { children: ReactNode }) {
  const [versao, setVersao] = useState(0);
  const [aviso, setAviso] = useState<DadosAviso | null>(null);
  const [oculto, setOculto] = useState(lerOculto);
  // A folha é recriada a cada abertura (chave nova), para começar sempre limpa
  const [folha, setFolha] = useState<{ aberta: boolean; pedido: PedidoFolha; chave: number }>({
    aberta: false,
    pedido: {},
    chave: 0,
  });

  const [espacos, setEspacos] = useState<Espaco[] | null>(null);

  // Trocar de espaço também sobe a versão, então o papel é conferido de novo
  useEffect(() => {
    let ativo = true;
    requisitar<Espaco[]>("/espacos")
      .then((lista) => {
        if (ativo) setEspacos(lista);
      })
      .catch(() => {
        /* sem a lista os botões continuam visíveis; a API ainda barra o leitor */
      });
    return () => {
      ativo = false;
    };
  }, [versao]);
  const salvo = armazenamento.lerEspaco();
  const atual = espacos?.find((e) => String(e.id) === salvo) ?? espacos?.[0];
  const somenteLeitura = atual?.papel === "leitor";
  const empresa = atual?.tipo === "empresa";

  const avisarMudanca = useCallback(() => setVersao((v) => v + 1), []);
  const esconderAviso = useCallback(() => setAviso(null), []);
  const fecharFolha = useCallback(() => setFolha((atual) => ({ ...atual, aberta: false })), []);
  const mostrarAviso = useCallback(
    (mensagem: string, acao?: AcaoAviso) => setAviso({ id: Date.now(), mensagem, acao }),
    [],
  );
  const abrirTransacao = useCallback((pedido: PedidoFolha = {}) => {
    setFolha((atual) => ({ aberta: true, pedido, chave: atual.chave + 1 }));
  }, []);
  const alternarOculto = useCallback(() => {
    setOculto((atual) => {
      try {
        localStorage.setItem(CHAVE_OCULTO, atual ? "0" : "1");
      } catch {
        /* sem armazenamento: vale só nesta visita */
      }
      return !atual;
    });
  }, []);

  const valor = useMemo<EstadoApp>(
    () => ({ versao, avisarMudanca, abrirTransacao, mostrarAviso, oculto, alternarOculto, somenteLeitura, empresa }),
    [versao, avisarMudanca, abrirTransacao, mostrarAviso, oculto, alternarOculto, somenteLeitura, empresa],
  );

  return (
    <ContextoApp.Provider value={valor}>
      {children}
      <CamadaDeTransacao folha={folha} aoFechar={fecharFolha} />
      {aviso && <Aviso key={aviso.id} aviso={aviso} aoSumir={esconderAviso} />}
    </ContextoApp.Provider>
  );
}

/** A folha de transação com os dados que ela precisa (categorias, contas e cartões). */
function CamadaDeTransacao({
  folha,
  aoFechar,
}: {
  folha: { aberta: boolean; pedido: PedidoFolha; chave: number };
  aoFechar: () => void;
}) {
  const { avisarMudanca, mostrarAviso } = useApp();
  const categorias = useApi<Categoria[]>("/categorias").dados ?? [];
  const contas = useApi<Conta[]>("/contas").dados ?? [];
  const cartoes = useApi<Cartao[]>("/cartoes").dados ?? [];

  async function restaurar(transacao: Transacao) {
    try {
      const dados = {
        descricao: transacao.descricao,
        valor: transacao.valor,
        tipo: transacao.tipo,
        data: transacao.data,
        categoria_id: transacao.categoria.id,
        conta_id: transacao.conta?.id ?? null,
        cartao_id: transacao.cartao?.id ?? null,
      };
      await requisitar("/transacoes", { method: "POST", body: JSON.stringify(dados) });
      avisarMudanca();
      mostrarAviso("Transação restaurada");
    } catch (falha) {
      mostrarAviso(falha instanceof ErroApi ? falha.message : "Não foi possível restaurar.");
    }
  }

  // Em vez de perguntar "tem certeza?", exclui na hora e oferece "Desfazer"
  async function excluir(transacao: Transacao) {
    aoFechar();
    try {
      await requisitar(`/transacoes/${transacao.id}`, { method: "DELETE" });
      avisarMudanca();
      mostrarAviso("Transação excluída", { rotulo: "Desfazer", executar: () => void restaurar(transacao) });
    } catch (falha) {
      mostrarAviso(falha instanceof ErroApi ? falha.message : "Não foi possível excluir.");
    }
  }

  return (
    <FolhaTransacao
      key={folha.chave}
      aberta={folha.aberta}
      pedido={folha.pedido}
      categorias={categorias}
      contas={contas}
      cartoes={cartoes}
      aoFechar={aoFechar}
      aoSalvar={(mensagem) => {
        aoFechar();
        avisarMudanca();
        mostrarAviso(mensagem);
      }}
      aoExcluir={excluir}
    />
  );
}
