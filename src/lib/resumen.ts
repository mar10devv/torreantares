import type { Ingreso } from "../components/Ingresos";
import type { ReservaParrillero } from "../components/DayGrillModal";
import { obtenerIngresosDeDB, obtenerReservasParrilleroDeDB } from "./firebase";

// Datos del día que se muestran en el Dashboard (tarjetas de resumen y
// avisos) y en el menú lateral (puntito rojo en el módulo con avisos).
// Se leen de las mismas colecciones de Firestore que usan Ingresos y
// Parrilleros, así el comportamiento es igual en cualquier PC.

export type TipoNotificacion = "vence_hoy" | "vencida" | "parrillero_impago";

export interface Notificacion {
  id: string;
  tipo: TipoNotificacion;
  mensaje: string;
  modulo: "Ingresos" | "Parrilleros";
}

export interface Resumen {
  /** Estadías sin finalizar. */
  estadiasActivas: number;
  /** Estadías cuya salida es hoy. */
  vencenHoy: number;
  /** Reservas de parrillero para hoy (no canceladas). */
  parrillerosHoy: number;
  /** Parrilleros ya usados y todavía sin pagar. */
  parrillerosImpagos: number;
  notificaciones: Notificacion[];
}

export const RESUMEN_VACIO: Resumen = {
  estadiasActivas: 0,
  vencenHoy: 0,
  parrillerosHoy: 0,
  parrillerosImpagos: 0,
  notificaciones: [],
};

export function hoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export async function cargarResumen(): Promise<Resumen> {
  const r: Resumen = { ...RESUMEN_VACIO, notificaciones: [] };
  const hoy = hoyISO();

  try {
    const ingresos = (await obtenerIngresosDeDB()) as unknown as Ingreso[];

    ingresos.forEach((i) => {
      if (i.finalizado) return;
      r.estadiasActivas++;
      // Los propietarios pueden no tener fechaSalida (entran/salen cuando
      // quieren). Sin esta guarda, "" comparada como fecha generaba
      // notificaciones de "venció" falsas para cada propietario activo.
      if (!i.fechaSalida) return;
      if (i.fechaSalida === hoy) {
        r.vencenHoy++;
        r.notificaciones.push({
          id: `ingreso-hoy-${i.id}`,
          tipo: "vence_hoy",
          mensaje: `Hoy vence la estadía del depto ${i.apartamento}. Tocá para finalizarla.`,
          modulo: "Ingresos",
        });
      } else if (i.fechaSalida < hoy) {
        r.notificaciones.push({
          id: `ingreso-vencida-${i.id}`,
          tipo: "vencida",
          mensaje: `Venció la estadía del depto ${i.apartamento} y todavía no se marcó como finalizada. Tocá para finalizarla.`,
          modulo: "Ingresos",
        });
      }
    });
  } catch (err) {
    console.error("Error al leer ingresos desde Firestore para el resumen:", err);
    // si falla la lectura, simplemente no mostramos datos de Ingresos
  }

  try {
    const reservas = (await obtenerReservasParrilleroDeDB()) as unknown as ReservaParrillero[];

    reservas.forEach((res) => {
      if (res.cancelada) return;
      if (res.fecha === hoy) r.parrillerosHoy++;
      if (res.pagado) return;
      if (res.fecha < hoy) {
        r.parrillerosImpagos++;
        r.notificaciones.push({
          id: `parrillero-impago-${res.id}`,
          tipo: "parrillero_impago",
          mensaje: `El parrillero que usó el depto ${res.unidad} ya finalizó y sigue impago. ¿El depto ${res.unidad} ya pagó?`,
          modulo: "Parrilleros",
        });
      }
    });
  } catch (err) {
    console.error("Error al leer reservas desde Firestore para el resumen:", err);
    // ídem, no bloquea el resto del dashboard
  }

  return r;
}

/** Cantidad de avisos por módulo, para el puntito del menú lateral. */
export function alertasPorModulo(r: Resumen): Record<string, number> {
  const out: Record<string, number> = {};
  r.notificaciones.forEach((n) => {
    out[n.modulo] = (out[n.modulo] ?? 0) + 1;
  });
  return out;
}
