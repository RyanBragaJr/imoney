import { useId, useState, type FormEvent } from "react";
import { UserRound } from "lucide-react";

import { armazenamento, ErroApi, requisitar } from "../api/cliente";
import type { Espaco, Membro, PapelMembro } from "../api/tipos";
import { useApi } from "../api/useApi";
import { useApp } from "../app/useApp";
import { useAuth } from "../auth/useAuth";
import { Folha } from "./Folha";

const NOMES_PAPEL = { dono: "Dono", editor: "Editor", leitor: "Leitor" };

type Props = { espaco: Espaco | undefined; aberta: boolean; aoFechar: () => void };

/** Quem participa de uma empresa. O dono adiciona pelo e-mail, muda o papel e tira; os outros podem sair. */
export function FolhaMembros({ espaco, aberta, aoFechar }: Props) {
  const { avisarMudanca, mostrarAviso } = useApp();
  const { usuario } = useAuth();
  const id = useId();
  const base = `/espacos/${espaco?.id}`;
  const { dados: membros } = useApi<Membro[]>(aberta && espaco ? `${base}/membros` : null);
  const [email, setEmail] = useState("");
  const [papel, setPapel] = useState<PapelMembro>("editor");
  const [erro, setErro] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const souDono = espaco?.papel === "dono";

  function fechar() {
    setErro("");
    setConfirmando(false);
    aoFechar();
  }

  // Toda ação segue o mesmo caminho: chama a API e atualiza as telas, ou mostra o erro na folha
  async function agir(fazer: () => Promise<unknown>, aviso: string): Promise<boolean> {
    setErro("");
    try {
      await fazer();
      avisarMudanca();
      mostrarAviso(aviso);
      return true;
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.message : "Não foi possível concluir.");
      return false;
    }
  }

  async function adicionar(evento: FormEvent) {
    evento.preventDefault();
    if (!souDono) return;
    if (!email.trim()) return setErro("Digite o e-mail de quem vai participar.");
    const corpo = JSON.stringify({ email: email.trim(), papel });
    const pedido = () => requisitar(`${base}/membros`, { method: "POST", body: corpo });
    if (await agir(pedido, "Membro adicionado")) setEmail("");
  }

  function mudarPapel(membro: Membro, novo: PapelMembro) {
    const corpo = JSON.stringify({ papel: novo });
    const pedido = () => requisitar(`${base}/membros/${membro.usuario_id}`, { method: "PATCH", body: corpo });
    void agir(pedido, `${membro.nome} agora é ${NOMES_PAPEL[novo].toLowerCase()}`);
  }

  function tirar(membro: Membro) {
    const pedido = () => requisitar(`${base}/membros/${membro.usuario_id}`, { method: "DELETE" });
    void agir(pedido, `${membro.nome} não participa mais`);
  }

  // Sair ou excluir: este espaço some da lista, então o app volta para o pessoal
  async function deixar(caminho: string, aviso: string) {
    const pedido = async () => {
      await requisitar(caminho, { method: "DELETE" });
      armazenamento.salvarEspaco(null);
    };
    if (await agir(pedido, aviso)) fechar();
  }

  function excluir() {
    // Apaga tudo da empresa: pede um segundo clique
    if (!confirmando) {
      setConfirmando(true);
      return setErro("Isso apaga todos os dados da empresa e não dá para desfazer. Clique de novo para confirmar.");
    }
    void deixar(base, `${espaco?.nome} foi excluída`);
  }

  return (
    <Folha
      aberta={aberta}
      titulo={`Membros de ${espaco?.nome ?? ""}`}
      aoFechar={fechar}
      aoEnviar={adicionar}
      rodape={
        <>
          {souDono ? (
            <button type="button" className="botao-perigo" onClick={excluir}>
              {confirmando ? "Confirmar exclusão" : "Excluir empresa"}
            </button>
          ) : (
            <button
              type="button"
              className="botao-perigo"
              onClick={() => deixar(`${base}/membros/${usuario?.id}`, `Você saiu de ${espaco?.nome}`)}
            >
              Sair da empresa
            </button>
          )}
          <span className="espaco" />
          {souDono ? (
            <button type="submit" className="botao-principal">
              Adicionar
            </button>
          ) : (
            <button type="button" className="botao-secundario" onClick={fechar}>
              Fechar
            </button>
          )}
        </>
      }
    >
      <ul className="lista-simples">
        {membros?.map((membro) => (
          <li key={membro.usuario_id}>
            <UserRound size={18} aria-hidden="true" />
            <span className="linha-texto">
              <span className="linha-titulo">{membro.nome}</span>
              <span className="linha-detalhe">{membro.email}</span>
            </span>
            {souDono && membro.papel !== "dono" ? (
              <span className="acoes-membro">
                <select
                  aria-label={`Papel de ${membro.nome}`}
                  value={membro.papel}
                  onChange={(e) => mudarPapel(membro, e.target.value as PapelMembro)}
                >
                  <option value="editor">Editor</option>
                  <option value="leitor">Leitor</option>
                </select>
                <button type="button" className="botao-texto" onClick={() => tirar(membro)}>
                  Tirar
                </button>
              </span>
            ) : (
              <span className="linha-detalhe">{NOMES_PAPEL[membro.papel]}</span>
            )}
          </li>
        ))}
      </ul>

      {souDono && (
        <>
          <p className="texto-folha">
            Adicione quem já tem conta no IMoney. Editor lança e edita os dados da empresa; leitor só vê.
          </p>
          <div className="campo">
            <label htmlFor={`${id}-email`}>E-mail</label>
            <input
              id={`${id}-email`}
              type="email"
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="socia@email.com"
            />
          </div>
          <div className="campo">
            <label htmlFor={`${id}-papel`}>Papel</label>
            <select id={`${id}-papel`} value={papel} onChange={(e) => setPapel(e.target.value as PapelMembro)}>
              <option value="editor">Editor: lança e edita</option>
              <option value="leitor">Leitor: só vê</option>
            </select>
          </div>
        </>
      )}

      {erro && (
        <p className="mensagem-erro" role="alert">
          {erro}
        </p>
      )}
    </Folha>
  );
}
