import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "../lib/iconos";
import { COLOR_HEX, tinte } from "../lib/modulos";
import type { Ingreso, Ocupacion } from "./Ingresos";

// Grilla de ocupación estilo hotelería: una fila por depto y una columna
// por día. Verde = libre, rojo = ocupado (cada estadía es una barra con
// el nombre del huésped). Se desliza de lado para ver los días que vienen.
//
// Criterio de noches (igual que buscarConflictoDeFechas): una estadía
// ocupa desde fechaIngreso hasta el día ANTERIOR a fechaSalida. El día de
// salida queda libre para que entre otro.

const DIA_MS = 86400000;
const SIN_FIN = Number.POSITIVE_INFINITY;

// Ancho fijo por día para que la grilla se pueda deslizar de lado.
const ANCHO_DIA = 46;
const ANCHO_DEPTO = 64;
const DIAS_ATRAS = 14;
const DIAS_ADELANTE = 180;

const VERDE = COLOR_HEX.emerald;
const ROJO = "#dc4a4a";
const AMARILLO = COLOR_HEX.yellow;

const OCUPACION_TEXTO: Record<Ocupacion, string> = {
  inquilino: "Inquilino",
  invitado: "Invitado",
  propietario: "Propietario",
  inquilino_anual: "Inquilino anual",
};

// Días como números enteros (días desde 1970) para comparar sin líos de horario.
function diaDeISO(fecha: string) {
  const [a, m, d] = fecha.slice(0, 10).split("-").map(Number);
  return Math.round(Date.UTC(a, m - 1, d) / DIA_MS);
}
function diaDeTimestamp(iso: string) {
  const f = new Date(iso);
  return Math.round(Date.UTC(f.getFullYear(), f.getMonth(), f.getDate()) / DIA_MS);
}
function hoyDia() {
  const f = new Date();
  return Math.round(Date.UTC(f.getFullYear(), f.getMonth(), f.getDate()) / DIA_MS);
}
function fechaDeDia(dia: number) {
  return new Date(dia * DIA_MS);
}
function textoDia(dia: number, opciones: Intl.DateTimeFormatOptions) {
  return fechaDeDia(dia).toLocaleDateString("es-UY", { ...opciones, timeZone: "UTC" });
}

interface Estadia {
  ingreso: Ingreso;
  inicio: number;
  fin: number; // exclusivo; SIN_FIN si no tiene salida
  vencida: boolean;
}

function armarEstadias(ingresos: Ingreso[], hoy: number): Estadia[] {
  return ingresos
    .filter((i) => !i.cancelado && i.fechaIngreso)
    .map((i) => {
      const inicio = diaDeISO(i.fechaIngreso);
      let fin: number;
      let vencida = false;
      if (i.finalizado) {
        // Se fue el día que se finalizó (puede ser antes o después de lo previsto).
        fin = i.fechaFinalizacion ? diaDeTimestamp(i.fechaFinalizacion) : i.fechaSalida ? diaDeISO(i.fechaSalida) : inicio + 1;
      } else if (!i.fechaSalida) {
        fin = SIN_FIN;
      } else {
        fin = diaDeISO(i.fechaSalida);
        // Pasó la salida y nadie la finalizó: sigue figurando como ocupado.
        if (fin <= hoy && inicio <= hoy) {
          vencida = true;
          fin = hoy + 1;
        }
      }
      return { ingreso: i, inicio, fin: Math.max(fin, inicio + 1), vencida };
    });
}

function ordenarDeptos(a: string, b: string) {
  return a.localeCompare(b, "es", { numeric: true });
}

export default function GrillaOcupacion({
  ingresos,
  onSeleccionar,
}: {
  ingresos: Ingreso[];
  onSeleccionar: (ingreso: Ingreso) => void;
}) {
  const hoy = hoyDia();
  const desde = hoy - DIAS_ATRAS;
  const hasta = hoy + DIAS_ADELANTE;
  const total = hasta - desde;

  const scrollRef = useRef<HTMLDivElement>(null);
  const [primerVisible, setPrimerVisible] = useState(hoy);
  const [cantVisibles, setCantVisibles] = useState(14);

  const estadias = useMemo(() => armarEstadias(ingresos, hoy), [ingresos, hoy]);

  const porDepto = useMemo(() => {
    const mapa = new Map<string, Estadia[]>();
    for (const e of estadias) {
      const depto = e.ingreso.apartamento.trim();
      if (!depto) continue;
      if (!mapa.has(depto)) mapa.set(depto, []);
      mapa.get(depto)!.push(e);
    }
    return mapa;
  }, [estadias]);

  // Orden por actividad: arriba los que tienen a alguien adentro HOY,
  // después los que tienen una reserva próxima (la más cercana primero) y
  // al final los que solo tuvieron estadías pasadas (la más reciente primero).
  const deptos = useMemo(() => {
    const prioridad = (depto: string): [number, number] => {
      const lista = porDepto.get(depto) ?? [];
      if (lista.some((e) => e.inicio <= hoy && e.fin > hoy)) return [0, 0];
      const proximas = lista.filter((e) => e.inicio > hoy).map((e) => e.inicio);
      if (proximas.length > 0) return [1, Math.min(...proximas)];
      return [2, -Math.max(...lista.map((e) => (e.fin === SIN_FIN ? e.inicio : e.fin)))];
    };
    return [...porDepto.keys()].sort((a, b) => {
      const [ga, va] = prioridad(a);
      const [gb, vb] = prioridad(b);
      return ga - gb || va - vb || ordenarDeptos(a, b);
    });
  }, [porDepto, hoy]);

  // Destino del deslizamiento suave (rueda del mouse y flechas).
  const destinoRef = useRef(0);
  const animandoRef = useRef(false);

  const animarHacia = (destino: number) => {
    const el = scrollRef.current;
    if (!el) return;
    destinoRef.current = Math.max(0, Math.min(destino, el.scrollWidth - el.clientWidth));
    if (animandoRef.current) return;
    animandoRef.current = true;
    const paso = () => {
      const actual = el.scrollLeft;
      const falta = destinoRef.current - actual;
      if (Math.abs(falta) < 0.5) {
        el.scrollLeft = destinoRef.current;
        animandoRef.current = false;
        return;
      }
      // Acerca un 20% de lo que falta en cada cuadro: arranca rápido y frena suave.
      el.scrollLeft = actual + falta * 0.2;
      requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  };

  const irADia = (dia: number) => animarHacia((dia - desde) * ANCHO_DIA);

  const actualizarVisibles = () => {
    const el = scrollRef.current;
    if (!el) return;
    // Con valores iguales React no vuelve a renderizar: solo cambia cada 46px.
    setPrimerVisible(desde + Math.round(el.scrollLeft / ANCHO_DIA));
    setCantVisibles(Math.max(1, Math.floor((el.clientWidth - ANCHO_DEPTO) / ANCHO_DIA)));
    if (!animandoRef.current) destinoRef.current = el.scrollLeft;
  };

  // Arranca mostrando hoy. La rueda del mouse (vertical) también desliza
  // la grilla de lado, con animación, mientras haya para dónde ir.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollLeft = DIAS_ATRAS * ANCHO_DIA;
    destinoRef.current = el.scrollLeft;
    actualizarVisibles();
    const onWheel = (ev: WheelEvent) => {
      if (Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return;
      const max = el.scrollWidth - el.clientWidth;
      const base = animandoRef.current ? destinoRef.current : el.scrollLeft;
      const puede = ev.deltaY > 0 ? base < max - 1 : base > 0;
      if (!puede) return;
      ev.preventDefault();
      // deltaMode 1 = líneas (algunos mouse en Windows): pasarlo a píxeles.
      const delta = ev.deltaMode === 1 ? ev.deltaY * 40 : ev.deltaY;
      animarHacia(base + delta);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", actualizarVisibles);
    return () => {
      el.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", actualizarVisibles);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deptos.length > 0]);

  const ultimoVisible = primerVisible + cantVisibles - 1;
  const rango = `${textoDia(primerVisible, { day: "numeric", month: "short" })} – ${textoDia(ultimoVisible, {
    day: "numeric",
    month: "short",
    year: "numeric",
  })}`;

  // Todo lo pesado (cabecera de días + filas) se arma una sola vez: al
  // deslizar solo cambia el texto del rango, no se vuelve a dibujar la grilla.
  const lienzo = useMemo(() => {
    const corto = (d: number) => textoDia(d, { day: "numeric", month: "short" });
    const anchoTotal = total * ANCHO_DIA;
    const anchoPasado = DIAS_ATRAS * ANCHO_DIA;
    // Casilleros verdes dibujados con un degradé que se repite (1 elemento
    // por fila en vez de uno por día). El píxel transparente es la separación.
    const casilleros = (alfa: number) =>
      `repeating-linear-gradient(to right, ${tinte(VERDE, alfa)} 0 ${ANCHO_DIA - 1}px, transparent ${
        ANCHO_DIA - 1
      }px ${ANCHO_DIA}px)`;

    return (
      <div style={{ width: ANCHO_DEPTO + anchoTotal }}>
        {/* Cabecera de días */}
        <div className="flex">
          <div className="sticky left-0 z-20 shrink-0 bg-surface" style={{ width: ANCHO_DEPTO }} />
          <div className="flex">
            {Array.from({ length: total }, (_, i) => {
              const d = desde + i;
              const fecha = fechaDeDia(d);
              const finde = [0, 6].includes(fecha.getUTCDay());
              const inicioMes = fecha.getUTCDate() === 1;
              return (
                <div key={d} className="flex shrink-0 flex-col items-center pb-2" style={{ width: ANCHO_DIA }}>
                  <span className={`h-4 text-[10px] font-medium uppercase text-muted ${inicioMes ? "" : "invisible"}`}>
                    {textoDia(d, { month: "short" }).replace(".", "")}
                  </span>
                  <span className={`text-[10px] uppercase ${finde ? "text-muted" : "text-subtle"}`}>
                    {textoDia(d, { weekday: "short" }).slice(0, 2)}
                  </span>
                  <span
                    className={`mt-1 flex h-6 w-6 items-center justify-center rounded-full text-xs tabular-nums ${
                      d === hoy ? "bg-fg font-medium text-bg" : d < hoy ? "text-subtle" : "text-fg"
                    }`}
                  >
                    {fecha.getUTCDate()}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Filas */}
        <div className="flex flex-col gap-1.5">
          {deptos.map((depto) => (
            <div key={depto} className="flex items-center">
              <div
                className="sticky left-0 z-20 flex h-10 shrink-0 items-center bg-surface font-display text-xl leading-none tabular-nums text-fg"
                style={{ width: ANCHO_DEPTO }}
              >
                {depto}
              </div>
              <div className="relative h-10 shrink-0" style={{ width: anchoTotal }}>
                {/* Fondo verde: pasado más tenue, hoy más marcado */}
                <div className="absolute inset-y-0 left-0" style={{ width: anchoPasado, background: casilleros(0.08) }} />
                <div
                  className="absolute inset-y-0"
                  style={{ left: anchoPasado, width: anchoTotal - anchoPasado, background: casilleros(0.18) }}
                />
                <div
                  className="absolute inset-y-0"
                  style={{ left: anchoPasado, width: ANCHO_DIA - 1, background: tinte(VERDE, 0.14) }}
                />

                {/* Estadías (rojo) */}
                {(porDepto.get(depto) ?? [])
                  .filter((e) => e.inicio < hasta && e.fin > desde)
                  .map((e) => {
                    const desdeCol = Math.max(e.inicio, desde) - desde;
                    const hastaCol = Math.min(e.fin, hasta) - desde;
                    const color = e.vencida ? AMARILLO : ROJO;
                    const salida = e.fin === SIN_FIN ? "sin salida fija" : `sale ${corto(e.fin)}`;
                    return (
                      <button
                        type="button"
                        key={e.ingreso.id}
                        onClick={() => onSeleccionar(e.ingreso)}
                        title={`${e.ingreso.nombre} · ${OCUPACION_TEXTO[e.ingreso.ocupacion] ?? ""}\nEntra ${corto(
                          e.inicio
                        )} · ${salida}${e.vencida ? "\nVenció la salida: falta finalizar" : ""}${
                          e.ingreso.finalizado ? "\nFinalizado" : ""
                        }`}
                        className={`absolute inset-y-0 z-10 flex cursor-pointer items-center px-2 text-left text-xs font-medium text-fg transition-[filter] hover:brightness-125 ${
                          e.inicio < desde ? "" : "rounded-l-lg"
                        } ${e.fin > hasta ? "" : "rounded-r-lg"} ${e.ingreso.finalizado ? "opacity-60" : ""}`}
                        style={{
                          left: desdeCol * ANCHO_DIA,
                          width: (hastaCol - desdeCol) * ANCHO_DIA - 1,
                          background: tinte(color, 0.42),
                          boxShadow: `inset 0 0 0 1px ${tinte(color, 0.7)}`,
                        }}
                      >
                        {/* El nombre queda pegado al borde izquierdo mientras la barra se desliza. */}
                        <span className="sticky truncate" style={{ left: ANCHO_DEPTO + 8 }}>
                          {e.ingreso.nombre.split(" ")[0]}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }, [total, desde, hasta, hoy, deptos, porDepto, onSeleccionar]);

  return (
    <div className="aparecer rounded-3xl border border-line bg-surface p-5 shadow-soft">
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm font-medium tabular-nums">{rango}</p>
        <div className="flex items-center gap-1">
          <button
            onClick={() => irADia(primerVisible - 7)}
            aria-label="Semana anterior"
            className="rounded-full p-2 text-muted transition hover:bg-bg hover:text-fg"
          >
            <ChevronLeft size={16} strokeWidth={1.75} />
          </button>
          <button
            onClick={() => irADia(hoy)}
            disabled={primerVisible === hoy}
            className="rounded-full px-3 py-1.5 text-xs text-muted transition enabled:hover:bg-bg enabled:hover:text-fg disabled:opacity-40"
          >
            Hoy
          </button>
          <button
            onClick={() => irADia(primerVisible + 7)}
            aria-label="Semana siguiente"
            className="rounded-full p-2 text-muted transition hover:bg-bg hover:text-fg"
          >
            <ChevronRight size={16} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {deptos.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted">Todavía no hay estadías cargadas.</p>
      ) : (
        <div ref={scrollRef} onScroll={actualizarVisibles} className="overflow-x-auto pb-3">
          {lienzo}
        </div>
      )}

      {/* Referencias */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded" style={{ background: tinte(VERDE, 0.35) }} />
          Libre
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded" style={{ background: tinte(ROJO, 0.5) }} />
          Ocupado
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded" style={{ background: tinte(AMARILLO, 0.5) }} />
          Venció, falta finalizar
        </span>
        <span className="ml-auto text-subtle">Deslizá con la rueda del mouse · tocá una estadía para ver el detalle</span>
      </div>
    </div>
  );
}
