import { useEffect, useState } from "react";
import {
  Lock,
  LogOut,
} from "../lib/iconos";
import logo from "../assets/logo.png";
import ThemeToggle from "./ThemeToggle";
import NotificacionesChat from "./NotificacionesChat";
import { MODULOS, COLOR_HEX, tinte } from "../lib/modulos";
import AvatarUsuario from "./AvatarUsuario";
import type { Resumen } from "../lib/resumen";

interface Usuario {
  nombre: string;
  cargo: string;
  gmail: string;
  telefono: string;
  contrasena: string;
  accesoAdministracion?: boolean;
}

interface DashboardProps {
  usuario: Usuario;
  /** Cierra la sesión y vuelve a la selección de usuario. */
  onVolver: () => void;
  /** Abre la edición de los datos del usuario logueado. */
  onEditarPerfil: () => void;
  onNavigate: (modulo: string) => void;
  onListo?: () => void;
  /** Datos del día (los carga Home, así los comparte con el menú lateral). */
  resumen: Resumen;
  cargandoResumen: boolean;
}

/* ---------------------------------------------------------- */
/* Modal "sin acceso a Administración" (lo usa Home)            */
/* ---------------------------------------------------------- */

// Se muestra en vez de navegar a "Administración" cuando el usuario
// logueado no tiene accesoAdministracion === true en su documento de
// Firestore (colección "usuarios").
export function SinAccesoAdministracionModal({ onClose }: { onClose: () => void }) {
  const color = COLOR_HEX.red;
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-overlay p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="aparecer w-full max-w-sm rounded-2xl border border-line bg-surface p-6 text-center text-fg shadow-lift"
      >
        <div
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-full"
          style={{ backgroundColor: tinte(color, 0.14), color }}
        >
          <Lock size={20} strokeWidth={1.75} />
        </div>

        <h2 className="mt-4 text-base font-medium tracking-tight">No tenés acceso a Administración</h2>
        <p className="mt-2 text-sm text-muted">
          Acá Administración lleva la contabilidad y las facturas del dinero que pasa por recepción.
        </p>

        <button
          onClick={onClose}
          className="mt-6 w-full rounded-xl bg-fg px-3 py-2.5 text-sm font-medium text-bg transition-opacity hover:opacity-90"
        >
          Entendido
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- */
/* Saludo                                                       */
/* ---------------------------------------------------------- */

function saludoPara(hora: number) {
  if (hora < 5) return "Buenas noches";
  if (hora < 12) return "Buenos días";
  if (hora < 20) return "Buenas tardes";
  return "Buenas noches";
}

/* ---------------------------------------------------------- */
/* Dashboard                                                    */
/* ---------------------------------------------------------- */

export default function Dashboard({
  usuario,
  onVolver,
  onEditarPerfil,
  onNavigate,
  onListo,
  resumen,
}: DashboardProps) {
  const [descartadas, setDescartadas] = useState<string[]>([]);

  const notificacionesVisibles = resumen.notificaciones.filter((n) => !descartadas.includes(n.id));
  const alertasIngresos = resumen.notificaciones.filter((n) => n.modulo === "Ingresos").length;

  useEffect(() => {
    // El Dashboard no tiene fetch propio para renderizarse — avisamos que
    // ya está listo de inmediato. El resumen lo carga Home en paralelo y
    // los números aparecen solos cuando llegan.
    onListo?.();
  }, []);

  const alertasPorModulo: Record<string, number> = {
    Ingresos: alertasIngresos,
    Parrilleros: resumen.parrillerosImpagos,
  };

  return (
    <main className="relative flex min-h-screen flex-col bg-bg px-10 pb-20 text-fg">
      {/* Barra superior: marca a la izquierda, tema + usuario a la derecha.
          Repite acciones del menú lateral a propósito, para tenerlas a mano. */}
      <header className="aparecer mx-auto flex w-full max-w-5xl items-center justify-between py-6">
        <div className="flex items-center gap-5">
          <img
            src={logo.src}
            alt="Torre Antares"
            className="h-9 w-9 object-contain logo-tema"
          />
          <span className="font-display text-2xl leading-none tracking-tight">Torre Antares</span>
        </div>

        <div className="flex items-center gap-4">
          <ThemeToggle />
          <div className="flex items-center gap-2.5 rounded-full border border-line bg-surface p-1 shadow-soft">
            <button
              onClick={onEditarPerfil}
              className="group flex items-center gap-2.5 rounded-full pr-2 text-left transition hover:bg-bg"
            >
              <AvatarUsuario nombre={usuario.nombre} tamano={30} />
              {/* Los dos textos ocupan la misma celda: al pasar el mouse se
                  cruzan sin que el botón cambie de ancho. */}
              <span className="grid items-center leading-tight">
                <span className="col-start-1 row-start-1 transition-[opacity,translate] duration-200 group-hover:-translate-y-1 group-hover:opacity-0 group-focus-visible:opacity-0">
                  <span className="block text-[13px] font-medium">{usuario.nombre}</span>
                  <span className="block text-[11px] text-muted">{usuario.cargo}</span>
                </span>
                <span className="col-start-1 row-start-1 translate-y-1 whitespace-nowrap text-[13px] font-medium opacity-0 transition-[opacity,translate] duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
                  Editar perfil
                </span>
              </span>
            </button>
            <button
              onClick={onVolver}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="flex h-7 w-7 items-center justify-center rounded-full text-muted transition hover:bg-bg hover:text-fg"
            >
              <LogOut size={14} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center py-10">
        <div className="aparecer mb-12">
          <p className="text-sm text-muted">{saludoPara(new Date().getHours())},</p>
          <h1 className="mt-1 font-display text-5xl leading-none tracking-tight">
            {usuario.nombre}
            <span className="text-muted">.</span>
          </h1>
        </div>

          <div className="grid grid-cols-5 gap-5">
            {MODULOS.map(({ nombre, subtitulo, icon: Icon, color }, i) => {
              const hex = COLOR_HEX[color];
              const bloqueado = nombre === "Administración" && !usuario.accesoAdministracion;
              const alerta = alertasPorModulo[nombre] ?? 0;
              return (
                <button
                  key={nombre}
                  onClick={() => onNavigate(nombre)}
                  className="aparecer tarjeta-color group relative flex aspect-[1/0.92] flex-col items-center justify-center gap-3 rounded-3xl border border-line bg-surface p-4 text-center shadow-soft transition-[transform,border-color] duration-200 ease-out will-change-transform hover:-translate-y-1 hover:border-line-strong"
                  style={
                    {
                      "--delay": `${120 + i * 35}ms`,
                      "--c": hex,
                      "--c-soft": tinte(hex, 0.13),
                      "--c-glow": tinte(hex, 0.4),
                    } as React.CSSProperties
                  }
                >
                  {alerta > 0 && (
                    <span className="absolute right-3 top-3 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#dc4a4a] px-1.5 text-[11px] font-semibold text-white">
                      {alerta}
                    </span>
                  )}
                  {bloqueado && (
                    <span className="absolute right-3 top-3 text-subtle">
                      <Lock size={13} strokeWidth={1.75} />
                    </span>
                  )}

                  {/* El ícono se "enciende" con su color al pasar el mouse */}
                  <div className="icono-modulo flex h-14 w-14 items-center justify-center rounded-2xl transition-[background-color,color,transform] duration-200 ease-out group-hover:scale-105">
                    <Icon size={26} strokeWidth={1.6} />
                  </div>
                  <div>
                    <p className="text-[15px] font-medium leading-tight tracking-tight">{nombre}</p>
                    {subtitulo && <p className="mt-1 text-xs text-muted">{subtitulo}</p>}
                  </div>
                </button>
              );
            })}
          </div>
      </div>

      <NotificacionesChat
        notificaciones={notificacionesVisibles}
        onAbrir={(n) => onNavigate(n.modulo)}
        onDescartar={(n) => setDescartadas((prev) => [...prev, n.id])}
      />
    </main>
  );
}
