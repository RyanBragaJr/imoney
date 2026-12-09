import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Building2, User } from "lucide-react";

import { armazenamento, ErroApi, requisitar } from "../api/cliente";
import type { Espaco } from "../api/tipos";
import { useApi } from "../api/useApi";
import { useApp } from "../app/useApp";
import { Folha } from "./Folha";
import { FolhaMembros } from "./FolhaMembros";

// Opções do seletor que abrem uma folha em vez de trocar de espaço
const NOVO = "novo";
const MEMBROS = "membros";

/** Escolhe se o app mostra o espaço pessoal ou o de uma empresa. Ao trocar, as telas buscam tudo de novo. */
export function SeletorEspaco() {
  const { avisarMudanca } = useApp();
  const { dados: espacos, carregando } = useApi<Espaco[]>("/espacos");
  const [criando, setCriando] = useState(false);
  const [vendoMembros, setVendoMembros] = useState(false);
  // Lido a cada desenho: trocar de espaço muda a "versão" do app, que desenha este componente de novo
  const salvo = armazenamento.lerEspaco();
  const atual = espacos?.find((e) => String(e.id) === salvo) ?? espacos?.[0];
  // Só com a lista já atualizada: logo depois de criar uma empresa, a lista antiga ainda não tem ela
  const salvoSumiu =
    !carregando && espacos !== null && salvo !== null && !espacos.some((e) => String(e.id) === salvo);

  // O espaço guardado não existe mais (foi excluído, ou era de outra conta): volta para o pessoal
  useEffect(() => {
    if (!salvoSumiu) return;
    armazenamento.salvarEspaco(null);
    avisarMudanca();
  }, [salvoSumiu, avisarMudanca]);

  function trocar(id: number) {
    armazenamento.salvarEspaco(id);
    avisarMudanca();
  }

  function escolher(valor: string) {
    if (valor === NOVO) setCriando(true);
    else if (valor === MEMBROS) setVendoMembros(true);
    else trocar(Number(valor));
  }

  const Icone = atual?.tipo === "empresa" ? Building2 : User;
  return (
    <>
      <label className="campo-busca seletor-espaco">
        <Icone size={16} aria-hidden="true" />
        <select
          aria-label="Espaço"
          value={atual?.id ?? ""}
          disabled={!espacos}
          onChange={(e) => escolher(e.target.value)}
        >
          <optgroup label="Seus espaços">
            {espacos?.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
          </optgroup>
          <optgroup label="Gerenciar">
            {atual?.tipo === "empresa" && <option value={MEMBROS}>Membros da empresa</option>}
            <option value={NOVO}>+ Nova empresa</option>
          </optgroup>
        </select>
      </label>
      <FolhaNovaEmpresa aberta={criando} aoFechar={() => setCriando(false)} aoCriar={trocar} />
      <FolhaMembros espaco={atual} aberta={vendoMembros} aoFechar={() => setVendoMembros(false)} />
    </>
  );
}

type PropsFolha = { aberta: boolean; aoFechar: () => void; aoCriar: (id: number) => void };

function FolhaNovaEmpresa({ aberta, aoFechar, aoCriar }: PropsFolha) {
  const { mostrarAviso } = useApp();
  const campoNome = useRef<HTMLInputElement>(null);
  const id = useId();
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function criar(evento: FormEvent) {
    evento.preventDefault();
    if (!nome.trim()) return setErro("Dê um nome para a empresa.");

    setEnviando(true);
    setErro("");
    try {
      const corpo = JSON.stringify({ nome: nome.trim() });
      const espaco = await requisitar<Espaco>("/espacos", { method: "POST", body: corpo });
      setNome("");
      aoFechar();
      aoCriar(espaco.id);
      mostrarAviso(`Você está em ${espaco.nome}`);
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.message : "Não foi possível criar.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Folha
      aberta={aberta}
      titulo="Nova empresa"
      aoFechar={aoFechar}
      aoEnviar={criar}
      focarAoAbrir={campoNome}
      rodape={
        <>
          <span className="espaco" />
          <button type="button" className="botao-secundario" onClick={aoFechar}>
            Cancelar
          </button>
          <button type="submit" className="botao-principal" disabled={enviando}>
            {enviando ? "Criando..." : "Criar"}
          </button>
        </>
      }
    >
      <p className="texto-folha">
        A empresa tem categorias, contas, cartões e transações próprias, separadas das suas. Para trocar, use o
        seletor de espaço.
      </p>
      <div className="campo">
        <label htmlFor={`${id}-nome`}>Nome da empresa</label>
        <input
          ref={campoNome}
          id={`${id}-nome`}
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          maxLength={80}
          placeholder="Ex.: Minha Loja Ltda"
        />
      </div>
      {erro && (
        <p className="mensagem-erro" role="alert">
          {erro}
        </p>
      )}
    </Folha>
  );
}
