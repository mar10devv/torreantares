import { useState, useEffect, useRef } from "react";
import { ArrowLeft, Plus, User, Car, Phone, Mail, MapPin, Zap, AlertTriangle, Pencil, X } from "../lib/iconos";
import { NewIngresoModal, FinalizarIngresoModal, CocheraAvisoModal, CompletarLecturaUteModal } from "./IngresoModals";
import { normalizarMatricula, type Vehiculo } from "./Cocheras";
import type { Contacto } from "./Contactos";
import { buscarResidenteActivo } from "./PropietariosInquilinos";
import GrillaOcupacion from "./GrillaOcupacion";
import AvatarUsuario from "./AvatarUsuario";
import {
  crearIngresoEnDB,
  obtenerIngresosDeDB,
  actualizarIngresoEnDB,
  editarIngresoEnDB,
  crearNotaEnDB,
  crearContactoEnDB,
  actualizarContactoEnDB,
  eliminarContactoEnDB,
  crearVehiculoEnDB,
  eliminarVehiculoEnDB,
  obtenerVehiculosDeDB,
  obtenerContactosDeDB,
  buscarVehiculoPorMatriculaEnDB,
  actualizarVehiculoEnDB,
  crearResidenteEnDB,
  actualizarResidenteEnDB,
} from "../lib/firebase";

// "inquilino_anual" se suma al tipo — todavía no tiene lógica propia más
// allá de mostrarse distinto en la lista (eso lo vamos a construir en un
// paso aparte). Por ahora solo hace falta que exista como valor válido.
export type Ocupacion = "inquilino" | "invitado" | "propietario" | "inquilino_anual";

export interface Ingreso {
  id: string;
  fechaIngreso: string; // YYYY-MM-DD
  // Antes esto era obligatorio siempre. Ahora puede quedar como "" cuando
  // ocupacion es "propietario" o "inquilino_anual": el dueño entra y sale
  // cuando quiere, y el inquilino anual puede renovar/extenderse/irse
  // antes — en ambos casos no hay una fecha de salida fija que registrar
  // acá, la estadía se finaliza manualmente. Cualquier lugar del código
  // que compare esta fecha (vencido, conflicto de fechas, notificaciones)
  // tiene que tratar "" como "no aplica", nunca como una fecha real.
  fechaSalida: string; // YYYY-MM-DD (estimada) — "" si no aplica (propietario / inquilino anual)
  nombre: string;
  documento: string;
  domicilio: string;
  codigoPostal: string;
  email: string;
  telefono: string;
  ciudad: string;
  apartamento: string;
  /** Si el ingreso debe cobrar luz. Si es false, no se pide ni se cobra nada de UTE. */
  tomaConsumoUte: boolean;
  /** Solo tiene sentido si tomaConsumoUte es true. Puede faltar si no dio tiempo de tomarla al ingresar. */
  lecturaUteEntrada?: number;
  lecturaUteSalida?: number;
  ocupacion: Ocupacion;
  auto?: string;
  matricula?: string;
  autor: string;
  fechaCreacion: string; // ISO
  finalizado: boolean;
  fechaFinalizacion?: string;
  importeUte?: number;
  cancelado?: boolean;
  motivoCancelacion?: string;
    /** id del contacto que se creó automáticamente en Contactos al registrar este ingreso. */
  contactoRegistradoId?: string;
  /** id del vehículo que se creó automáticamente en Cocheras (solo si se cargó matrícula). */
  vehiculoRegistradoId?: string;
  /** true = ya se le generó la factura correspondiente (ver generarFacturasPendientesDeIngresos en lib/firebase.ts). */
  facturada?: boolean;
}

interface Usuario {
  nombre: string;
  cargo: string;
  gmail: string;
  telefono: string;
  contrasena: string;
}

interface IngresosProps {
  usuario: Usuario;
  onVolver: () => void;
  onListo?: () => void;
}

export const PRECIO_UTE = 15;

export type NuevoIngresoData = Omit<
  Ingreso,
  | "id"
  | "autor"
  | "fechaCreacion"
  | "finalizado"
  | "fechaFinalizacion"
  | "importeUte"
  | "lecturaUteSalida"
  | "contactoRegistradoId"
  | "vehiculoRegistradoId"
>;

export const OCUPACION_LABEL: Record<Ocupacion, string> = {
  inquilino: "Inquilino",
  invitado: "Invitado",
  propietario: "Propietario",
  inquilino_anual: "Inquilino anual",
};

// El formulario de Ingresos pide "Nombre y apellido" en un solo campo, pero
// Contactos, Cocheras y Propietarios/Inquilinos necesitan nombre/apellido
// separados. Heurística simple: la primera palabra es el nombre, el resto
// el apellido.
function separarNombreApellido(nombreCompleto: string) {
  const partes = nombreCompleto.trim().split(/\s+/);
  const nombre = partes[0] ?? "";
  const apellido = partes.slice(1).join(" ");
  return { nombre, apellido };
}

function hoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatearFecha(fecha: string) {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const d = new Date(anio, mes - 1, dia);
  return d.toLocaleDateString("es-UY", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function formatearImporte(valor: number) {
  return valor.toLocaleString("es-UY", {
    style: "currency",
    currency: "UYU",
    maximumFractionDigits: 0,
  });
}

// Un depto puede tener varios ingresos a lo largo del tiempo: lo que no
// puede pasar es que dos se superpongan. Un ingreso activo (no finalizado
// ni cancelado) de ese mismo depto bloquea la creación de uno nuevo así:
//
// - Si tiene fechaSalida (inquilino, invitado, inquilino_anual con fecha
//   cargada): bloquea hasta esa fecha — el nuevo ingreso se permite a
//   partir del día en que el anterior termina (mismo día incluido).
// - Si NO tiene fechaSalida (propietario, o inquilino_anual sin fecha
//   fija): bloquea SIEMPRE, sin importar qué fecha se elija para el
//   ingreso nuevo, hasta que la estadía activa se finalice manualmente
//   desde la lista de ingresos.
//
// Se pueden cargar varias reservas a futuro para un mismo depto mientras
// no se pisen: dos estadías chocan solo si sus noches se superponen
// (el día de salida de una puede ser el de entrada de la otra). Una
// estadía sin fecha de salida ocupa "para siempre" desde que entra.
export function buscarConflictoDeFechas(
  ingresos: Ingreso[],
  apartamento: string,
  fechaIngreso: string,
  fechaSalida = ""
): Ingreso | undefined {
  return ingresos.find(
    (i) =>
      i.apartamento === apartamento &&
      !i.finalizado &&
      !i.cancelado &&
      (!i.fechaSalida || fechaIngreso < i.fechaSalida) &&
      (!fechaSalida || i.fechaIngreso < fechaSalida)
  );
}

// Conflicto al guardar, sea alta o edición. Al editar, la estadía no choca
// consigo misma, y si no cambiaron depto ni fechas no se revisa: completar
// un teléfono no puede quedar trabado por un choque que ya existía.
export function buscarConflictoAlGuardar(
  ingresos: Ingreso[],
  datos: Pick<Ingreso, "apartamento" | "fechaIngreso" | "fechaSalida">,
  original?: Ingreso
): Ingreso | undefined {
  if (
    original &&
    original.apartamento === datos.apartamento &&
    original.fechaIngreso === datos.fechaIngreso &&
    (original.fechaSalida ?? "") === datos.fechaSalida
  ) {
    return undefined;
  }
  return buscarConflictoDeFechas(
    ingresos.filter((i) => i.id !== original?.id),
    datos.apartamento,
    datos.fechaIngreso,
    datos.fechaSalida
  );
}

// Datos personales que todavía no se cargaron (reservas por teléfono). Un
// relleno sin letras ni números (recepción usaba "." para poder guardar)
// también cuenta como faltante.
export function datosFaltantes(
  i: Partial<Pick<Ingreso, "documento" | "domicilio" | "codigoPostal" | "ciudad" | "email" | "telefono">>
): string[] {
  const campos = [
    ["Documento de identidad", i.documento],
    ["Domicilio", i.domicilio],
    ["Código postal", i.codigoPostal],
    ["Ciudad", i.ciudad],
    ["Email", i.email],
    ["Teléfono", i.telefono],
  ] as const;
  return campos.filter(([, valor]) => !/[\p{L}\p{N}]/u.test(valor ?? "")).map(([etiqueta]) => etiqueta);
}

// Texto para avisar con qué estadía choca una reserva nueva.
export function describirConflicto(conflicto: Ingreso) {
  return conflicto.fechaSalida
    ? `${conflicto.nombre} del ${formatearFecha(conflicto.fechaIngreso)} al ${formatearFecha(conflicto.fechaSalida)}`
    : `${conflicto.nombre} (${OCUPACION_LABEL[conflicto.ocupacion]}) desde el ${formatearFecha(
        conflicto.fechaIngreso
      )}, sin fecha de salida`;
}

// Modal genérico para mostrar por qué no se pudo crear un ingreso (depto
// ocupado, o un error de Firestore). Se muestra por encima del modal
// "Nuevo ingreso", que se mantiene abierto con los datos que ya se habían
// cargado.
function ErrorIngresoModal({ mensaje, onClose }: { mensaje: string; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-overlay p-4 "
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-warn-line bg-surface p-6 shadow-lift sm:p-8"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-warn-soft text-warn">
          <AlertTriangle size={22} />
        </div>

        <h2 className="mt-4 text-base font-medium tracking-tight text-fg">No se pudo registrar el ingreso</h2>
        <p className="mt-2 text-sm text-fg">{mensaje}</p>

        <button
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-fg px-3 py-2.5 text-sm font-medium text-bg transition hover:opacity-90"
        >
          Entendido
        </button>
      </div>
    </div>
  );
}

function IngresoCard({
  ingreso,
  orden,
  onEditar,
  onFinalizar,
  onCompletarUte,
}: {
  ingreso: Ingreso;
  orden: number;
  onEditar: (ingreso: Ingreso) => void;
  onFinalizar: (ingreso: Ingreso) => void;
  onCompletarUte: (ingreso: Ingreso) => void;
}) {
  const faltaLecturaEntrada = ingreso.tomaConsumoUte && ingreso.lecturaUteEntrada === undefined;
  const faltantes = ingreso.finalizado ? [] : datosFaltantes(ingreso);

  // !!ingreso.fechaSalida evita que un propietario o inquilino anual (que
  // pueden no tener fecha de salida) se marquen como "vencidos" para
  // siempre — sin esta guarda, "" < hoyISO() da true (comparación de
  // strings), y quedaría con el badge ámbar de "venció" apenas se creara.
  const vencido = !ingreso.cancelado && !ingreso.finalizado && !!ingreso.fechaSalida && ingreso.fechaSalida < hoyISO();
  // Reserva a futuro: todavía no llegó.
  const esReserva = !ingreso.cancelado && !ingreso.finalizado && ingreso.fechaIngreso > hoyISO();

  const estado = esReserva
    ? { texto: "Reservado", clase: "bg-line text-muted", punto: "bg-subtle" }
    : ingreso.cancelado
    ? { texto: "Canceló", clase: "bg-err-soft text-err", punto: "bg-err-solid" }
    : ingreso.finalizado
    ? { texto: "Finalizado", clase: "bg-line text-muted", punto: "bg-subtle" }
    : vencido
    ? { texto: "Venció · validar", clase: "bg-warn-soft text-warn", punto: "bg-warn-solid" }
    : { texto: "Activo", clase: "bg-ok-soft text-ok", punto: "bg-ok-solid" };

  return (
    <div
      className={`aparecer flex flex-col gap-4 rounded-3xl border bg-surface p-5 shadow-soft ${
        vencido ? "border-warn-line" : "border-line"
      } ${ingreso.finalizado ? "opacity-80" : ""}`}
      style={{ "--delay": `${Math.min(orden * 40, 400)}ms` } as React.CSSProperties}
    >
      {/* Cabecera: depto grande + nombre + estado */}
      <div className="flex items-start gap-4">
        <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl border border-line bg-bg">
          <span className="text-[9.5px] uppercase tracking-[0.12em] text-subtle">Depto</span>
          <span className="font-display text-2xl leading-none tabular-nums">{ingreso.apartamento}</span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <p className="truncate text-[17px] font-medium tracking-tight">{ingreso.nombre}</p>
            <span
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11.5px] font-medium ${estado.clase}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${estado.punto}`} />
              {estado.texto}
            </span>
          </div>
          <p className="mt-0.5 text-[13px] text-muted">
            {OCUPACION_LABEL[ingreso.ocupacion]} · {formatearFecha(ingreso.fechaIngreso)}
            {ingreso.fechaSalida ? ` → ${formatearFecha(ingreso.fechaSalida)}` : " · sin salida fija"}
          </p>
        </div>
      </div>

      {/* Datos de contacto */}
      {(ingreso.telefono || ingreso.email || ingreso.ciudad || ingreso.auto) && (
        <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-muted">
          {ingreso.telefono && (
            <span className="flex items-center gap-1.5">
              <Phone size={13} strokeWidth={1.75} className="text-subtle" /> {ingreso.telefono}
            </span>
          )}
          {ingreso.email && (
            <span className="flex items-center gap-1.5">
              <Mail size={13} strokeWidth={1.75} className="text-subtle" /> {ingreso.email}
            </span>
          )}
          {ingreso.ciudad && (
            <span className="flex items-center gap-1.5">
              <MapPin size={13} strokeWidth={1.75} className="text-subtle" /> {ingreso.ciudad}
            </span>
          )}
          {ingreso.auto && (
            <span className="flex items-center gap-1.5">
              <Car size={13} strokeWidth={1.75} className="text-subtle" /> {ingreso.auto}
              {ingreso.matricula && ` · ${ingreso.matricula}`}
            </span>
          )}
        </div>
      )}

      {vencido && (
        <div className="flex items-start gap-2 rounded-xl bg-warn-soft px-3.5 py-2.5 text-[13px] leading-snug text-warn">
          <AlertTriangle size={15} strokeWidth={1.75} className="mt-px shrink-0" />
          La fecha de salida ya pasó y la estadía sigue activa. Mientras no se finalice, el depto{" "}
          {ingreso.apartamento} sigue bloqueado para un ingreso nuevo.
        </div>
      )}

      {ingreso.cancelado ? (
        <div className="rounded-xl bg-err-soft px-3.5 py-2.5 text-[13px] text-err">
          Motivo: {ingreso.motivoCancelacion}
        </div>
      ) : !ingreso.tomaConsumoUte ? (
        <div className="flex items-center gap-2 rounded-xl bg-bg px-3.5 py-2.5 text-[13px] text-subtle">
          <Zap size={14} strokeWidth={1.75} /> No se cobra luz en esta estadía
        </div>
      ) : (
        <div className="flex items-center justify-between rounded-xl bg-bg px-3.5 py-2.5 text-[13px] text-muted">
          <span className="flex items-center gap-2">
            <Zap size={14} strokeWidth={1.75} />
            {ingreso.lecturaUteEntrada !== undefined ? (
              <>
                UTE entrada <span className="font-medium tabular-nums text-fg">{ingreso.lecturaUteEntrada}</span>
                {ingreso.finalizado && ingreso.lecturaUteSalida !== undefined && (
                  <>
                    · salida <span className="font-medium tabular-nums text-fg">{ingreso.lecturaUteSalida}</span>
                  </>
                )}
              </>
            ) : (
              <span className="text-warn">Falta cargar la lectura de entrada</span>
            )}
          </span>
          {ingreso.finalizado && ingreso.importeUte !== undefined && (
            <span className="font-medium tabular-nums text-fg">{formatearImporte(ingreso.importeUte)}</span>
          )}
        </div>
      )}

      {faltantes.length > 0 && (
        <div className="flex items-start gap-2 rounded-xl bg-warn-soft px-3.5 py-2.5 text-[13px] leading-snug text-warn">
          <AlertTriangle size={15} strokeWidth={1.75} className="mt-px shrink-0" />
          Faltan datos: {faltantes.join(", ").toLowerCase()}.
        </div>
      )}

      {/* Pie: firma + acciones */}
      <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <AvatarUsuario nombre={ingreso.autor ?? ""} tamano={32} />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[13px] font-medium">{ingreso.autor}</p>
            <p className="mt-0.5 text-[12px] text-subtle">
              Registró el{" "}
              {new Date(ingreso.fechaCreacion).toLocaleString("es-UY", {
                day: "2-digit",
                month: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          </div>
        </div>

        {!ingreso.finalizado && (
          <div className="flex shrink-0 flex-wrap justify-end gap-2">
            <button
              onClick={() => onEditar(ingreso)}
              className="flex items-center gap-1.5 rounded-full border border-line px-4 py-2 text-[13px] font-medium text-fg transition hover:bg-bg"
            >
              <Pencil size={14} strokeWidth={1.75} />
              Editar
            </button>
            {!ingreso.cancelado && faltaLecturaEntrada && (
              <button
                onClick={() => onCompletarUte(ingreso)}
                className="rounded-full border border-warn-line px-4 py-2 text-[13px] font-medium text-warn transition hover:bg-warn-soft"
              >
                Cargar lectura UTE
              </button>
            )}
            <button
              onClick={() => onFinalizar(ingreso)}
              className={`rounded-full px-4 py-2 text-[13px] font-medium transition-opacity hover:opacity-90 ${
                vencido ? "bg-warn-solid text-white" : "bg-fg text-bg"
              }`}
            >
              {esReserva ? "Cancelar o finalizar" : "Finalizar estadía"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Ingresos({ usuario, onVolver, onListo }: IngresosProps) {
  // Siempre abre en la grilla; después se puede cambiar de pestaña.
  const [tab, setTab] = useState<"grilla" | "activos" | "finalizados">("grilla");
  const [modalNuevoAbierto, setModalNuevoAbierto] = useState(false);
  const [ingresoAFinalizar, setIngresoAFinalizar] = useState<Ingreso | null>(null);
  const [ingresoAEditar, setIngresoAEditar] = useState<Ingreso | null>(null);
  const [ingresoParaAvisoCochera, setIngresoParaAvisoCochera] = useState<Ingreso | null>(null);
  const [ingresoParaCompletarUte, setIngresoParaCompletarUte] = useState<Ingreso | null>(null);
  const [error, setError] = useState("");
  const [errorCreacion, setErrorCreacion] = useState<string | null>(null);
  // Estadía que se tocó en la grilla (se muestra en un modal).
  const [ingresoSeleccionado, setIngresoSeleccionado] = useState<Ingreso | null>(null);
  useEffect(() => {
    if (!ingresoSeleccionado) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setIngresoSeleccionado(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ingresoSeleccionado]);

  const ultimoIngresoCreadoRef = useRef<Ingreso | null>(null);

  const [ingresos, setIngresos] = useState<Ingreso[]>([]);
  const [cargandoIngresos, setCargandoIngresos] = useState(true);

  const cargarIngresos = async () => {
    const datos = await obtenerIngresosDeDB();
    setIngresos(datos as unknown as Ingreso[]);
  };

  useEffect(() => {
    (async () => {
      try {
        setError("");
        await cargarIngresos();
      } catch (err) {
        console.error("Error al cargar ingresos desde Firestore:", err);
        setError("No se pudieron cargar los ingresos. Revisá tu conexión.");
      } finally {
        setCargandoIngresos(false);
        onListo?.();
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Activos = quién está adentro HOY. Las reservas que todavía no
  // empezaron no aparecen acá: se ven en la grilla. Los que ya pasaron su
  // salida y nadie finalizó siguen apareciendo (para validar).
  const hoy = hoyISO();
  const activos = ingresos
    .filter((i) => !i.finalizado && i.fechaIngreso <= hoy)
    .sort((a, b) => b.fechaCreacion.localeCompare(a.fechaCreacion));
  const finalizados = ingresos
    .filter((i) => i.finalizado)
    .sort((a, b) => (b.fechaFinalizacion ?? "").localeCompare(a.fechaFinalizacion ?? ""));

  const listaVisible = tab === "activos" ? activos : finalizados;
  const vencidosCount = activos.filter((i) => !i.cancelado && !!i.fechaSalida && i.fechaSalida < hoyISO()).length;

  const handleAbrirNuevo = () => {
    setModalNuevoAbierto(true);
  };

  const handleAbrirEditar = (ingreso: Ingreso) => {
    setIngresoSeleccionado(null);
    setIngresoAEditar(ingreso);
  };
  const handleAbrirFinalizar = (ingreso: Ingreso) => {
    setIngresoSeleccionado(null);
    setIngresoAFinalizar(ingreso);
  };
  const handleAbrirCompletarUte = (ingreso: Ingreso) => {
    setIngresoSeleccionado(null);
    setIngresoParaCompletarUte(ingreso);
  };

  // Borra en Firestore el contacto y/o vehículo que se crearon automáticamente
  // al registrar este ingreso (se llama al finalizar o cancelar la estadía).
  //
  // Regla: solo los propietarios quedan guardados. Inquilinos, invitados e
  // inquilinos anuales se borran de Cocheras y Contactos al irse.
  //
  // Además de los registros que creó el propio ingreso, borra los que se
  // hayan cargado A MANO para la misma persona (pasó: recepción cargó el
  // auto en Cocheras antes del check-in, quedó duplicado y al finalizar
  // solo se borraba la copia del ingreso). Coincidencia = mismo depto y
  // (misma matrícula o mismo nombre completo). Nunca toca registros
  // vinculados a un propietario/inquilino de Propietarios (residenteId) ni
  // los que pertenecen a otra estadía que sigue activa.
  const limpiarRegistrosAsociados = async (ingreso: Ingreso) => {
    if (ingreso.ocupacion === "propietario") return;

    const normalizarTexto = (s: string | undefined) =>
      (s ?? "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
    const nombreHuesped = normalizarTexto(ingreso.nombre);
    const matriculaHuesped = ingreso.matricula ? normalizarMatricula(ingreso.matricula) : "";
    const depto = ingreso.apartamento.trim();

    // Registros de otras estadías activas: esos no se tocan.
    const otrasActivas = ingresos.filter((i) => i.id !== ingreso.id && !i.finalizado && !i.cancelado);
    const protegidos = new Set(
      otrasActivas.flatMap((i) => [i.vehiculoRegistradoId, i.contactoRegistradoId]).filter(Boolean) as string[]
    );

    try {
      const [vehiculos, contactos] = await Promise.all([obtenerVehiculosDeDB(), obtenerContactosDeDB()]);

      const vehiculosABorrar = (vehiculos as (Vehiculo & { residenteId?: string })[]).filter((v) => {
        if (protegidos.has(v.id)) return false; // lo usa otra reserva de la misma persona
        if (v.id === ingreso.vehiculoRegistradoId) return true;
        if (v.residenteId || (v.apartamento ?? "").trim() !== depto) return false;
        const mismaMatricula = !!matriculaHuesped && normalizarMatricula(v.matricula || v.matriculaOriginal || "") === matriculaHuesped;
        const mismoNombre = !!nombreHuesped && normalizarTexto(`${v.nombre} ${v.apellido}`) === nombreHuesped;
        return mismaMatricula || mismoNombre;
      });

      const contactosABorrar = (contactos as (Contacto & { residenteId?: string })[]).filter((c) => {
        if (c.id === ingreso.contactoRegistradoId) return true;
        if (protegidos.has(c.id) || c.residenteId || (c.apartamento ?? "").trim() !== depto) return false;
        return !!nombreHuesped && normalizarTexto(`${c.nombre} ${c.apellido}`) === nombreHuesped;
      });

      await Promise.all([
        ...vehiculosABorrar.map((v) => eliminarVehiculoEnDB(v.id)),
        ...contactosABorrar.map((c) => eliminarContactoEnDB(c.id)),
      ]);
    } catch (err) {
      console.error("Error al limpiar contacto/vehículo asociados:", err);
    }
  };

  // Cuando se confirma un ingreso de "propietario" (o "propietario nuevo",
  // que el modal ya normaliza a "propietario" antes de llegar acá), esos
  // datos reemplazan/actualizan el registro de Propietarios/Inquilinos
  // para ese depto. Si ya había un propietario activo ahí, se actualiza
  // (misma persona volviendo, o corrección de datos); si no había
  // ninguno, se crea uno nuevo. No bloquea el ingreso si esto falla —
  // el ingreso en sí ya se guardó bien, esto es un paso secundario.
  const sincronizarPropietarioEnRegistro = async (
    nuevoIngreso: Ingreso,
    nombrePila: string,
    apellido: string
  ) => {
    try {
      const existente = await buscarResidenteActivo(nuevoIngreso.apartamento, "propietario");

      const datosResidente = {
        apartamento: nuevoIngreso.apartamento,
        tipo: "propietario" as const,
        nombre: nombrePila || nuevoIngreso.nombre,
        apellido,
        // Si la reserva se cargó sin estos datos, no se pisan los que ya había.
        telefono: nuevoIngreso.telefono || existente?.telefono || "",
        email: nuevoIngreso.email || existente?.email || "",
        fechaInicio: existente?.fechaInicio ?? nuevoIngreso.fechaIngreso,
        activo: true,
        autor: usuario.nombre,
        fechaCreacion: existente?.fechaCreacion ?? new Date().toISOString(),
      };

      if (existente) {
        await actualizarResidenteEnDB(existente.id, datosResidente);
      } else {
        await crearResidenteEnDB(datosResidente);
      }
    } catch (err) {
      console.error("Error al sincronizar el propietario en Propietarios/Inquilinos:", err);
      // no bloqueamos el ingreso si esto falla
    }
  };

  // Avisa si las fechas chocan con otra estadía. Devuelve true si hay choque.
  const avisarConflicto = (datos: NuevoIngresoData, original?: Ingreso): boolean => {
    const conflicto = buscarConflictoAlGuardar(ingresos, datos, original);
    if (!conflicto) return false;
    setErrorCreacion(
      `Esas fechas se pisan con otra estadía del depto ${datos.apartamento}: ${describirConflicto(conflicto)}.` +
        (conflicto.fechaSalida
          ? " Elegí fechas que no se superpongan (puede entrar el mismo día que el otro sale)."
          : " Primero hay que finalizar esa estadía desde la lista de ingresos activos.")
    );
    return true;
  };

  // Deja el auto de Cocheras al día con lo que se editó y devuelve el id que
  // queda vinculado al ingreso (undefined = ninguno).
  const sincronizarVehiculoEditado = async (
    original: Ingreso,
    datos: NuevoIngresoData
  ): Promise<string | undefined> => {
    const vehiculos = (await obtenerVehiculosDeDB()) as (Vehiculo & { residenteId?: string })[];
    // Si otra reserva activa usa el mismo auto, no se modifica ni se borra.
    const compartido = ingresos.some(
      (i) =>
        i.id !== original.id &&
        !i.finalizado &&
        !i.cancelado &&
        !!original.vehiculoRegistradoId &&
        i.vehiculoRegistradoId === original.vehiculoRegistradoId
    );
    const vinculado = compartido ? undefined : vehiculos.find((v) => v.id === original.vehiculoRegistradoId);
    const matricula = normalizarMatricula(datos.matricula ?? "");

    if (!matricula) {
      // Ya no tiene auto. El de un propietario queda guardado en Cocheras.
      if (vinculado && original.ocupacion !== "propietario") await eliminarVehiculoEnDB(vinculado.id);
      return undefined;
    }

    const { nombre, apellido } = separarNombreApellido(datos.nombre);
    const datosVehiculo = {
      matriculaOriginal: (datos.matricula ?? "").trim().toUpperCase(),
      matricula,
      nombre: nombre || datos.nombre,
      apellido,
      apartamento: datos.apartamento,
      telefono: datos.telefono,
      correo: datos.email,
      ...(datos.auto ? { marca: datos.auto } : {}),
    };

    // Puede que esa matrícula ya esté cargada para el depto (a mano, o de un
    // propietario): se usa ese registro en vez de duplicarlo.
    const otro = vehiculos.find(
      (v) =>
        v.id !== vinculado?.id &&
        normalizarMatricula(v.matricula || v.matriculaOriginal || "") === matricula &&
        (v.apartamento ?? "").trim() === datos.apartamento.trim()
    );
    if (otro) {
      if (vinculado && original.ocupacion !== "propietario") await eliminarVehiculoEnDB(vinculado.id);
      if (otro.residenteId) return undefined;
      await actualizarVehiculoEnDB(otro.id, datosVehiculo);
      return otro.id;
    }
    if (vinculado) {
      await actualizarVehiculoEnDB(vinculado.id, datosVehiculo);
      return vinculado.id;
    }
    return crearVehiculoEnDB({
      tipo: "auto",
      marca: "",
      ...datosVehiculo,
      autor: usuario.nombre,
      fechaCreacion: new Date().toISOString(),
    });
  };

  const handleEditarIngreso = async (original: Ingreso, datos: NuevoIngresoData): Promise<boolean> => {
    setErrorCreacion(null);
    if (avisarConflicto(datos, original)) return false;

    try {
      await editarIngresoEnDB(original.id, datos);
    } catch (err) {
      console.error("Error al editar el ingreso en Firestore:", err);
      setErrorCreacion("No se pudieron guardar los cambios. Revisá tu conexión e intentá de nuevo.");
      return false;
    }

    // El ingreso ya quedó guardado: lo que sigue actualiza los registros que
    // dependen de él. Si algo falla se avisa, pero no se pierde la edición.
    const { nombre: nombrePila, apellido } = separarNombreApellido(datos.nombre);
    try {
      if (original.contactoRegistradoId) {
        const contactos = (await obtenerContactosDeDB()) as Contacto[];
        // Si alguien borró el contacto a mano, no se vuelve a crear.
        if (contactos.some((c) => c.id === original.contactoRegistradoId)) {
          await actualizarContactoEnDB(original.contactoRegistradoId, {
            nombre: nombrePila || datos.nombre,
            apellido,
            apartamento: datos.apartamento,
            email: datos.email,
            telefono: datos.telefono,
          });
        }
      }

      const vehiculoRegistradoId = await sincronizarVehiculoEditado(original, datos);
      if (vehiculoRegistradoId !== original.vehiculoRegistradoId) {
        await editarIngresoEnDB(original.id, { vehiculoRegistradoId });
      }

      if (datos.ocupacion === "propietario") {
        await sincronizarPropietarioEnRegistro({ ...original, ...datos }, nombrePila, apellido);
      }
    } catch (err) {
      console.error("Error al actualizar contacto/vehículo del ingreso editado:", err);
      setErrorCreacion(
        "El ingreso se guardó, pero no se pudo actualizar su contacto o su auto en Cocheras. Revisalos a mano."
      );
    }

    try {
      await cargarIngresos();
    } catch (err) {
      console.error("Error al recargar ingresos:", err);
      setError("Los cambios se guardaron, pero no se pudo actualizar la lista. Recargá la página.");
    }
    setIngresoAEditar(null);
    return true;
  };

  const handleCrearIngreso = async (datos: NuevoIngresoData): Promise<boolean> => {
    setErrorCreacion(null);
    if (avisarConflicto(datos)) return false;

    const { nombre: nombrePila, apellido } = separarNombreApellido(datos.nombre);

    try {
      const nuevoContacto: Omit<Contacto, "id"> = {
        nombre: nombrePila || datos.nombre,
        apellido,
        apartamento: datos.apartamento || undefined,
        email: datos.email,
        telefono: datos.telefono,
        autor: usuario.nombre,
        fechaCreacion: new Date().toISOString(),
      };
      const contactoId = await crearContactoEnDB(nuevoContacto);

      let vehiculoRegistradoId: string | undefined;
      if (datos.matricula && datos.matricula.trim()) {
        const nuevoVehiculo: Omit<Vehiculo, "id"> = {
          tipo: "auto",
          matriculaOriginal: datos.matricula.trim().toUpperCase(),
          matricula: normalizarMatricula(datos.matricula),
          marca: datos.auto ?? "",
          nombre: nombrePila || datos.nombre,
          apellido,
          apartamento: datos.apartamento,
          telefono: datos.telefono,
          correo: datos.email,
          autor: usuario.nombre,
          fechaCreacion: new Date().toISOString(),
        };
        // Si la matrícula ya está en Cocheras para este depto (por ejemplo, recepción la
        // cargó a mano antes del check-in) no se crea otra copia:
        // - si es de un propietario/inquilino de Propietarios (residenteId),
        //   se deja como está y no se vincula (no se borra al irse);
        // - si no, se actualiza con los datos de este huésped y se vincula,
        //   así se borra cuando finalice la estadía.
        // Solo se reutiliza si es del mismo depto: hay matrículas de relleno
        // (ej. "ABC123" para autos sin matrícula conocida) compartidas por
        // varias personas, y no queremos pisar el auto de otro depto.
        const encontrado = (await buscarVehiculoPorMatriculaEnDB(nuevoVehiculo.matricula)) as
          | (Vehiculo & { residenteId?: string })
          | null;
        const existente =
          encontrado && (encontrado.apartamento ?? "").trim() === datos.apartamento.trim() ? encontrado : null;
        if (!existente) {
          vehiculoRegistradoId = await crearVehiculoEnDB(nuevoVehiculo);
        } else if (!existente.residenteId) {
          const { autor: _a, fechaCreacion: _f, ...datosHuesped } = nuevoVehiculo;
          await actualizarVehiculoEnDB(existente.id, {
            ...datosHuesped,
            marca: datosHuesped.marca || existente.marca,
          });
          vehiculoRegistradoId = existente.id;
        }
      }

      const nuevoIngresoData = {
        ...datos,
        autor: usuario.nombre,
        fechaCreacion: new Date().toISOString(),
        finalizado: false,
        contactoRegistradoId: contactoId,
        vehiculoRegistradoId,
      };
      const ingresoId = await crearIngresoEnDB(nuevoIngresoData);
      const nuevoIngreso: Ingreso = { ...nuevoIngresoData, id: ingresoId };

      // Ver comentario en sincronizarPropietarioEnRegistro — solo aplica
      // cuando la ocupación final es "propietario" (el modal ya normalizó
      // "propietario nuevo" a "propietario" antes de llegar acá).
      if (nuevoIngreso.ocupacion === "propietario") {
        await sincronizarPropietarioEnRegistro(nuevoIngreso, nombrePila, apellido);
      }

      await cargarIngresos();
      setModalNuevoAbierto(false);

      if (nuevoIngreso.auto || nuevoIngreso.matricula) {
        ultimoIngresoCreadoRef.current = nuevoIngreso;
        setIngresoParaAvisoCochera(nuevoIngreso);
      } else if (nuevoIngreso.tomaConsumoUte && nuevoIngreso.lecturaUteEntrada === undefined) {
        setIngresoParaCompletarUte(nuevoIngreso);
      }

      await crearNotaEnDB({
        contenido: `Nuevo ingreso depto ${nuevoIngreso.apartamento}: ${nuevoIngreso.nombre} (${OCUPACION_LABEL[nuevoIngreso.ocupacion]}) del ${formatearFecha(nuevoIngreso.fechaIngreso)}${nuevoIngreso.fechaSalida ? ` al ${formatearFecha(nuevoIngreso.fechaSalida)}` : ""}`,
        autor: usuario.nombre,
      });

      return true;
    } catch (err) {
      console.error("Error al crear el ingreso en Firestore:", err);
      setErrorCreacion("No se pudo registrar el ingreso. Revisá tu conexión e intentá de nuevo.");
      return false;
    }
  };

  const handleCerrarAvisoCochera = () => {
    setIngresoParaAvisoCochera(null);
    const ultimo = ultimoIngresoCreadoRef.current;
    ultimoIngresoCreadoRef.current = null;
    if (ultimo && ultimo.tomaConsumoUte && ultimo.lecturaUteEntrada === undefined) {
      setIngresoParaCompletarUte(ultimo);
    }
  };

  const handleCompletarLecturaUte = async (id: string, lectura: number) => {
    try {
      await actualizarIngresoEnDB(id, { lecturaUteEntrada: lectura });
      await cargarIngresos();
    } catch (err) {
      console.error("Error al completar lectura UTE en Firestore:", err);
      setError("No se pudo guardar la lectura. Intentá de nuevo.");
    }
    setIngresoParaCompletarUte(null);
  };

  const handleFinalizarIngreso = async (
    id: string,
    lecturaUteSalida?: number,
    lecturaUteEntradaSiFaltaba?: number
  ) => {
    const ingreso = ingresos.find((i) => i.id === id);
    if (!ingreso) return;

    const cambios: Partial<Ingreso> = ingreso.tomaConsumoUte
      ? (() => {
          const entrada = ingreso.lecturaUteEntrada ?? lecturaUteEntradaSiFaltaba;
          const importeUte =
            entrada !== undefined && lecturaUteSalida !== undefined
              ? (lecturaUteSalida - entrada) * PRECIO_UTE
              : undefined;
          return {
            finalizado: true,
            lecturaUteEntrada: entrada,
            lecturaUteSalida,
            importeUte,
            fechaFinalizacion: new Date().toISOString(),
          };
        })()
      : { finalizado: true, fechaFinalizacion: new Date().toISOString() };

    try {
      await actualizarIngresoEnDB(id, cambios);
      await limpiarRegistrosAsociados(ingreso);
      await cargarIngresos();
    } catch (err) {
      console.error("Error al finalizar el ingreso en Firestore:", err);
      setError("No se pudo finalizar la estadía. Intentá de nuevo.");
    }

    setIngresoAFinalizar(null);
  };

  const handleCancelarIngreso = async (id: string, motivo: string) => {
    const ingreso = ingresos.find((i) => i.id === id);
    if (!ingreso) return;

    try {
      await actualizarIngresoEnDB(id, {
        finalizado: true,
        cancelado: true,
        motivoCancelacion: motivo,
        fechaFinalizacion: new Date().toISOString(),
      });

      await crearNotaEnDB({
        contenido: `Cancela ingreso depto ${ingreso.apartamento}: ${motivo}`,
        autor: usuario.nombre,
      });

      await limpiarRegistrosAsociados(ingreso);
      await cargarIngresos();
    } catch (err) {
      console.error("Error al cancelar el ingreso en Firestore:", err);
      setError("No se pudo cancelar el ingreso. Intentá de nuevo.");
    }

    setIngresoAFinalizar(null);
  };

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
            <h1 className="font-display text-5xl leading-none tracking-tight">Ingresos</h1>
            <p className="mt-2 text-sm text-muted">Estadías de inquilinos, invitados y propietarios.</p>
          </div>
        </header>

        {error && <p className="mt-6 text-sm text-danger">{error}</p>}

        {/* Pestañas */}
        <div
          className="aparecer mt-8 flex items-center justify-between"
          style={{ "--delay": "60ms" } as React.CSSProperties}
        >
          <div className="flex h-11 items-center rounded-full border border-line bg-surface p-1 shadow-soft">
            {(
              [
                ["grilla", "Grilla", null],
                ["activos", "Activos", activos.length],
                ["finalizados", "Finalizados", finalizados.length],
              ] as const
            ).map(([clave, texto, cantidad]) => (
              <button
                key={clave}
                onClick={() => setTab(clave)}
                className={`flex h-9 items-center gap-2 rounded-full px-4 text-sm transition ${
                  tab === clave ? "bg-fg font-medium text-bg" : "text-muted hover:text-fg"
                }`}
              >
                {texto}
                {cantidad !== null && (
                  <span
                    className={`min-w-5 rounded-full px-1.5 text-center text-[11px] tabular-nums ${
                      tab === clave ? "bg-[rgba(127,127,127,0.25)]" : "bg-bg text-subtle"
                    }`}
                  >
                    {cantidad}
                  </span>
                )}
              </button>
            ))}
          </div>

          {tab === "activos" && vencidosCount > 0 && (
            <span className="flex items-center gap-1.5 rounded-full bg-warn-soft px-3 py-1.5 text-xs font-medium text-warn">
              <AlertTriangle size={13} strokeWidth={1.75} />
              {vencidosCount} para validar
            </span>
          )}
        </div>

        {/* Nuevo ingreso: debajo de las pestañas */}
        <div className="aparecer mt-4" style={{ "--delay": "90ms" } as React.CSSProperties}>
          <button
            onClick={handleAbrirNuevo}
            className="flex items-center gap-2 rounded-full bg-fg py-2.5 pl-4 pr-5 text-sm font-medium text-bg shadow-soft transition-[opacity,transform] hover:-translate-y-px hover:opacity-90"
          >
            <Plus size={16} strokeWidth={2} />
            Nuevo ingreso
          </button>
        </div>

        {/* Lista */}
        <div className="mt-6 flex flex-col gap-4">
          {cargandoIngresos ? (
            [0, 1, 2].map((i) => <div key={i} className="h-44 animate-pulse rounded-3xl bg-line" />)
          ) : tab === "grilla" ? (
            <GrillaOcupacion ingresos={ingresos} onSeleccionar={setIngresoSeleccionado} />
          ) : listaVisible.length === 0 ? (
            <div className="aparecer flex flex-col items-center py-20 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-line bg-surface text-subtle shadow-soft">
                <User size={22} strokeWidth={1.5} />
              </div>
              <p className="mt-4 text-sm text-muted">
                {tab === "activos" ? "No hay estadías activas por ahora." : "Todavía no hay ingresos finalizados."}
              </p>
            </div>
          ) : (
            listaVisible.map((ingreso, i) => (
              <IngresoCard
                key={ingreso.id}
                ingreso={ingreso}
                orden={i}
                onEditar={handleAbrirEditar}
                onFinalizar={handleAbrirFinalizar}
                onCompletarUte={handleAbrirCompletarUte}
              />
            ))
          )}
        </div>
      </div>

      <NewIngresoModal
        isOpen={modalNuevoAbierto}
        onClose={() => setModalNuevoAbierto(false)}
        usuario={usuario}
        ingresos={ingresos}
        onCrear={handleCrearIngreso}
      />

      {ingresoAEditar && (
        <NewIngresoModal
          key={ingresoAEditar.id}
          isOpen
          ingresoInicial={ingresoAEditar}
          onClose={() => setIngresoAEditar(null)}
          usuario={usuario}
          ingresos={ingresos}
          onCrear={(datos) => handleEditarIngreso(ingresoAEditar, datos)}
        />
      )}

      <FinalizarIngresoModal
        ingreso={ingresoAFinalizar}
        onClose={() => setIngresoAFinalizar(null)}
        onFinalizar={handleFinalizarIngreso}
        onCancelar={handleCancelarIngreso}
      />

      <CocheraAvisoModal ingreso={ingresoParaAvisoCochera} onClose={handleCerrarAvisoCochera} />

      <CompletarLecturaUteModal
        ingreso={ingresoParaCompletarUte}
        onClose={() => setIngresoParaCompletarUte(null)}
        onCompletar={handleCompletarLecturaUte}
      />

      {errorCreacion && <ErrorIngresoModal mensaje={errorCreacion} onClose={() => setErrorCreacion(null)} />}

      {/* Detalle de una estadía tocada en la grilla */}
      {ingresoSeleccionado && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4"
          onClick={() => setIngresoSeleccionado(null)}
        >
          <div className="relative w-full max-w-2xl" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setIngresoSeleccionado(null)}
              aria-label="Cerrar"
              className="absolute -top-11 right-0 flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-muted shadow-soft transition hover:text-fg"
            >
              <X size={16} strokeWidth={1.75} />
            </button>
            <IngresoCard
              ingreso={ingresoSeleccionado}
              orden={0}
              onEditar={handleAbrirEditar}
              onFinalizar={handleAbrirFinalizar}
              onCompletarUte={handleAbrirCompletarUte}
            />
          </div>
        </div>
      )}
    </main>
  );
}
