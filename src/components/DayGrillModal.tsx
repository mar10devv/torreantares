import { useState } from "react";
import {
  X,
  Check,
  Ban,
  CircleDollarSign,
  Sun,
  Moon,
  Clock,
  TriangleAlert,
  CalendarDays,
  MapPin,
} from "../lib/iconos";
import { AutorConAvatar } from "./AvatarUsuario";

export type Turno = "mediodia" | "noche";
export type Ubicacion = "interior" | "exterior";

export const PRECIOS: Record<Ubicacion, number> = {
  interior: 1000,
  exterior: 650,
};

export interface ReservaParrillero {
  id: string;
  ubicacion: Ubicacion;
  parrillero: 1 | 2;
  fecha: string; // YYYY-MM-DD
  turno: Turno;
  unidad: string;
  nombreCliente: string;
  emailCliente: string;
  importe: number;
  autor: string;
  fechaCreacion: string; // ISO
  pagado: boolean;
  cancelada: boolean;
  fechaCancelacion?: string;
  canceladoPor?: string;
  motivoCancelacion?: string;
  retiradoPorAdmin?: boolean; // true = ya fue contado en un cobro de Administración
}

interface Usuario {
  nombre: string;
  cargo: string;
  gmail: string;
  telefono: string;
  contrasena: string;
}

interface DayGrillModalProps {
  isOpen: boolean;
  onClose: () => void;
  fecha: string; // YYYY-MM-DD
  ubicacion: Ubicacion;
  /** Se llama cuando el usuario cambia Adentro/Afuera desde adentro del modal. */
  onCambiarUbicacion?: (ubicacion: Ubicacion) => void;
  reservasDelDia: ReservaParrillero[];
  usuario: Usuario;
  onReservar: (
    parrillero: 1 | 2,
    turno: Turno,
    unidad: string,
    nombreCliente: string,
    emailCliente: string,
    pagado: boolean
  ) => void;
  onTogglePagado: (id: string) => void;
  onCancelar: (id: string, motivo: string) => void;
}

const UBICACIONES: { key: Ubicacion; label: string }[] = [
  { key: "interior", label: "Adentro" },
  { key: "exterior", label: "Afuera" },
];

const TURNOS: { key: Turno; label: string; Icon: typeof Sun }[] = [
  { key: "mediodia", label: "Día", Icon: Sun },
  { key: "noche", label: "Noche", Icon: Moon },
];

export function obtenerTemporada(fecha: string): "verano" | "invierno" {
  const mes = Number(fecha.split("-")[1]);
  return mes === 12 || mes <= 3 ? "verano" : "invierno";
}

function obtenerHorario(turno: Turno, temporada: "verano" | "invierno") {
  if (turno === "noche") {
    return temporada === "verano" ? "22:00 - 02:00" : "20:00 - 01:00";
  }
  return temporada === "verano" ? "10:00 - 16:00" : "10:00 - 15:00";
}

// Devuelve el instante real (Date) en que termina el uso de una reserva.
// El turno "noche" cruza la medianoche: termina a la 01:00 (invierno) o
// 02:00 (verano) del día SIGUIENTE al de la reserva — JS Date maneja el
// desborde de mes/día automáticamente al pasar dia + 1. Se usa desde
// Facturas.tsx para decidir CUÁNDO generar la factura (fin de uso + 1
// hora de margen); la fecha que figura impresa en la factura sigue
// siendo siempre la de la reserva tal cual fue agendada, nunca esta.
export function obtenerFinDeUso(fecha: string, turno: Turno): Date {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const temporada = obtenerTemporada(fecha);

  if (turno === "noche") {
    const horaFin = temporada === "verano" ? 2 : 1;
    return new Date(anio, mes - 1, dia + 1, horaFin, 0, 0);
  }

  const horaFin = temporada === "verano" ? 16 : 15;
  return new Date(anio, mes - 1, dia, horaFin, 0, 0);
}

function hoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function esAyer(fecha: string) {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const fechaDate = new Date(anio, mes - 1, dia).getTime();

  const ayer = new Date();
  ayer.setHours(0, 0, 0, 0);
  ayer.setDate(ayer.getDate() - 1);

  return fechaDate === ayer.getTime();
}

// Determina si todavía se puede crear una reserva nueva para esa fecha/turno.
// Los días pasados quedan bloqueados, salvo el turno "noche" de ayer, que sigue
// vigente hasta la hora en que realmente termina (01:00 invierno / 02:00 verano).
function puedeReservarTurno(fecha: string, turno: Turno, temporada: "verano" | "invierno") {
  const hoy = hoyISO();

  if (fecha > hoy) return true; // día futuro
  if (fecha === hoy) return true; // hoy, cualquier turno

  // A partir de acá, fecha < hoy (es pasado)
  if (turno === "noche" && esAyer(fecha)) {
    const ahora = new Date();
    const limiteHora = temporada === "verano" ? 2 : 1; // 02:00 verano / 01:00 invierno
    return ahora.getHours() < limiteHora;
  }

  return false;
}

function formatearFechaTitulo(fecha: string) {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const d = new Date(anio, mes - 1, dia);
  const texto = d.toLocaleDateString("es-UY", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function formatearHora(iso: string) {
  return new Date(iso).toLocaleString("es-UY", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatearImporte(valor: number) {
  return valor.toLocaleString("es-UY", {
    style: "currency",
    currency: "UYU",
    maximumFractionDigits: 0,
  });
}

// Colores de estado (hex planos: Chrome 109 no soporta color-mix).
const VERDE = "#23a07a";
const AMBAR = "#d19a12";
const ROJO = "#dc4a4a";

function rgba(hex: string, alfa: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alfa})`;
}

// Pastilla de estado: "Pagado" / "Pendiente"
function EstadoPago({ pagado }: { pagado: boolean }) {
  const color = pagado ? VERDE : AMBAR;
  return (
    <span
      className="rounded-full px-2 py-0.5 text-[11px] font-medium"
      style={{ backgroundColor: rgba(color, 0.14), color }}
    >
      {pagado ? "Pagado" : "Pendiente"}
    </span>
  );
}

// Selector de dos o más opciones en forma de pastilla (mismo estilo que
// Adentro/Afuera en la pantalla de Parrilleros).
function Segmentado<T extends string>({
  opciones,
  valor,
  onCambiar,
}: {
  opciones: { key: T; label: string; Icon?: typeof Sun }[];
  valor: T;
  onCambiar: (v: T) => void;
}) {
  return (
    <div className="flex rounded-full border border-line bg-bg p-1">
      {opciones.map(({ key, label, Icon }) => (
        <button
          key={key}
          type="button"
          onClick={() => onCambiar(key)}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm transition ${
            valor === key ? "bg-fg font-medium text-bg shadow-soft" : "text-muted hover:text-fg"
          }`}
        >
          {Icon && <Icon size={15} strokeWidth={1.75} />}
          {label}
        </button>
      ))}
    </div>
  );
}

const claseInput =
  "w-full rounded-xl border border-line bg-bg px-4 py-3 text-sm text-fg outline-none transition placeholder:text-subtle focus:border-line-strong";

function Etiqueta({ children }: { children: React.ReactNode }) {
  return <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-subtle">{children}</p>;
}

function SlotButton({
  parrillero,
  reserva,
  seleccionado,
  permiteReservar,
  onClick,
}: {
  parrillero: 1 | 2;
  reserva: ReservaParrillero | undefined;
  seleccionado: boolean;
  permiteReservar: boolean;
  onClick: () => void;
}) {
  const base =
    "flex w-full flex-col items-start gap-3 rounded-2xl border p-4 text-left transition-[transform,border-color,background-color] duration-150";

  if (!reserva && !permiteReservar) {
    return (
      <div className={`${base} cursor-not-allowed border-dashed border-line`}>
        <span className="text-sm font-medium text-subtle">Parrillero {parrillero}</span>
        <span className="text-xs text-subtle">No disponible</span>
      </div>
    );
  }

  if (!reserva) {
    return (
      <button
        onClick={onClick}
        className={`${base} group hover:-translate-y-0.5 ${
          seleccionado ? "border-fg" : "border-line hover:border-line-strong"
        }`}
        style={{ backgroundColor: rgba(VERDE, 0.06) }}
      >
        <span className="flex w-full items-center justify-between">
          <span className="text-sm font-medium">Parrillero {parrillero}</span>
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: VERDE }} />
        </span>
        <span className="text-xs font-medium" style={{ color: VERDE }}>
          Libre · Reservar →
        </span>
      </button>
    );
  }

  return (
    <button
      onClick={onClick}
      className={`${base} hover:-translate-y-0.5 ${seleccionado ? "border-fg" : "border-line hover:border-line-strong"}`}
      style={{ backgroundColor: rgba(ROJO, 0.06) }}
    >
      <span className="flex w-full items-center justify-between">
        <span className="text-sm font-medium">Parrillero {parrillero}</span>
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: ROJO }} />
      </span>
      <span className="flex w-full items-center justify-between gap-2">
        <span className="text-[15px] font-medium">Unidad {reserva.unidad}</span>
        <EstadoPago pagado={reserva.pagado} />
      </span>
    </button>
  );
}

// Reemplaza al window.alert() del navegador por un modal propio.
function AvisoModal({ mensaje, onCerrar }: { mensaje: string; onCerrar: () => void }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-overlay p-4" onClick={onCerrar}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="aparecer w-full max-w-sm rounded-2xl border border-line bg-surface p-6 text-center text-fg shadow-lift"
      >
        <div
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-full"
          style={{ backgroundColor: rgba(AMBAR, 0.14), color: AMBAR }}
        >
          <TriangleAlert size={20} strokeWidth={1.75} />
        </div>

        <p className="mt-4 text-sm leading-relaxed">{mensaje}</p>

        <button
          onClick={onCerrar}
          className="mt-6 w-full rounded-xl bg-fg px-3 py-2.5 text-sm font-medium text-bg transition-opacity hover:opacity-90"
        >
          Entendido
        </button>
      </div>
    </div>
  );
}

// Modal de un parrillero puntual: reservar, ver detalle, marcar pagado o
// cancelar (con motivo obligatorio). Arriba muestra el contexto (fecha,
// turno, ubicación) y el precio, para que quede claro qué se está cobrando.
function SlotDetailModal({
  parrillero,
  fecha,
  ubicacion,
  turno,
  horario,
  precio,
  reserva,
  usuario,
  onReservar,
  onTogglePagado,
  onCancelar,
  onCerrar,
}: {
  parrillero: 1 | 2;
  fecha: string;
  ubicacion: Ubicacion;
  turno: Turno;
  horario: string;
  precio: number;
  reserva: ReservaParrillero | undefined;
  usuario: Usuario;
  onReservar: (
    parrillero: 1 | 2,
    turno: Turno,
    unidad: string,
    nombreCliente: string,
    emailCliente: string,
    pagado: boolean
  ) => void;
  onTogglePagado: (id: string) => void;
  onCancelar: (id: string, motivo: string) => void;
  onCerrar: () => void;
}) {
  const [unidad, setUnidad] = useState("");
  const [nombreCliente, setNombreCliente] = useState("");
  const [emailCliente, setEmailCliente] = useState("");
  const [pagado, setPagado] = useState(true);
  const [modo, setModo] = useState<"detalle" | "cancelar">("detalle");
  const [motivo, setMotivo] = useState("");
  const [mostrarAvisoMotivo, setMostrarAvisoMotivo] = useState(false);

  const infoTurno = TURNOS.find((t) => t.key === turno)!;
  const infoUbicacion = UBICACIONES.find((u) => u.key === ubicacion)!;

  const handleConfirmar = () => {
    if (!unidad.trim() || !nombreCliente.trim()) return;
    onReservar(parrillero, turno, unidad.trim(), nombreCliente.trim(), emailCliente.trim(), pagado);
    setUnidad("");
    setNombreCliente("");
    setEmailCliente("");
    setPagado(true);
    onCerrar();
  };

  const handleConfirmarCancelacion = () => {
    if (!reserva) return;
    if (!motivo.trim()) {
      setMostrarAvisoMotivo(true);
      return;
    }
    onCancelar(reserva.id, motivo.trim());
    setMotivo("");
    setModo("detalle");
    onCerrar();
  };

  const puedeConfirmar = unidad.trim() !== "" && nombreCliente.trim() !== "";

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-overlay p-4" onClick={onCerrar}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="burbuja-entrar max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-line bg-surface text-fg shadow-lift"
        style={{ transformOrigin: "center" }}
      >
        {/* Encabezado */}
        <div className="flex items-start justify-between px-7 pt-7">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-subtle">Parrillero {parrillero}</p>
            <h2 className="mt-1.5 font-display text-4xl leading-none tracking-tight">
              {reserva ? `Unidad ${reserva.unidad}` : "Nueva reserva"}
            </h2>
          </div>
          <button
            onClick={onCerrar}
            aria-label="Cerrar"
            className="rounded-full p-1.5 text-subtle transition hover:bg-bg hover:text-fg"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className="px-7 pb-7 pt-5">
          {/* Contexto + precio en una sola tarjeta */}
          <div className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-line bg-bg px-5 py-4">
            <div className="flex flex-col gap-1.5 text-[13px] text-muted">
              <span className="flex items-center gap-2">
                <CalendarDays size={14} strokeWidth={1.75} /> {formatearFechaTitulo(fecha)}
              </span>
              <span className="flex items-center gap-2">
                <infoTurno.Icon size={14} strokeWidth={1.75} /> {infoTurno.label} · {horario}
              </span>
              <span className="flex items-center gap-2">
                <MapPin size={14} strokeWidth={1.75} /> {infoUbicacion.label}
              </span>
            </div>
            <div className="text-right">
              <p className="text-[11px] uppercase tracking-[0.12em] text-subtle">Precio</p>
              <p className="font-display text-4xl leading-none tracking-tight">
                {formatearImporte(reserva ? reserva.importe : precio)}
              </p>
            </div>
          </div>

          {reserva ? (
            modo === "cancelar" ? (
              <div className="aparecer flex flex-col gap-4">
                <p className="text-sm leading-relaxed text-muted">
                  Unidad {reserva.unidad}
                  {reserva.pagado && ` · se debe devolver ${formatearImporte(reserva.importe)}`}. Esto cierra la
                  reserva y deja el motivo registrado en una nota firmada por vos.
                </p>

                <div>
                  <Etiqueta>
                    Motivo <span style={{ color: ROJO }}>· obligatorio</span>
                  </Etiqueta>
                  <textarea
                    autoFocus
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                    placeholder="Ej: Se canceló por lluvia"
                    rows={4}
                    className={claseInput}
                  />
                </div>

                <div className="flex gap-3 pt-1">
                  <button
                    onClick={() => {
                      setModo("detalle");
                      setMotivo("");
                    }}
                    className="flex-1 rounded-xl border border-line px-4 py-3 text-sm transition hover:bg-bg"
                  >
                    Volver
                  </button>
                  <button
                    onClick={handleConfirmarCancelacion}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-white transition-opacity hover:opacity-90"
                    style={{ backgroundColor: ROJO }}
                  >
                    <Check size={16} strokeWidth={2} />
                    Confirmar cancelación
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                  <Dato titulo="Inquilino" valor={reserva.nombreCliente} />
                  <div>
                    <p className="text-xs text-subtle">Estado</p>
                    <div className="mt-1">
                      <EstadoPago pagado={reserva.pagado} />
                    </div>
                  </div>
                  {reserva.emailCliente && <Dato titulo="Mail" valor={reserva.emailCliente} />}
                  <div className="min-w-0">
                    <p className="text-xs text-subtle">Registrado por</p>
                    <div className="mt-1 text-sm">
                      <AutorConAvatar nombre={reserva.autor} tamano={24} />
                    </div>
                  </div>
                  <Dato titulo="Fecha de registro" valor={formatearHora(reserva.fechaCreacion)} />
                </div>

                <div className="flex gap-3 border-t border-line pt-5">
                  {!reserva.pagado && (
                    <button
                      onClick={() => onTogglePagado(reserva.id)}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-fg px-4 py-3 text-sm font-medium text-bg transition-opacity hover:opacity-90"
                    >
                      <CircleDollarSign size={16} strokeWidth={1.75} />
                      Marcar pagado
                    </button>
                  )}
                  <button
                    onClick={() => setModo("cancelar")}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-line px-4 py-3 text-sm transition hover:bg-bg"
                    style={{ color: ROJO }}
                  >
                    <Ban size={16} strokeWidth={1.75} />
                    Cancelar reserva
                  </button>
                </div>
              </div>
            )
          ) : (
            <div className="flex flex-col gap-4">
              <div>
                <Etiqueta>Nombre del inquilino</Etiqueta>
                <input
                  autoFocus
                  type="text"
                  value={nombreCliente}
                  onChange={(e) => setNombreCliente(e.target.value)}
                  placeholder="Ej: Martín Pérez"
                  className={claseInput}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Etiqueta>Apartamento</Etiqueta>
                  <input
                    type="text"
                    value={unidad}
                    onChange={(e) => setUnidad(e.target.value)}
                    placeholder="Ej: 1015"
                    className={claseInput}
                  />
                </div>
                <div>
                  <Etiqueta>Mail (opcional)</Etiqueta>
                  <input
                    type="email"
                    value={emailCliente}
                    onChange={(e) => setEmailCliente(e.target.value)}
                    placeholder="Para enviarle la boleta"
                    className={claseInput}
                  />
                </div>
              </div>

              <div>
                <Etiqueta>Estado del pago</Etiqueta>
                <Segmentado
                  opciones={[
                    { key: "cobrar", label: "Se debe cobrar" },
                    { key: "pago", label: "Pagado" },
                  ]}
                  valor={pagado ? "pago" : "cobrar"}
                  onCambiar={(v) => setPagado(v === "pago")}
                />
              </div>

              <div className="flex items-center gap-2 text-xs text-subtle">
                Firma <AutorConAvatar nombre={usuario.nombre} tamano={24} />
              </div>

              <div className="flex gap-3 pt-1">
                <button
                  onClick={onCerrar}
                  className="flex-1 rounded-xl border border-line px-4 py-3 text-sm transition hover:bg-bg"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleConfirmar}
                  disabled={!puedeConfirmar}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-fg px-4 py-3 text-sm font-medium text-bg transition-opacity enabled:hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <Check size={16} strokeWidth={2} />
                  Confirmar reserva
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {mostrarAvisoMotivo && (
        <AvisoModal
          mensaje="Tenés que indicar un motivo para cancelar la reserva."
          onCerrar={() => setMostrarAvisoMotivo(false)}
        />
      )}
    </div>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-subtle">{titulo}</p>
      <p className="mt-1 truncate text-sm">{valor}</p>
    </div>
  );
}

export default function DayGrillModal({
  isOpen,
  onClose,
  fecha,
  ubicacion,
  onCambiarUbicacion,
  reservasDelDia,
  usuario,
  onReservar,
  onTogglePagado,
  onCancelar,
}: DayGrillModalProps) {
  const [turnoSeleccionado, setTurnoSeleccionado] = useState<Turno>("mediodia");
  const [parrilleroSeleccionado, setParrilleroSeleccionado] = useState<1 | 2 | null>(null);

  if (!isOpen) return null;

  const temporada = obtenerTemporada(fecha);
  const precio = PRECIOS[ubicacion];
  const horario = obtenerHorario(turnoSeleccionado, temporada);
  const permiteReservar = puedeReservarTurno(fecha, turnoSeleccionado, temporada);

  const buscarReserva = (parrillero: 1 | 2, turno: Turno) =>
    reservasDelDia.find((r) => r.parrillero === parrillero && r.turno === turno && !r.cancelada);

  const handleCambiarTurno = (turno: Turno) => {
    setTurnoSeleccionado(turno);
    setParrilleroSeleccionado(null);
  };

  const handleCambiarUbicacion = (nuevaUbicacion: Ubicacion) => {
    if (nuevaUbicacion === ubicacion) return;
    if (!onCambiarUbicacion) {
      console.warn(
        "DayGrillModal: falta pasar el prop 'onCambiarUbicacion' desde Parrilleros.tsx para que este botón funcione."
      );
      return;
    }
    onCambiarUbicacion(nuevaUbicacion);
    setParrilleroSeleccionado(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="burbuja-entrar max-h-[88vh] w-full max-w-[560px] overflow-y-auto rounded-3xl border border-line bg-surface p-7 text-fg shadow-lift"
        style={{ transformOrigin: "center" }}
      >
        {/* Encabezado: fecha + precio + cerrar */}
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-subtle">Reserva de parrillero</p>
            <h2 className="mt-1.5 font-display text-4xl leading-none tracking-tight">
              {formatearFechaTitulo(fecha)}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-full p-1.5 text-subtle transition hover:bg-bg hover:text-fg"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Etiqueta>Ubicación</Etiqueta>
            <Segmentado opciones={UBICACIONES} valor={ubicacion} onCambiar={handleCambiarUbicacion} />
          </div>
          <div>
            <Etiqueta>Turno</Etiqueta>
            <Segmentado opciones={TURNOS} valor={turnoSeleccionado} onCambiar={handleCambiarTurno} />
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-bg px-4 py-3 text-sm">
          <span className="flex items-center gap-2 text-muted">
            <Clock size={15} strokeWidth={1.75} />
            {horario}
          </span>
          <span className="font-medium tabular-nums">{formatearImporte(precio)}</span>
        </div>

        <div className="mt-6">
          <Etiqueta>Elegí un parrillero</Etiqueta>
          <div className="grid grid-cols-2 gap-3">
            {([1, 2] as const).map((parrillero) => (
              <SlotButton
                key={`${parrillero}-${turnoSeleccionado}-${ubicacion}`}
                parrillero={parrillero}
                reserva={buscarReserva(parrillero, turnoSeleccionado)}
                seleccionado={parrilleroSeleccionado === parrillero}
                permiteReservar={permiteReservar}
                onClick={() => setParrilleroSeleccionado((prev) => (prev === parrillero ? null : parrillero))}
              />
            ))}
          </div>
        </div>
      </div>

      {parrilleroSeleccionado !== null && (
        <SlotDetailModal
          parrillero={parrilleroSeleccionado}
          fecha={fecha}
          ubicacion={ubicacion}
          turno={turnoSeleccionado}
          horario={horario}
          precio={precio}
          reserva={buscarReserva(parrilleroSeleccionado, turnoSeleccionado)}
          usuario={usuario}
          onReservar={onReservar}
          onTogglePagado={onTogglePagado}
          onCancelar={onCancelar}
          onCerrar={() => setParrilleroSeleccionado(null)}
        />
      )}
    </div>
  );
}
