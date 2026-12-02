import { useState, useEffect, useRef, useMemo } from "react";
import {
  ArrowLeft,
  Plus,
  Search,
  Phone,
  Mail,
  Home,
  MoreHorizontal,
  Pencil,
  Trash2,
  Repeat,
  Building2,
  KeyRound,
  X,
  Check,
  CarFront,
  Bike,
} from "../lib/iconos";
import { tinte } from "../lib/modulos";
import ContactoDetalleModal, { type ContactoDetalle } from "./ContactoDetalleModal";
import { MarcaInput, MARCAS_AUTO, MARCAS_MOTO, normalizarMatricula } from "./Cocheras";
import {
  crearResidenteEnDB,
  obtenerResidentesDeDB,
  actualizarResidenteEnDB,
  eliminarResidenteEnDB,
  crearVehiculoEnDB,
  actualizarVehiculoEnDB,
  buscarVehiculoPorMatriculaEnDB,
  eliminarVehiculosDeResidenteEnDB,
  crearContactoEnDB,
  actualizarContactoEnDB,
  eliminarContactoEnDB,
} from "../lib/firebase";

interface Usuario {
  nombre: string;
  cargo: string;
  gmail: string;
  telefono: string;
  contrasena: string;
}

interface PropietariosInquilinosProps {
  usuario: Usuario;
  onVolver: () => void;
  onListo?: () => void;
}

export type TipoResidente = "propietario" | "inquilino";

export interface Residente {
  id: string;
  apartamento: string;
  tipo: TipoResidente;
  nombre: string;
  apellido: string;
  telefono: string;
  email: string;
  fechaInicio?: string; // YYYY-MM-DD — legado: ya no se pide al cargar, pero se conserva en docs viejos
  activo: boolean; // false = ya no vive ahí (se fue o se vendió el depto)
  fechaFin?: string; // YYYY-MM-DD, cuándo dejó de ser el residente activo
  contactoId?: string; // id del contacto espejo en la colección "contactos"
  autor: string;
  fechaCreacion: string; // ISO
}

const TIPO_LABEL: Record<TipoResidente, string> = {
  propietario: "Propietario",
  inquilino: "Inquilino anual",
};

function hoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function normalizar(texto: string) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function formatearFecha(fecha: string) {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const d = new Date(anio, mes - 1, dia);
  return d.toLocaleDateString("es-UY", { day: "2-digit", month: "2-digit", year: "numeric" });
}

const inputClass =
  "w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none transition placeholder:text-subtle focus:border-line-strong";
const labelClass = "mb-1 block text-xs font-medium text-muted";

// Usado por Ingresos.tsx: dado un depto y un tipo ("propietario" o
// "inquilino"), busca si hay un residente ACTIVO cargado en Firestore para
// esa combinación. Devuelve undefined si no hay nada — no es un error, es
// el caso normal de "todavía no está registrado".
export async function buscarResidenteActivo(
  apartamento: string,
  tipo: TipoResidente
): Promise<Residente | undefined> {
  const datos = (await obtenerResidentesDeDB()) as unknown as Residente[];
  return datos.find(
    (r) => r.activo && r.tipo === tipo && r.apartamento === apartamento.trim()
  );
}

/* ---------------------------------------------------------- */
/* Tarjeta de residente: clickeable (abre el detalle, mismo      */
/* patrón que ContactoCard en Contactos.tsx) + menú de 3 puntitos */
/* ---------------------------------------------------------- */

function ResidenteCard({
  residente,
  orden,
  onClick,
  onEditar,
  onEliminar,
  onReemplazar,
}: {
  residente: Residente;
  orden: number;
  onClick: () => void;
  onEditar: () => void;
  onEliminar: () => void;
  onReemplazar: (nuevoTipo: TipoResidente) => void;
}) {
  const [menuAbierto, setMenuAbierto] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuAbierto(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const esPropietario = residente.tipo === "propietario";
  // Propietario = verde, inquilino = azul (hex planos: Chrome 109 no tiene color-mix)
  const color = esPropietario ? "#23a07a" : "#4f6bed";

  return (
    <div
      className="aparecer group/res relative"
      style={{ "--delay": `${Math.min(orden * 25, 400)}ms` } as React.CSSProperties}
    >
      <button
        onClick={onClick}
        className="flex w-full items-center gap-4 rounded-2xl border border-line bg-surface p-3.5 pr-14 text-left shadow-soft transition-[transform,border-color] duration-150 hover:-translate-y-px hover:border-line-strong"
      >
        <div
          className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl"
          style={{ backgroundColor: tinte(color, 0.12), color }}
        >
          <span className="font-display text-[22px] leading-none tabular-nums">{residente.apartamento}</span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-[15px] font-medium tracking-tight">
              {residente.nombre} {residente.apellido}
            </p>
            <span
              className="shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium"
              style={{ backgroundColor: tinte(color, 0.12), color }}
            >
              {TIPO_LABEL[residente.tipo]}
            </span>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[13px] text-muted">
            {residente.telefono && (
              <span className="flex items-center gap-1.5">
                <Phone size={13} strokeWidth={1.75} className="text-subtle" /> {residente.telefono}
              </span>
            )}
            {residente.email && (
              <span className="flex min-w-0 items-center gap-1.5 truncate">
                <Mail size={13} strokeWidth={1.75} className="text-subtle" /> {residente.email}
              </span>
            )}
            {residente.fechaInicio && (
              <span className="text-subtle">Desde {formatearFecha(residente.fechaInicio)}</span>
            )}
          </div>
        </div>
      </button>

      <button
        onClick={(e) => {
          e.stopPropagation();
          setMenuAbierto((prev) => !prev);
        }}
        aria-label="Opciones"
        className={`absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-2 text-subtle transition hover:bg-bg hover:text-fg ${
          menuAbierto ? "opacity-100" : "opacity-0 group-hover/res:opacity-100 focus:opacity-100"
        }`}
      >
        <MoreHorizontal size={18} strokeWidth={1.75} />
      </button>

      {menuAbierto && (
        <div
          ref={menuRef}
          onClick={(e) => e.stopPropagation()}
          className="aparecer absolute right-3 top-[calc(50%+22px)] z-20 w-52 overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-lift"
        >
          <button
            onClick={() => {
              setMenuAbierto(false);
              onEditar();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-bg"
          >
            <Pencil size={14} strokeWidth={1.75} className="text-muted" />
            Editar datos
          </button>
          <button
            onClick={() => {
              setMenuAbierto(false);
              onReemplazar("propietario");
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-bg"
          >
            <Repeat size={14} strokeWidth={1.75} style={{ color: "#23a07a" }} />
            Nuevo propietario
          </button>
          <button
            onClick={() => {
              setMenuAbierto(false);
              onReemplazar("inquilino");
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-bg"
          >
            <Repeat size={14} strokeWidth={1.75} style={{ color: "#4f6bed" }} />
            Nuevo inquilino
          </button>
          <div className="my-1 h-px bg-line" />
          <button
            onClick={() => {
              setMenuAbierto(false);
              onEliminar();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-err transition hover:bg-bg"
          >
            <Trash2 size={14} strokeWidth={1.75} />
            Eliminar registro
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------- */
/* Modal: crear / editar residente                              */
/* ---------------------------------------------------------- */

interface DatosVehiculoForm {
  tipo: "auto" | "moto";
  matricula: string;
  marca: string;
}

interface DatosResidenteForm {
  apartamento: string;
  tipo: TipoResidente;
  nombre: string;
  apellido: string;
  telefono: string;
  email: string;
  vehiculo?: DatosVehiculoForm;
}

function ResidenteModal({
  titulo,
  valoresIniciales,
  bloquearApartamento,
  // Solo se ofrece cargar vehículo al dar de alta (crear/reemplazo). En
  // edición de datos ya existentes no tocamos vehículos: eso se gestiona
  // desde el propio módulo de Cocheras para no adivinar a cuál vehículo
  // del residente correspondería el cambio.
  permitirVehiculo,
  enviando,
  onClose,
  onGuardar,
}: {
  titulo: string;
  valoresIniciales?: Partial<DatosResidenteForm>;
  /** true cuando viene de "Nuevo propietario/inquilino": el depto ya está fijado. */
  bloquearApartamento?: boolean;
  permitirVehiculo?: boolean;
  enviando?: boolean;
  onClose: () => void;
  onGuardar: (datos: DatosResidenteForm) => void;
}) {
  const [apartamento, setApartamento] = useState(valoresIniciales?.apartamento ?? "");
  const [tipo, setTipo] = useState<TipoResidente>(valoresIniciales?.tipo ?? "inquilino");
  const [nombre, setNombre] = useState(valoresIniciales?.nombre ?? "");
  const [apellido, setApellido] = useState(valoresIniciales?.apellido ?? "");
  const [telefono, setTelefono] = useState(valoresIniciales?.telefono ?? "");
  const [email, setEmail] = useState(valoresIniciales?.email ?? "");

  // --- Vehículo opcional, se carga junto con el residente ---
  const [tieneVehiculo, setTieneVehiculo] = useState(false);
  const [tipoVehiculo, setTipoVehiculo] = useState<"auto" | "moto">("auto");
  const [matriculaVehiculo, setMatriculaVehiculo] = useState("");
  const [marcaVehiculo, setMarcaVehiculo] = useState("");

  const marcasDisponibles = tipoVehiculo === "auto" ? MARCAS_AUTO : MARCAS_MOTO;

  const handleConfirmar = () => {
    const faltantes: string[] = [];
    if (!apartamento.trim()) faltantes.push("Apartamento");
    if (!nombre.trim()) faltantes.push("Nombre");
    if (!apellido.trim()) faltantes.push("Apellido");
    if (!telefono.trim()) faltantes.push("Teléfono");
    if (tieneVehiculo && !matriculaVehiculo.trim()) faltantes.push("Matrícula del vehículo");

    if (faltantes.length > 0) {
      window.alert(`Faltan completar: ${faltantes.join(", ")}`);
      return;
    }

    onGuardar({
      apartamento: apartamento.trim(),
      tipo,
      nombre: nombre.trim(),
      apellido: apellido.trim(),
      telefono: telefono.trim(),
      email: email.trim(),
      vehiculo: tieneVehiculo
        ? {
            tipo: tipoVehiculo,
            matricula: matriculaVehiculo.trim().toUpperCase(),
            marca: marcaVehiculo.trim(),
          }
        : undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 "
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="aparecer max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl border border-line bg-surface p-6 text-fg shadow-lift sm:p-8"
      >
        <div className="mb-6 flex items-start justify-between">
          <h2 className="font-display text-[32px] leading-none tracking-tight text-fg">{titulo}</h2>
          <button onClick={onClose} className="rounded-full p-2 transition hover:bg-bg">
            <X className="text-fg" size={20} />
          </button>
        </div>

        <div className="flex flex-col gap-3">
          {/* Tipo */}
          <div className="flex rounded-xl border border-line bg-bg p-1">
            <button
              type="button"
              onClick={() => setTipo("inquilino")}
              disabled={bloquearApartamento}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${
                tipo === "inquilino" ? "bg-fg text-bg" : "text-muted hover:text-fg"
              }`}
            >
              <KeyRound size={15} />
              Inquilino anual
            </button>
            <button
              type="button"
              onClick={() => setTipo("propietario")}
              disabled={bloquearApartamento}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${
                tipo === "propietario" ? "bg-ok-solid text-white" : "text-muted hover:text-fg"
              }`}
            >
              <Building2 size={15} />
              Propietario
            </button>
          </div>

          <div>
            <label className={labelClass}>Apartamento</label>
            <input
              autoFocus={!bloquearApartamento}
              type="text"
              value={apartamento}
              disabled={bloquearApartamento}
              onChange={(e) => setApartamento(e.target.value)}
              placeholder="Ej: 914"
              className={`${inputClass} ${bloquearApartamento ? "cursor-not-allowed opacity-60" : ""}`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Nombre</label>
              <input
                autoFocus={bloquearApartamento}
                type="text"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Apellido</label>
              <input
                type="text"
                value={apellido}
                onChange={(e) => setApellido(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Teléfono</label>
              <input
                type="text"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="09X XXX XXX"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>
                Email <span className="text-subtle">· opcional</span>
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          {/* Vehículo opcional: solo al dar de alta un residente nuevo,
              para cargar todo junto y no hacer perder tiempo agregándolo
              aparte desde Cocheras. */}
          {permitirVehiculo && (
            <div className="mt-1 rounded-xl border border-line bg-bg p-3">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-fg">
                <input
                  type="checkbox"
                  checked={tieneVehiculo}
                  onChange={(e) => setTieneVehiculo(e.target.checked)}
                  className="h-4 w-4 rounded border-line-strong bg-bg accent-[#4f6bed]"
                />
                ¿Tiene auto o moto? Cargalo de una vez
              </label>

              {tieneVehiculo && (
                <div className="mt-3 flex flex-col gap-3">
                  <div className="flex rounded-xl border border-line bg-bg p-1">
                    <button
                      type="button"
                      onClick={() => setTipoVehiculo("auto")}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition ${
                        tipoVehiculo === "auto" ? "bg-fg text-bg" : "text-muted hover:text-fg"
                      }`}
                    >
                      <CarFront size={15} />
                      Auto
                    </button>
                    <button
                      type="button"
                      onClick={() => setTipoVehiculo("moto")}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition ${
                        tipoVehiculo === "moto" ? "bg-fg text-bg" : "text-muted hover:text-fg"
                      }`}
                    >
                      <Bike size={15} />
                      Moto
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Matrícula</label>
                      <input
                        type="text"
                        value={matriculaVehiculo}
                        onChange={(e) => setMatriculaVehiculo(e.target.value)}
                        placeholder="Ej: ABC 1234"
                        className={`${inputClass} uppercase`}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>
                        Marca <span className="text-subtle">· opcional</span>
                      </label>
                      <MarcaInput value={marcaVehiculo} onChange={setMarcaVehiculo} marcas={marcasDisponibles} />
                    </div>
                  </div>

                  <p className="text-xs text-subtle">
                    El nombre, depto y contacto del vehículo se toman de los datos de arriba.
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="mt-2 flex gap-2">
            <button
              onClick={onClose}
              disabled={enviando}
              className="flex-1 rounded-lg border border-line px-3 py-2.5 text-sm text-fg transition hover:bg-bg disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              onClick={handleConfirmar}
              disabled={enviando}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-fg px-3 py-2.5 text-sm font-semibold text-bg transition hover:opacity-90 disabled:opacity-50"
            >
              <Check size={16} />
              {enviando ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- */
/* Pantalla principal                                            */
/* ---------------------------------------------------------- */

type EstadoModal =
  | { modo: "crear" }
  | { modo: "editar"; residente: Residente }
  | { modo: "reemplazo"; apartamento: string; tipo: TipoResidente }
  | null;

export default function PropietariosInquilinos({ usuario, onVolver, onListo }: PropietariosInquilinosProps) {
  const [busqueda, setBusqueda] = useState("");
  const [modalEstado, setModalEstado] = useState<EstadoModal>(null);
  const [enviando, setEnviando] = useState(false);
  // Residente seleccionado para ver en el modal de detalle (mismo patrón que
  // "seleccionado" en Contactos.tsx, reusando el mismo ContactoDetalleModal).
  const [seleccionado, setSeleccionado] = useState<ContactoDetalle | null>(null);

  const [residentes, setResidentes] = useState<Residente[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  const cargarResidentes = async () => {
    const datos = await obtenerResidentesDeDB();
    setResidentes(datos as unknown as Residente[]);
  };

  useEffect(() => {
    (async () => {
      try {
        setError("");
        await cargarResidentes();
      } catch (err) {
        console.error("Error al cargar residentes desde Firestore:", err);
        setError("No se pudieron cargar los propietarios/inquilinos. Revisá tu conexión.");
      } finally {
        setCargando(false);
        onListo?.();
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Si el formulario venía con datos de vehículo, lo crea en la colección
  // de Cocheras/vehículos reusando nombre, apellido, depto, teléfono y
  // correo del residente recién cargado — así no hay que volver a tipearlos
  // en el módulo de Cocheras. Se le pasa también el residenteId ya generado
  // para que el vehículo quede vinculado y se pueda borrar en cascada si el
  // residente se elimina más adelante.
  const crearVehiculoSiCorresponde = async (datos: DatosResidenteForm, residenteId: string) => {
    if (!datos.vehiculo) return;

    try {
      const datosVehiculo = {
        tipo: datos.vehiculo.tipo,
        matricula: normalizarMatricula(datos.vehiculo.matricula),
        matriculaOriginal: datos.vehiculo.matricula,
        marca: datos.vehiculo.marca,
        nombre: datos.nombre,
        apellido: datos.apellido,
        apartamento: datos.apartamento,
        telefono: datos.telefono,
        correo: datos.email,
        residenteId,
      };
      // Si la matrícula ya está en Cocheras, se actualiza ese vehículo y
      // queda vinculado al residente, en vez de crear un duplicado.
      // Solo si es del mismo depto (hay matrículas de relleno como "ABC123"
      // compartidas por varias personas: no hay que pisar el auto de otro).
      const encontrado = await buscarVehiculoPorMatriculaEnDB(datosVehiculo.matricula);
      const existente =
        encontrado && String(encontrado.apartamento ?? "").trim() === String(datos.apartamento).trim() ? encontrado : null;
      if (existente) {
        await actualizarVehiculoEnDB(existente.id, datosVehiculo);
      } else {
        await crearVehiculoEnDB({ ...datosVehiculo, autor: usuario.nombre, fechaCreacion: new Date().toISOString() });
      }
    } catch (err) {
      console.error("Error al crear vehículo en Firestore:", err);
      // No bloqueamos el alta del residente por esto: ya quedó guardado.
      // Avisamos aparte para que se pueda cargar el vehículo a mano desde Cocheras.
      window.alert(
        "El propietario/inquilino se guardó bien, pero no se pudo registrar el vehículo. Podés cargarlo a mano desde el módulo de Cocheras."
      );
    }
  };

  const handleGuardarNuevo = async (datos: DatosResidenteForm) => {
    try {
      setEnviando(true);
      const nuevoId = await crearResidenteEnDB({
        apartamento: datos.apartamento,
        tipo: datos.tipo,
        nombre: datos.nombre,
        apellido: datos.apellido,
        telefono: datos.telefono,
        email: datos.email,
        activo: true,
        autor: usuario.nombre,
        fechaCreacion: new Date().toISOString(),
      });

      // Crea el contacto espejo en Contactos y guarda su id en el residente,
      // para poder editarlo/eliminarlo en cascada más adelante.
      const contactoId = await crearContactoEnDB({
        nombre: datos.nombre,
        apellido: datos.apellido,
        apartamento: datos.apartamento,
        email: datos.email,
        telefono: datos.telefono,
        autor: usuario.nombre,
        fechaCreacion: new Date().toISOString(),
      });
      await actualizarResidenteEnDB(nuevoId, { contactoId });

      await crearVehiculoSiCorresponde(datos, nuevoId);
      await cargarResidentes();
      setModalEstado(null);
    } catch (err) {
      console.error("Error al crear residente en Firestore:", err);
      window.alert("No se pudo guardar. Revisá tu conexión e intentá de nuevo.");
    } finally {
      setEnviando(false);
    }
  };

    const handleGuardarEdicion = async (residente: Residente, datos: DatosResidenteForm) => {
    try {
      setEnviando(true);
      await actualizarResidenteEnDB(residente.id, {
        apartamento: datos.apartamento,
        tipo: datos.tipo,
        nombre: datos.nombre,
        apellido: datos.apellido,
        telefono: datos.telefono,
        email: datos.email,
      });

      // Mantiene sincronizado el contacto espejo, si existe.
      if (residente.contactoId) {
        await actualizarContactoEnDB(residente.contactoId, {
          nombre: datos.nombre,
          apellido: datos.apellido,
          apartamento: datos.apartamento,
          email: datos.email,
          telefono: datos.telefono,
        });
      }

      await cargarResidentes();
      setModalEstado(null);
    } catch (err) {
      console.error("Error al editar residente en Firestore:", err);
      window.alert("No se pudo guardar la edición. Revisá tu conexión e intentá de nuevo.");
    } finally {
      setEnviando(false);
    }
  };

  // Al eliminar un propietario/inquilino, se borran primero sus vehículos
  // registrados en Cocheras (para no dejar autos/motos huérfanos) y recién
  // después se elimina el residente en sí.
   const handleEliminar = async (residente: Residente) => {
    const confirmado = window.confirm(
      `¿Seguro que querés eliminar el registro de ${residente.nombre} ${residente.apellido} (depto ${residente.apartamento})? Esto también eliminará sus vehículos registrados en Cocheras y su contacto en la agenda.`
    );
    if (!confirmado) return;

    try {
      await eliminarVehiculosDeResidenteEnDB({
        residenteId: residente.id,
        apartamento: residente.apartamento,
        nombre: residente.nombre,
        apellido: residente.apellido,
      });
      if (residente.contactoId) {
        await eliminarContactoEnDB(residente.contactoId);
      }
      await eliminarResidenteEnDB(residente.id);
      await cargarResidentes();
    } catch (err) {
      console.error("Error al eliminar residente en Firestore:", err);
      window.alert("No se pudo eliminar. Revisá tu conexión e intentá de nuevo.");
    }
  };

  // Archiva al residente actual (queda con activo:false y fechaFin) y abre
  // el modal para cargar a la persona nueva, con el depto ya precargado.
  const handleReemplazar = async (residente: Residente, nuevoTipo: TipoResidente) => {
    try {
      await actualizarResidenteEnDB(residente.id, { activo: false, fechaFin: hoyISO() });
      await cargarResidentes();
      setModalEstado({ modo: "reemplazo", apartamento: residente.apartamento, tipo: nuevoTipo });
    } catch (err) {
      console.error("Error al archivar residente en Firestore:", err);
      window.alert("No se pudo procesar el reemplazo. Revisá tu conexión e intentá de nuevo.");
    }
  };

  const query = normalizar(busqueda.trim());

  const [filtroTipo, setFiltroTipo] = useState<"todos" | TipoResidente>("todos");

  const conteo = useMemo(() => {
    const activos = residentes.filter((r) => r.activo);
    return {
      todos: activos.length,
      propietario: activos.filter((r) => r.tipo === "propietario").length,
      inquilino: activos.filter((r) => r.tipo === "inquilino").length,
    };
  }, [residentes]);

  const residentesFiltrados = useMemo(() => {
    const activos = residentes.filter((r) => r.activo && (filtroTipo === "todos" || r.tipo === filtroTipo));
    if (!query) return activos;
    return activos.filter((r) => {
      const nombreCompleto = normalizar(`${r.nombre} ${r.apellido}`);
      return nombreCompleto.includes(query) || r.apartamento.includes(query);
    });
  }, [residentes, query, filtroTipo]);

  const listaOrdenada = useMemo(
    () => [...residentesFiltrados].sort((a, b) => a.apartamento.localeCompare(b.apartamento, undefined, { numeric: true })),
    [residentesFiltrados]
  );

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
            <h1 className="font-display text-5xl leading-none tracking-tight">Propietarios e inquilinos</h1>
            <p className="mt-2 text-sm text-muted">Residentes fijos de cada depto.</p>
          </div>

          <button
            onClick={() => setModalEstado({ modo: "crear" })}
            className="flex items-center gap-2 rounded-full bg-fg py-2.5 pl-4 pr-5 text-sm font-medium text-bg shadow-soft transition-[opacity,transform] hover:-translate-y-px hover:opacity-90"
          >
            <Plus size={16} strokeWidth={2} />
            Agregar
          </button>
        </header>

        {error && <p className="mt-6 text-sm text-danger">{error}</p>}

        {/* Buscador + filtro por tipo */}
        <div
          className="aparecer sticky top-0 z-20 -mx-2 mt-8 flex items-center gap-3 bg-bg px-2 py-3"
          style={{ "--delay": "60ms" } as React.CSSProperties}
        >
          <div className="flex h-11 flex-1 items-center gap-2 rounded-full border border-line bg-surface pl-4 pr-1.5 shadow-soft transition focus-within:border-line-strong">
            <Search size={16} strokeWidth={1.75} className="shrink-0 text-subtle" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por apartamento o nombre…"
              className="min-w-0 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-subtle"
            />
            {busqueda && (
              <button
                onClick={() => setBusqueda("")}
                aria-label="Limpiar búsqueda"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-subtle transition hover:bg-bg hover:text-fg"
              >
                <X size={14} strokeWidth={1.75} />
              </button>
            )}
          </div>

          <div className="flex h-11 shrink-0 items-center rounded-full border border-line bg-surface p-1 shadow-soft">
            {(
              [
                ["todos", "Todos", conteo.todos],
                ["propietario", "Propietarios", conteo.propietario],
                ["inquilino", "Inquilinos", conteo.inquilino],
              ] as const
            ).map(([clave, texto, cantidad]) => (
              <button
                key={clave}
                onClick={() => setFiltroTipo(clave)}
                className={`flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm transition ${
                  filtroTipo === clave ? "bg-fg font-medium text-bg" : "text-muted hover:text-fg"
                }`}
              >
                {texto}
                <span className={`text-[11px] tabular-nums ${filtroTipo === clave ? "opacity-60" : "text-subtle"}`}>
                  {cantidad}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Lista */}
        <div className="mt-3 flex flex-col gap-2">
          {cargando ? (
            Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-[74px] animate-pulse rounded-2xl bg-line" />)
          ) : listaOrdenada.length === 0 ? (
            <div className="aparecer flex flex-col items-center py-20 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-line bg-surface text-subtle shadow-soft">
                <Home size={22} strokeWidth={1.5} />
              </div>
              <p className="mt-4 text-sm text-muted">
                {residentes.filter((r) => r.activo).length === 0
                  ? "Todavía no hay propietarios ni inquilinos cargados."
                  : "No se encontró nadie con esa búsqueda."}
              </p>
            </div>
          ) : (
            listaOrdenada.map((residente, i) => (
              <ResidenteCard
                key={residente.id}
                residente={residente}
                orden={i}
                onClick={() =>
                  setSeleccionado({
                    nombre: `${residente.nombre} ${residente.apellido}`,
                    subtitulo: `Depto ${residente.apartamento} · ${TIPO_LABEL[residente.tipo]}`,
                    telefono: residente.telefono,
                    email: residente.email,
                  })
                }
                onEditar={() => setModalEstado({ modo: "editar", residente })}
                onEliminar={() => handleEliminar(residente)}
                onReemplazar={(nuevoTipo) => handleReemplazar(residente, nuevoTipo)}
              />
            ))
          )}
        </div>
      </div>

      {modalEstado?.modo === "crear" && (
        <ResidenteModal
          titulo="Nuevo propietario/inquilino"
          permitirVehiculo
          enviando={enviando}
          onClose={() => setModalEstado(null)}
          onGuardar={handleGuardarNuevo}
        />
      )}

      {modalEstado?.modo === "editar" && (
        <ResidenteModal
          titulo="Editar datos"
          valoresIniciales={modalEstado.residente}
          enviando={enviando}
          onClose={() => setModalEstado(null)}
          onGuardar={(datos) => handleGuardarEdicion(modalEstado.residente, datos)}
        />
      )}

      {modalEstado?.modo === "reemplazo" && (
        <ResidenteModal
          titulo={modalEstado.tipo === "propietario" ? "Nuevo propietario" : "Nuevo inquilino"}
          valoresIniciales={{ apartamento: modalEstado.apartamento, tipo: modalEstado.tipo }}
          bloquearApartamento
          permitirVehiculo
          enviando={enviando}
          onClose={() => setModalEstado(null)}
          onGuardar={handleGuardarNuevo}
        />
      )}

      <ContactoDetalleModal contacto={seleccionado} onClose={() => setSeleccionado(null)} />
    </main>
  );
}
