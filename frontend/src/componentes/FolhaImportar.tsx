import { useState, type FormEvent } from "react";
import { Download, FileSpreadsheet } from "lucide-react";

import { baixarArquivo, ErroApi, requisitar } from "../api/cliente";
import type { ResultadoImportacao } from "../api/tipos";
import { useApp } from "../app/useApp";
import { Folha } from "./Folha";

type Props = {
  aberta: boolean;
  aoFechar: () => void;
};

function enviarPlanilha(arquivo: File, confirmar: boolean) {
  const corpo = new FormData();
  corpo.append("arquivo", arquivo);
  return requisitar<ResultadoImportacao>(`/planilha/importar?confirmar=${confirmar}`, { method: "POST", body: corpo });
}

/** Importar transações de uma planilha (com prévia antes de gravar) e baixar o backup de tudo. */
export function FolhaImportar({ aberta, aoFechar }: Props) {
  const { avisarMudanca, mostrarAviso, somenteLeitura } = useApp();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState<ResultadoImportacao | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");

  function fechar() {
    setArquivo(null);
    setPrevia(null);
    setErro("");
    aoFechar();
  }

  async function tentar(acao: () => Promise<void>) {
    setErro("");
    setOcupado(true);
    try {
      await acao();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Algo deu errado. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  function escolher(escolhido: File | undefined) {
    if (!escolhido) return;
    setArquivo(escolhido);
    setPrevia(null);
    tentar(async () => setPrevia(await enviarPlanilha(escolhido, false)));
  }

  function importar(evento: FormEvent) {
    evento.preventDefault();
    if (!arquivo) return;
    tentar(async () => {
      const { importadas } = await enviarPlanilha(arquivo, true);
      avisarMudanca();
      mostrarAviso(importadas === 1 ? "1 transação importada" : `${importadas} transações importadas`);
      fechar();
    });
  }

  const podeImportar = !ocupado && previa !== null && previa.com_erro === 0 && previa.novas > 0;
  // Linhas com erro primeiro: é o que a pessoa precisa corrigir
  const linhas = previa ? [...previa.linhas].sort((a, b) => Number(!a.erro) - Number(!b.erro)) : [];

  return (
    <Folha
      aberta={aberta}
      titulo="Planilha"
      aoFechar={fechar}
      aoEnviar={importar}
      rodape={
        <>
          <button type="button" className="botao-secundario" onClick={fechar}>
            Cancelar
          </button>
          {!somenteLeitura && (
            <button type="submit" className="botao-principal" disabled={!podeImportar}>
              {podeImportar ? `Importar ${previa.novas}` : "Importar"}
            </button>
          )}
        </>
      }
    >
      <p className="texto-folha">
        {somenteLeitura
          ? "Baixe todos os dados deste espaço numa planilha do Excel."
          : "Preencha o modelo no Excel (ou salve como CSV) e envie aqui. Antes de gravar, você confere linha por linha."}
      </p>

      <div className="acoes-planilha">
        {!somenteLeitura && (
          <button type="button" className="botao-texto" onClick={() => tentar(() => baixarArquivo("/planilha/modelo", "imoney-modelo.xlsx"))}>
            <Download size={16} />
            Baixar o modelo
          </button>
        )}
        <button
          type="button"
          className="botao-texto"
          onClick={() => {
            const hoje = new Date().toLocaleDateString("sv"); // AAAA-MM-DD no fuso de quem usa
            tentar(() => baixarArquivo("/planilha/backup", `imoney-meus-dados-${hoje}.xlsx`));
          }}
        >
          <FileSpreadsheet size={16} />
          Baixar meus dados
        </button>
      </div>

      <div className="campo" hidden={somenteLeitura}>
        <label htmlFor="arquivo-planilha">Arquivo .xlsx ou .csv</label>
        <input
          id="arquivo-planilha"
          type="file"
          accept=".xlsx,.csv"
          onChange={(e) => {
            const escolhido = e.target.files?.[0];
            e.target.value = ""; // deixa escolher o mesmo arquivo de novo depois de corrigir no Excel
            escolher(escolhido);
          }}
        />
      </div>

      {erro && (
        <div className="mensagem-erro" role="alert">
          {erro}
        </div>
      )}
      {ocupado && !previa && <p className="nota-cartao">Lendo {arquivo?.name ?? "a planilha"}...</p>}

      {previa && (
        <div className="previa" aria-live="polite">
          <p className="previa-resumo">
            <strong>{arquivo?.name}</strong>: {previa.novas} para importar
            {previa.repetidas > 0 && `, ${previa.repetidas} já estavam no IMoney`}
            {previa.com_erro > 0 && (
              <span className="previa-erro">
                , {previa.com_erro} com erro. Corrija no Excel e envie de novo.
              </span>
            )}
          </p>
          <ol className="previa-linhas">
            {linhas.map((linha) => (
              <li key={linha.linha} className={linha.erro ? "com-erro" : linha.repetida ? "repetida" : undefined}>
                <span className="previa-numero">Linha {linha.linha}</span>
                <span>{linha.celulas.filter(Boolean).join(" · ")}</span>
                {linha.erro && <span className="previa-erro">{linha.erro}</span>}
                {linha.repetida && <span className="previa-nota">Já está no IMoney, vai ser pulada</span>}
              </li>
            ))}
          </ol>
        </div>
      )}
    </Folha>
  );
}
