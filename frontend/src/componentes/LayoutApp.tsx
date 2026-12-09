import { useEffect, useRef } from "react";
import {
  ArrowLeftRight,
  CalendarClock,
  CreditCard,
  Ellipsis,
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
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";

import { ProvedorApp } from "../app/ProvedorApp";
import { useApp } from "../app/useApp";
import { useAuth } from "../auth/useAuth";
import { atalhoDe } from "../utils/atalhos";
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

// No celular cabem três abas, o "+" no meio e o "Mais" com o resto. A terceira aba muda com o espaço:
// a empresa vive de contas a pagar e receber; o pessoal, do cartão (Metas fica no atalho do painel)
const ABAS_CELULAR = {
  empresa: ["/", "/transacoes", "/pendentes"],
  pessoal: ["/", "/transacoes", "/cartoes"],
};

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

/** O logo volta para a visão geral e busca tudo de novo, como um F5 sem recarregar a página. */
function LinkMarca() {
  const { avisarMudanca } = useApp();
  function voltar() {
    avisarMudanca();
    window.scrollTo(0, 0);
  }
  return (
    <Link to="/" className="link-marca" aria-label="IMoney: voltar para a visão geral" onClick={voltar}>
      <Marca />
    </Link>
  );
}

function Estrutura() {
  const { usuario, sair } = useAuth();
  const { abrirTransacao, somenteLeitura, empresa } = useApp();
  const navegar = useNavigate();
  const { pathname } = useLocation();
  const menuMais = useRef<HTMLDivElement>(null);
  const nome = usuario?.nome ?? "";
  const abasCelular = ABAS_CELULAR[empresa ? "empresa" : "pessoal"];
  const abas = SECOES.filter((s) => abasCelular.includes(s.para));
  const outras = SECOES.filter((s) => !abasCelular.includes(s.para));
  const emOutra = outras.some((s) => pathname.startsWith(s.para));

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      const atalho = atalhoDe(evento);
      // preventDefault: sem ele, a tecla seria digitada no campo que acabou de receber o foco
      if (atalho === "nova" && !somenteLeitura) {
        evento.preventDefault();
        abrirTransacao();
      } else if (atalho === "busca") {
        evento.preventDefault();
        const busca = document.getElementById("busca-transacoes");
        if (busca) busca.focus();
        else navegar("/transacoes", { state: { focarBusca: true } });
      }
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [abrirTransacao, navegar, somenteLeitura]);

  return (
    <div className="app">
      {/* Computador: menu lateral */}
      <aside className="barra-lateral">
        <LinkMarca />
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
          <button type="button" className="botao-principal botao-largo" onClick={() => abrirTransacao()} aria-keyshortcuts="N">
            <Plus size={18} strokeWidth={2.4} />
            Nova transação
            <kbd className="atalho" aria-hidden="true">N</kbd>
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
          <LinkMarca />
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

      {/* Celular: barra de baixo com o "+" no meio e o "Mais" no fim */}
      <nav className="barra-inferior" aria-label="Seções">
        {abas.slice(0, 2).map(({ para, curto, Icone }) => (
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
        {abas.slice(2).map(({ para, curto, Icone }) => (
          <NavLink key={para} to={para} className="aba">
            <Icone size={20} />
            <span>{curto}</span>
          </NavLink>
        ))}
        <button type="button" className={`aba aba-botao ${emOutra ? "active" : ""}`} popoverTarget="menu-mais">
          <Ellipsis size={20} />
          <span>Mais</span>
        </button>
      </nav>
      {/* Popover nativo: fecha sozinho com Esc ou tocando fora */}
      <div id="menu-mais" popover="auto" ref={menuMais} className="menu-mais">
        <nav aria-label="Outras seções">
          {outras.map(({ para, nome: rotulo, Icone }) => (
            <NavLink key={para} to={para} className="item-lateral" onClick={() => menuMais.current?.hidePopover()}>
              <Icone size={18} />
              <span>{rotulo}</span>
            </NavLink>
          ))}
        </nav>
      </div>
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
