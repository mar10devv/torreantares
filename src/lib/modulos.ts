import {
  StickyNote,
  Beef,
  DoorOpen,
  Car,
  Users,
  Settings,
  Zap,
  Home,
  CircleHelp,
  Tag,
} from "lucide-react";

// Lista única de módulos de la app. La usan el Dashboard (grid de
// cards) y el menú lateral (Sidebar), así no se desincronizan.

export type ColorModulo =
  | "blue"
  | "orange"
  | "emerald"
  | "cyan"
  | "yellow"
  | "fuchsia"
  | "slate"
  | "indigo"
  | "gray"
  | "red";

// Hex planos a propósito: nada de "/opacidad" de Tailwind, que genera
// color-mix() y Chrome 109 (PC de trabajo) lo descarta. Las variantes
// transparentes se arman con tinte() más abajo.
export const COLOR_HEX: Record<ColorModulo, string> = {
  blue: "#4f6bed",
  orange: "#e0702e",
  emerald: "#23a07a",
  cyan: "#1f9bb8",
  yellow: "#d19a12",
  fuchsia: "#b955cc",
  slate: "#64748b",
  indigo: "#6a5fd6",
  gray: "#7a7a76",
  red: "#dc4a4a",
};

/** "#4f6bed" + 0.15 → "rgba(79, 107, 237, 0.15)" */
export function tinte(hex: string, alfa: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alfa})`;
}

export interface ModuloInfo {
  nombre: string;
  subtitulo?: string;
  icon: typeof StickyNote;
  color: ColorModulo;
}

export const MODULOS: ModuloInfo[] = [
  { nombre: "Notas", icon: StickyNote, color: "blue" },
  { nombre: "Parrilleros", icon: Beef, color: "orange" },
  { nombre: "Ingresos", icon: DoorOpen, color: "emerald" },
  { nombre: "Propietarios/Inquilinos", subtitulo: "Residentes fijos", icon: Home, color: "indigo" },
  { nombre: "Cocheras", subtitulo: "Registro de vehículos", icon: Car, color: "cyan" },
  { nombre: "UTE", icon: Zap, color: "yellow" },
  { nombre: "Contactos", subtitulo: "Reclamos / Empleados", icon: Users, color: "fuchsia" },
  { nombre: "Controles/Tag", icon: Tag, color: "red" },
  { nombre: "Administración", icon: Settings, color: "slate" },
  { nombre: "Soporte", subtitulo: "Soporte e información", icon: CircleHelp, color: "gray" },
];

// Color de avatar por usuario (mismo en el login, el Dashboard y el menú).
const COLORES_AVATAR = ["#4f6bed", "#2f9e7a", "#d9743a", "#b05cc9", "#2a9bb5", "#6a5fd6"];

export function colorParaNombre(nombre: string): string {
  const hash = nombre.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return COLORES_AVATAR[hash % COLORES_AVATAR.length];
}
