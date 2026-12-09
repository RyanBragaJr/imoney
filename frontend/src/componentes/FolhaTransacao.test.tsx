import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requisitar } from "../api/cliente";
import type { Categoria, Conta } from "../api/tipos";
import { ContextoApp, type EstadoApp } from "../app/contexto";
import { ContextoAuth, type EstadoAuth } from "../auth/contexto";
import { FolhaCategoria } from "../paginas/Categorias";
import { FolhaTransacao } from "./FolhaTransacao";

vi.mock("../api/cliente", async (original) => ({
  ...(await original<typeof import("../api/cliente")>()),
  requisitar: vi.fn().mockResolvedValue({}),
}));

const categorias: Categoria[] = [
  { id: 1, nome: "Fornecedores", tipo: "despesa", cor: "#3987e5", icone: "maleta" },
  { id: 2, nome: "Vendas", tipo: "receita", cor: "#0ca30c", icone: "grafico" },
];
const contas = [{ id: 7, nome: "Conta PJ", tipo: "corrente", cor: "#3987e5" }] as Conta[];

function montar(conteudo: React.ReactNode, somenteLeitura = false) {
  const app: EstadoApp = {
    versao: 0,
    avisarMudanca: vi.fn(),
    abrirTransacao: vi.fn(),
    mostrarAviso: vi.fn(),
    oculto: false,
    alternarOculto: vi.fn(),
    somenteLeitura,
    empresa: true,
  };
  const auth: EstadoAuth = { usuario: null, carregando: false, entrar: vi.fn(), cadastrar: vi.fn(), sair: vi.fn() };
  render(
    <ContextoAuth.Provider value={auth}>
      <ContextoApp.Provider value={app}>{conteudo}</ContextoApp.Provider>
    </ContextoAuth.Provider>,
  );
  return userEvent.setup();
}

function novaTransacao(aoSalvar = vi.fn(), somenteLeitura = false) {
  const folha = (
    <FolhaTransacao
      aberta
      pedido={{}}
      categorias={categorias}
      contas={contas}
      cartoes={[]}
      aoFechar={vi.fn()}
      aoSalvar={aoSalvar}
      aoExcluir={vi.fn()}
    />
  );
  return montar(folha, somenteLeitura);
}

describe("FolhaTransacao", () => {
  beforeEach(() => vi.mocked(requisitar).mockClear());

  it("envia 49,90 como 49.9 para a API", async () => {
    const aoSalvar = vi.fn();
    const usuario = novaTransacao(aoSalvar);

    await usuario.type(screen.getByLabelText("Descrição"), "Internet do escritório");
    await usuario.type(screen.getByLabelText("Valor"), "49,90");
    await usuario.click(screen.getByLabelText("Fornecedores"));
    await usuario.click(screen.getByRole("button", { name: "Salvar" }));

    expect(requisitar).toHaveBeenCalledTimes(1);
    const [caminho, opcoes] = vi.mocked(requisitar).mock.calls[0];
    expect(caminho).toBe("/transacoes");
    expect(JSON.parse(opcoes?.body as string)).toMatchObject({
      descricao: "Internet do escritório",
      valor: 49.9,
      tipo: "despesa",
      categoria_id: 1,
      conta_id: 7,
      cartao_id: null,
    });
    expect(aoSalvar).toHaveBeenCalledWith("Despesa adicionada");
  });

  it("não envia e mostra o que falta quando o formulário está vazio", async () => {
    const usuario = novaTransacao();

    await usuario.click(screen.getByRole("button", { name: "Salvar" }));

    expect(screen.getByText("Digite uma descrição.")).toBeTruthy();
    expect(screen.getByText("Digite o valor.")).toBeTruthy();
    expect(screen.getByText("Escolha uma categoria.")).toBeTruthy();
    expect(requisitar).not.toHaveBeenCalled();
  });

  it("explica o formato quando o valor não é um número", async () => {
    const usuario = novaTransacao();

    await usuario.type(screen.getByLabelText("Valor"), "49,9,0");
    await usuario.click(screen.getByRole("button", { name: "Salvar" }));

    expect(screen.getByText("Use só números, como 49,90.")).toBeTruthy();
    expect(requisitar).not.toHaveBeenCalled();
  });

  it("para o leitor, abre só para ver: campos travados e sem Salvar", () => {
    novaTransacao(vi.fn(), true);

    expect(screen.queryByRole("button", { name: "Salvar" })).toBeNull();
    expect(screen.getByText("Você tem acesso só de leitura neste espaço.")).toBeTruthy();
    // O campo herda o "disabled" do <fieldset> em volta: é o que o seletor :disabled enxerga
    expect(screen.getByLabelText("Descrição").matches(":disabled")).toBe(true);
  });
});

describe("FolhaCategoria", () => {
  beforeEach(() => vi.mocked(requisitar).mockClear());

  it("pede um nome antes de criar", async () => {
    const usuario = montar(<FolhaCategoria aberta categoria={null} aoFechar={vi.fn()} />);

    await usuario.click(screen.getByRole("button", { name: "Salvar" }));

    expect(screen.getByRole("alert").textContent).toBe("Dê um nome para a categoria.");
    expect(requisitar).not.toHaveBeenCalled();
  });

  it("na edição, manda só nome, ícone e cor (o tipo não muda)", async () => {
    const usuario = montar(<FolhaCategoria aberta categoria={categorias[0]} aoFechar={vi.fn()} />);

    await usuario.clear(screen.getByLabelText("Nome"));
    await usuario.type(screen.getByLabelText("Nome"), "Fornecedores e serviços");
    await usuario.click(screen.getByRole("button", { name: "Salvar" }));

    const [caminho, opcoes] = vi.mocked(requisitar).mock.calls[0];
    expect(caminho).toBe("/categorias/1");
    expect(opcoes?.method).toBe("PATCH");
    expect(JSON.parse(opcoes?.body as string)).toEqual({ nome: "Fornecedores e serviços", icone: "maleta", cor: "#3987e5" });
  });
});
