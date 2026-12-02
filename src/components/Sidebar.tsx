import { LayoutGrid, LogOut } from "../lib/iconos";
import logo from "../assets/logo.png";
import ThemeToggle from "./ThemeToggle";
import { MODULOS, COLOR_HEX, tinte, colorParaNombre } from "../lib/modulos";

interface SidebarProps {
  usuario: { nombre: string; cargo: string };
  /** Nombre del módulo activo ("Notas", "Parrilleros"…) o null si estamos en Inicio. */
  activo: string | null;
  onInicio: () => void;
  onNavigate: (modulo: string) => void;
  onCerrarSesion: () => void;
  /** Cantidad de avisos por módulo (ej. { Parrilleros: 2 }) para mostrar un puntito. */
  alertas?: Record<string, number>;
}

// Ancho del menú (flota fijo a la izquierda, por encima del contenido).
export const SIDEBAR_ANCHO = 76;

// Etiqueta flotante que aparece a la derecha del ícono al pasar el mouse.
function Tooltip({ texto }: { texto: string }) {
  return (
    <span className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg bg-fg px-2.5 py-1.5 text-xs font-medium text-bg opacity-0 shadow-lift transition-opacity duration-150 group-hover:opacity-100">
      {texto}
    </span>
  );
}

export default function Sidebar({
  usuario,
  activo,
  onInicio,
  onNavigate,
  onCerrarSesion,
  alertas = {},
}: SidebarProps) {
  const colorUsuario = colorParaNombre(usuario.nombre);

  const item = (
    key: string,
    texto: string,
    Icon: typeof LayoutGrid,
    hex: string,
    esActivo: boolean,
    onClick: () => void,
    alerta = 0
  ) => (
    <button
      key={key}
      onClick={onClick}
      aria-label={texto}
      aria-current={esActivo ? "page" : undefined}
      className={`group relative flex h-11 w-11 items-center justify-center rounded-xl transition-colors duration-150 ${
        esActivo ? "" : "text-muted hover:bg-bg hover:text-fg"
      }`}
      style={esActivo ? { backgroundColor: tinte(hex, 0.14), color: hex } : undefined}
    >
      {/* Rayita a la izquierda que marca la sección actual */}
      {esActivo && (
        <span
          className="absolute -left-[16px] top-2 bottom-2 w-[3px] rounded-r-full"
          style={{ backgroundColor: hex }}
        />
      )}
      <Icon size={19} strokeWidth={1.75} />
      {alerta > 0 && (
        <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full border-2 border-surface bg-[#dc4a4a]" />
      )}
      <Tooltip texto={alerta > 0 ? `${texto} · ${alerta} aviso${alerta > 1 ? "s" : ""}` : texto} />
    </button>
  );

  return (
    <aside
      className="fixed inset-y-0 left-0 z-30 flex flex-col items-center border-r border-line bg-surface py-5"
      style={{ width: SIDEBAR_ANCHO }}
    >
      <button onClick={onInicio} aria-label="Inicio" className="mb-6 shrink-0">
        <img src={logo.src} alt="Torre Antares" className="h-8 w-8 object-contain invert dark:invert-0" />
      </button>

      <nav className="flex flex-1 flex-col items-center gap-1.5">
        {item("inicio", "Inicio", LayoutGrid, "#7a7a76", activo === null, onInicio)}
        <span className="my-2 h-px w-6 shrink-0 bg-line" />
        {MODULOS.map((m) =>
          item(
            m.nombre,
            m.nombre,
            m.icon,
            COLOR_HEX[m.color],
            activo === m.nombre,
            () => onNavigate(m.nombre),
            alertas[m.nombre] ?? 0
          )
        )}
      </nav>

      <div className="mt-4 flex shrink-0 flex-col items-center gap-3">
        <ThemeToggle />
        <div className="group relative">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-full font-display text-[17px] leading-none text-white"
            style={{ backgroundColor: colorUsuario }}
          >
            {usuario.nombre.trim().charAt(0).toUpperCase()}
          </div>
          <Tooltip texto={`${usuario.nombre} · ${usuario.cargo}`} />
        </div>
        <button
          onClick={onCerrarSesion}
          aria-label="Cambiar usuario"
          className="group relative flex h-9 w-9 items-center justify-center rounded-full text-muted transition hover:bg-bg hover:text-fg"
        >
          <LogOut size={16} strokeWidth={1.75} />
          <Tooltip texto="Cambiar usuario" />
        </button>
      </div>
    </aside>
  );
}
