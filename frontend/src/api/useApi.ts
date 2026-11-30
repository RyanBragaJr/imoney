import { useEffect, useState } from "react";

import { useApp } from "../app/useApp";
import { ErroApi, requisitar } from "./cliente";

type Estado<T> = { chave: string | null; dados: T | null; erro: string };

/**
 * Busca um endereço da API e devolve os dados, o erro e se está carregando.
 * Busca de novo sozinho quando o endereço muda ou quando algo foi salvo no app (a "versão").
 * Enquanto a resposta nova não chega, os dados antigos continuam na tela (nada pisca).
 */
export function useApi<T>(caminho: string | null) {
  const { versao } = useApp();
  const [tentativa, setTentativa] = useState(0);
  const [estado, setEstado] = useState<Estado<T>>({ chave: null, dados: null, erro: "" });
  const chave = caminho === null ? null : `${caminho}#${versao}#${tentativa}`;

  useEffect(() => {
    if (caminho === null || chave === null) return;
    let ativo = true;
    requisitar<T>(caminho)
      .then((dados) => {
        if (ativo) setEstado({ chave, dados, erro: "" });
      })
      .catch((falha) => {
        const mensagem = falha instanceof ErroApi ? falha.message : "Não foi possível carregar.";
        if (ativo) setEstado((anterior) => ({ ...anterior, chave, erro: mensagem }));
      });
    return () => {
      ativo = false;
    };
  }, [caminho, chave]);

  return {
    dados: estado.dados,
    erro: estado.erro,
    carregando: chave !== null && estado.chave !== chave,
    tentarDeNovo: () => setTentativa((t) => t + 1),
  };
}
