// Constantes visuais compartilhadas (separadas dos componentes para o recarregamento rápido do Vite funcionar)
import {
  Baby,
  BookOpen,
  Briefcase,
  Bus,
  Car,
  Clapperboard,
  Coffee,
  Dumbbell,
  Gamepad2,
  Gift,
  HeartPulse,
  House,
  Landmark,
  Laptop,
  PawPrint,
  PiggyBank,
  Plane,
  Receipt,
  Shirt,
  ShoppingCart,
  Smartphone,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import type { TipoConta } from "../api/tipos";

/** Os ícones que uma categoria pode ter. O nome fica salvo na API; o desenho vem daqui. */
export const ICONES_DE_CATEGORIA: Record<string, LucideIcon> = {
  maleta: Briefcase,
  notebook: Laptop,
  grafico: TrendingUp,
  talher: Utensils,
  casa: House,
  carro: Car,
  saude: HeartPulse,
  livro: BookOpen,
  jogo: Gamepad2,
  etiqueta: Tag,
  carrinho: ShoppingCart,
  presente: Gift,
  aviao: Plane,
  pet: PawPrint,
  roupa: Shirt,
  celular: Smartphone,
  academia: Dumbbell,
  cafe: Coffee,
  fatura: Receipt,
  onibus: Bus,
  filme: Clapperboard,
  ferramenta: Wrench,
  bebe: Baby,
  porquinho: PiggyBank,
};

export const ICONES_DE_CONTA: Record<TipoConta, LucideIcon> = {
  corrente: Landmark,
  poupanca: PiggyBank,
  carteira: Wallet,
  investimento: TrendingUp,
};

export const NOMES_TIPO_CONTA: Record<TipoConta, string> = {
  corrente: "Conta corrente",
  poupanca: "Poupança",
  carteira: "Carteira",
  investimento: "Investimento",
};

// Mesma paleta dos gráficos (conferida para daltonismo no fundo escuro), mais um cinza
export const CORES = ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#0ca30c", "#9085e9", "#e66767", "#8a8a8a"];

export type Nivel = "bom" | "atencao" | "critico";

/** Verde até 80%, amarelo até 100%, vermelho acima. */
export function nivelDe(fracao: number): Nivel {
  if (fracao < 0.8) return "bom";
  if (fracao <= 1) return "atencao";
  return "critico";
}
