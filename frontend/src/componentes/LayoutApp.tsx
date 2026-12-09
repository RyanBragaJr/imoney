import {
  ArrowLeftRight,
  CalendarClock,
  CreditCard,
  Eye,
  EyeOff,
  FileChartColumn,
  Landmark,
  LayoutDashboard,
  LogOut,
  Plus,
  Tags,
  Target,
} from "lucide-react";
import { NavLink, Outlet } from "react-router";

import { ProvedorApp } from "../app/ProvedorApp";
import { useApp } from "../app/useApp";
import { useAuth } from "../auth/useAuth";
import { Marca } from "./Marca";
import { SeletorEspaco } from "./SeletorEspaco";

const SECOES = [
  { para: "/", nome: "Visão geral", curto: "Início", Icone: LayoutDashboard },
  { para: "/transacoes", nome: "Transações", curto: "Transações", Icone: ArrowLeftRight },
  { para: "/pendentes", nome: "A pagar e receber", curto: "Pendentes", Icone: CalendarClock },
  { para: "/dre", nome: "Resultado (DRE)", curto: "DRE", Icone: FileChartColumn },
  { para: "/contas", nome: "Contas", curto: "Contas", Icone: Landmark },
  { para: "/cartoes", nome: "Cartões", curto: "Cartões", Icone: CreditCard },
  { para: "/metas", nome: "Metas", curto: "Metas", Icone: Target },
  { para: "/categorias", nome: "Categorias", curto: "Categorias", Icone: Tags },
];

// No celular cabem quatro atalhos e o "+" no meio; Contas fica no painel ("Minhas contas") e as
// contas a pagar e receber, no aviso do painel
const ABAS_CELULAR = ["/", "/transacoes", "/cartoes", "/metas"];

function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes.length > 1 ? partes.at(-1)![0] : "")).toUpperCase();
}

function BotaoOlho({ comTexto = false }: { comTexto?: boolean }) {
  const { oculto, alternarOculto } = useApp();
  const Icone = oculto ? EyeOff : Eye;
  return (
    <button
      type="button"
      className={comTexto ? "item-lateral" : "botao-icone"}
      onClick={alternarOculto}
      aria-pressed={oculto}
      aria-label={oculto ? "Mostrar valores" : "Esconder valores"}
    >
      <Icone size={18} />
      {comTexto && <span>{oculto ? "Mostrar valores" : "Esconder valores"}</span>}
    </button>
  );
}

function Estrutura() {
  const { usuario, sair } = useAuth();
  const { abrirTransacao, somenteLeitura } = useApp();
  const nome = usuario?.nome ?? "";

  return (
    <div className="app">
      {/* Computador: menu lateral */}
      <aside className="barra-lateral">
        <Marca />
        <SeletorEspaco />
        <nav className="menu-lateral" aria-label="Seções">
          {SECOES.map(({ para, nome: rotulo, Icone }) => (
            <NavLink key={para} to={para} end={para === "/"} className="item-lateral">
              <Icone size={18} />
              <span>{rotulo}</span>
            </NavLink>
          ))}
        </nav>

        {!somenteLeitura && (
          <button type="button" className="botao-principal botao-largo" onClick={() => abrirTransacao()}>
            <Plus size={18} strokeWidth={2.4} />
            Nova transação
          </button>
        )}

        <div className="lateral-rodape">
          <BotaoOlho comTexto />
          <div className="perfil">
            <span className="avatar" aria-hidden="true">
              {iniciais(nome)}
            </span>
            <span className="perfil-texto">
              <strong>{nome}</strong>
              <small>{usuario?.email}</small>
            </span>
            <button type="button" className="botao-icone" onClick={sair} aria-label="Sair">
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      <div className="area-principal">
        {/* Celular: topo simples */}
        <header className="topo-celular">
          <Marca />
          <SeletorEspaco />
          <div className="topo-celular-acoes">
            <BotaoOlho />
            <button type="button" className="avatar avatar-botao" onClick={sair} aria-label={`Sair da conta de ${nome}`}>
              {iniciais(nome)}
            </button>
          </div>
        </header>

        <main className="conteudo-app">
          <Outlet />
        </main>
      </div>

      {/* Celular: barra de baixo com o "+" no meio */}
      <nav className="barra-inferior" aria-label="Seções">
        {SECOES.filter((s) => ABAS_CELULAR.includes(s.para))
          .slice(0, 2)
          .map(({ para, curto, Icone }) => (
            <NavLink key={para} to={para} end={para === "/"} className="aba">
              <Icone size={20} />
              <span>{curto}</span>
            </NavLink>
          ))}
        {!somenteLeitura && (
          <button type="button" className="aba-mais" onClick={() => abrirTransacao()} aria-label="Nova transação">
            <Plus size={24} strokeWidth={2.6} />
          </button>
        )}
        {SECOES.filter((s) => ABAS_CELULAR.includes(s.para))
          .slice(2)
          .map(({ para, curto, Icone }) => (
            <NavLink key={para} to={para} className="aba">
              <Icone size={20} />
              <span>{curto}</span>
            </NavLink>
          ))}
      </nav>
    </div>
  );
}

/** Tudo o que fica em volta das telas de quem está logado. */
export function LayoutApp() {
  return (
    <ProvedorApp>
      <Estrutura />
    </ProvedorApp>
  );
}
