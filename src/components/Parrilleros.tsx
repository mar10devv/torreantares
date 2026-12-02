import { useState, useEffect } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Download } from "../lib/iconos";
import DayGrillModal, { PRECIOS } from "./DayGrillModal";
import type { ReservaParrillero, Turno, Ubicacion } from "./DayGrillModal";
import PlanillaParrilleroModal from "./PlanillaParrillero";
import { tinte } from "../lib/modulos";

import {
  crearReservaParrilleroEnDB,
  obtenerReservasParrilleroDeDB,
  actualizarReservaParrilleroEnDB,
  crearNotaEnDB,
} from "../lib/firebase";

interface Usuario {
  nombre: string;
  cargo: string;
  gmail: string;
  telefono: string;
  contrasena: string;
  accesoAdministracion?: boolean;
}

interface ParrillerosProps {
  usuario: Usuario;
  onVolver: () => void;
  onListo?: () => void;
}

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const DIAS_SEMANA = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function fechaAKey(anio: number, mes: number, dia: number) {
  return `${anio}-${String(mes + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

function esHoy(anio: number, mes: number, dia: number) {
  const hoy = new Date();
  return hoy.getFullYear() === anio && hoy.getMonth() === mes && hoy.getDate() === dia;
}

function esPasado(anio: number, mes: number, dia: number) {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const fecha = new Date(anio, mes, dia);
  return fecha < hoy;
}

// Un mes se considera "vencido" recién cuando terminó por completo (el
// último instante de su último día ya quedó atrás). Solo un mes vencido
// habilita la DESCARGA del PDF (ver PlanillaParrilleroModal).
function esMesVencido(anio: number, mes: number) {
  const finDeMes = new Date(anio, mes + 1, 0);
  finDeMes.setHours(23, 59, 59, 999);
  return finDeMes < new Date();
}

// El mes que se está viendo es el mes calendario en curso ahora mismo.
// Sirve para mostrar el botón de planilla en modo "solo preview" mientras
// el mes todavía no cerró (útil también para probar que la planilla se ve
// bien sin tener que esperar a que termine el mes).
function esMesEnCurso(anio: number, mes: number) {
  const hoy = new Date();
  return anio === hoy.getFullYear() && mes === hoy.getMonth();
}

export default function Parrilleros({ usuario, onVolver, onListo }: ParrillerosProps) {
  const [ubicacion, setUbicacion] = useState<Ubicacion>("interior");
  const [mesActual, setMesActual] = useState(() => {
    const hoy = new Date();
    return { anio: hoy.getFullYear(), mes: hoy.getMonth() };
  });
  const [diaSeleccionado, setDiaSeleccionado] = useState<string | null>(null);
  const [mostrarPlanilla, setMostrarPlanilla] = useState(false);

  // Las reservas ahora viven en Firestore, no en localStorage.
  const [reservas, setReservas] = useState<ReservaParrillero[]>([]);
  const [cargandoReservas, setCargandoReservas] = useState(true);
  const [errorReservas, setErrorReservas] = useState("");

  const cargarReservas = async () => {
    try {
      setErrorReservas("");
      const datos = await obtenerReservasParrilleroDeDB();
      setReservas(datos as unknown as ReservaParrillero[]);
    } catch (err) {
      console.error("Error al cargar reservas desde Firestore:", err);
      setErrorReservas("No se pudieron cargar las reservas. Revisá tu conexión.");
    } finally {
      setCargandoReservas(false);
    }
  };

  useEffect(() => {
    (async () => {
      await cargarReservas();
      onListo?.();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // IMPORTANTE — por qué acá no se crea ninguna factura:
  // Antes, si la reserva nacía pagada, esta función generaba la factura
  // en el mismo instante (y handleTogglePagado hacía lo mismo al marcar
  // "pagado" más tarde). Eso pisaba la regla real de facturación: una
  // factura solo debe emitirse cuando el uso del parrillero YA TERMINÓ
  // + 1 hora de margen (ver obtenerFinDeUso en DayGrillModal.tsx y
  // generarFacturasPendientes en Facturas.tsx). Al facturar acá al
  // toque, la factura salía instantánea en vez de esperar ese margen.
  // Ahora este componente solo guarda la reserva y su estado de pago;
  // la única responsable de crear facturas es la reconciliación de
  // Facturas.tsx, que corre cada vez que se abre esa pantalla y respeta
  // la espera de 1 hora.
  const handleReservar = async (
    parrillero: 1 | 2,
    turno: Turno,
    unidad: string,
    nombreCliente: string,
    emailCliente: string,
    pagado: boolean
  ) => {
    if (!diaSeleccionado) return;

    const nuevaReserva = {
      ubicacion,
      parrillero,
      fecha: diaSeleccionado,
      turno,
      unidad,
      nombreCliente,
      emailCliente,
      importe: PRECIOS[ubicacion],
      autor: usuario.nombre,
      fechaCreacion: new Date().toISOString(),
      pagado,
      cancelada: false,
    };

    try {
      await crearReservaParrilleroEnDB(nuevaReserva);
      await cargarReservas();
    } catch (err) {
      console.error("Error al crear reserva en Firestore:", err);
      setErrorReservas("No se pudo crear la reserva. Intentá de nuevo.");
    }
  };

  const handleTogglePagado = async (id: string) => {
    const reserva = reservas.find((r) => r.id === id);
    if (!reserva) return;

    const nuevoPagado = !reserva.pagado;

    try {
      await actualizarReservaParrilleroEnDB(id, { pagado: nuevoPagado });
      await cargarReservas();
    } catch (err) {
      console.error("Error al actualizar el pago en Firestore:", err);
      setErrorReservas("No se pudo actualizar el pago. Intentá de nuevo.");
    }
  };

  const handleCancelar = async (id: string, motivo: string) => {
    const reserva = reservas.find((r) => r.id === id);
    if (!reserva) return;

    try {
      await actualizarReservaParrilleroEnDB(id, {
        cancelada: true,
        fechaCancelacion: new Date().toISOString(),
        canceladoPor: usuario.nombre,
        motivoCancelacion: motivo,
      });

      // Nota automática de la cancelación, ahora en la misma colección
      // "notas" de Firestore que usa el módulo Notas.
      await crearNotaEnDB({
        contenido: `Cancela parrillero unidad ${reserva.unidad}: ${motivo}`,
        autor: usuario.nombre,
      });

      await cargarReservas();
    } catch (err) {
      console.error("Error al cancelar la reserva en Firestore:", err);
      setErrorReservas("No se pudo cancelar la reserva. Intentá de nuevo.");
    }
  };

  const { anio, mes } = mesActual;
  const primerDiaSemana = (new Date(anio, mes, 1).getDay() + 6) % 7; // Lunes = 0
  const diasEnMes = new Date(anio, mes + 1, 0).getDate();

  const celdas: (number | null)[] = [
    ...Array(primerDiaSemana).fill(null),
    ...Array.from({ length: diasEnMes }, (_, i) => i + 1),
  ];

  const cambiarMes = (delta: number) => {
    setMesActual((prev) => {
      const nuevaFecha = new Date(prev.anio, prev.mes + delta, 1);
      return { anio: nuevaFecha.getFullYear(), mes: nuevaFecha.getMonth() };
    });
  };

  const reservasActivasEnFecha = (fecha: string) =>
    reservas.filter((r) => r.fecha === fecha && r.ubicacion === ubicacion && !r.cancelada);

  const reservasDelDiaSeleccionado = diaSeleccionado
    ? reservas.filter((r) => r.fecha === diaSeleccionado && r.ubicacion === ubicacion)
    : [];

  const mesVencido = esMesVencido(anio, mes);
  const mesEnCurso = esMesEnCurso(anio, mes);

  const hayReservasEsteMesUbicacion = reservas.some((r) => {
    if (r.ubicacion !== ubicacion || r.cancelada) return false;
    const [a, m] = r.fecha.split("-").map(Number);
    return a === anio && m - 1 === mes;
  });

    const esAdmin = usuario.accesoAdministracion === true;

  // El botón aparece si el mes ya cerró (y tuvo uso), o si es el mes en
  // curso (para poder previsualizar la planilla sin esperar a que
  // termine; la descarga real igual queda bloqueada hasta que venza).
  // Además, solo lo ven los usuarios con acceso a administración.
  const mostrarBotonPlanilla = esAdmin && ((mesVencido && hayReservasEsteMesUbicacion) || mesEnCurso);

  return (
    <main className="flex min-h-screen flex-col items-center bg-bg px-6 pb-24 pt-12 text-fg">
      <div className="w-full max-w-3xl">
        {/* Encabezado */}
        <header className="aparecer flex items-end justify-between gap-4">
          <div>
            <button
              onClick={onVolver}
              className="mb-3 flex items-center gap-1.5 text-[13px] text-muted transition hover:text-fg"
            >
              <ArrowLeft size={14} strokeWidth={1.75} />
              Inicio
            </button>
            <h1 className="font-display text-5xl leading-none tracking-tight">Parrilleros</h1>
            <p className="mt-2 text-sm text-muted">Tocá un día para ver o reservar los parrilleros.</p>
          </div>

          {mostrarBotonPlanilla && (
            <button
              onClick={() => setMostrarPlanilla(true)}
              className="flex items-center gap-2 rounded-full border border-line bg-surface py-2.5 pl-4 pr-5 text-sm font-medium shadow-soft transition hover:border-line-strong"
            >
              <Download size={15} strokeWidth={1.75} />
              Planilla del mes
            </button>
          )}
        </header>

        {errorReservas && <p className="mt-6 text-sm text-danger">{errorReservas}</p>}

        {/* Barra: Adentro / Afuera + mes */}
        <div
          className="aparecer mt-8 flex items-center justify-between gap-3"
          style={{ "--delay": "60ms" } as React.CSSProperties}
        >
          <div className="flex h-11 items-center rounded-full border border-line bg-surface p-1 shadow-soft">
            {(["interior", "exterior"] as const).map((u) => (
              <button
                key={u}
                onClick={() => setUbicacion(u)}
                className={`flex h-9 items-center gap-2 rounded-full px-4 text-sm transition ${
                  ubicacion === u ? "bg-fg font-medium text-bg" : "text-muted hover:text-fg"
                }`}
              >
                {u === "interior" ? "Adentro" : "Afuera"}
                <span className={`text-xs tabular-nums ${ubicacion === u ? "opacity-70" : "text-subtle"}`}>
                  ${PRECIOS[u].toLocaleString("es-UY")}
                </span>
              </button>
            ))}
          </div>

          <div className="flex h-11 shrink-0 items-center rounded-full border border-line bg-surface p-1 shadow-soft">
            <button
              onClick={() => cambiarMes(-1)}
              aria-label="Mes anterior"
              className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition hover:bg-bg hover:text-fg"
            >
              <ChevronLeft size={16} strokeWidth={1.75} />
            </button>
            <span className="w-36 text-center text-sm font-medium tabular-nums">
              {MESES[mes]} {anio}
            </span>
            <button
              onClick={() => cambiarMes(1)}
              aria-label="Mes siguiente"
              className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition hover:bg-bg hover:text-fg"
            >
              <ChevronRight size={16} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Calendario */}
        <div className="mt-6 rounded-3xl border border-line bg-surface p-4 shadow-soft sm:p-5">
          <div className="mb-2 grid grid-cols-7 gap-2 text-center">
            {DIAS_SEMANA.map((d, i) => (
              <div
                key={d}
                className={`py-1.5 text-[11px] font-medium uppercase tracking-[0.12em] ${
                  i >= 5 ? "text-fg" : "text-subtle"
                }`}
              >
                {d}
              </div>
            ))}
          </div>

          {cargandoReservas ? (
            <div className="grid grid-cols-7 gap-2">
              {Array.from({ length: 35 }).map((_, i) => (
                <div key={i} className="aspect-[1/0.8] animate-pulse rounded-2xl bg-line" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-2" key={`${anio}-${mes}-${ubicacion}`}>
              {celdas.map((dia, index) => {
                if (dia === null) return <div key={`vacio-${index}`} />;

                const fechaKey = fechaAKey(anio, mes, dia);
                const activas = reservasActivasEnFecha(fechaKey);
                const pasado = esPasado(anio, mes, dia);
                const hoy = esHoy(anio, mes, dia);

                // Un indicador por parrillero: ocupado si tiene alguna
                // reserva activa ese día (mediodía o noche).
                const estadoParrilleros = ([1, 2] as const).map((p) =>
                  activas.some((r) => r.parrillero === p)
                );

                return (
                  <button
                    key={fechaKey}
                    onClick={() => setDiaSeleccionado(fechaKey)}
                    className={`aparecer group relative flex aspect-[1/0.8] flex-col justify-between rounded-2xl border p-2.5 text-left transition-[transform,border-color,background-color] duration-150 hover:-translate-y-0.5 hover:border-line-strong ${
                      hoy
                        ? "border-fg bg-surface"
                        : pasado
                        ? "border-transparent bg-transparent"
                        : "border-line bg-bg"
                    }`}
                    style={{ "--delay": `${Math.min(index * 12, 360)}ms` } as React.CSSProperties}
                  >
                    <div className="flex items-start justify-between">
                      <span
                        className={`text-[15px] font-medium tabular-nums leading-none ${
                          pasado && !hoy ? "text-subtle" : "text-fg"
                        }`}
                      >
                        {dia}
                      </span>
                      {hoy && (
                        <span className="rounded-full bg-fg px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-wide text-bg">
                          Hoy
                        </span>
                      )}
                    </div>

                    <div className="flex gap-1">
                      {estadoParrilleros.map((ocupado, i) => {
                        const color = ocupado ? "#dc4a4a" : "#23a07a";
                        return (
                          <span
                            key={i}
                            title={`Parrillero ${i + 1} · ${ocupado ? "ocupado" : "libre"}`}
                            className="flex h-[18px] flex-1 items-center justify-center rounded-md text-[10px] font-semibold tabular-nums"
                            style={{
                              backgroundColor: tinte(color, pasado ? 0.07 : 0.15),
                              color: pasado ? tinte(color, 0.45) : color,
                            }}
                          >
                            {i + 1}
                          </span>
                        );
                      })}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-center gap-5 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: "#23a07a" }} /> Libre
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: "#dc4a4a" }} /> Ocupado
          </span>
          <span className="text-subtle">· 1 y 2 = parrillero</span>
        </div>
      </div>

      {diaSeleccionado && (
        <DayGrillModal
          isOpen={diaSeleccionado !== null}
          onClose={() => setDiaSeleccionado(null)}
          fecha={diaSeleccionado}
          ubicacion={ubicacion}
          onCambiarUbicacion={setUbicacion}
          reservasDelDia={reservasDelDiaSeleccionado}
          usuario={usuario}
          onReservar={handleReservar}
          onTogglePagado={handleTogglePagado}
          onCancelar={handleCancelar}
        />
      )}

      {mostrarPlanilla && (
        <PlanillaParrilleroModal
          reservas={reservas}
          ubicacion={ubicacion}
          anio={anio}
          mes={mes}
          puedeDescargar={mesVencido}
          onClose={() => setMostrarPlanilla(false)}
        />
      )}
    </main>
  );
}
