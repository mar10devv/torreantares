import { useState, useEffect } from "react";
import { X, Check, Zap, CarFront, TriangleAlert } from "../lib/iconos";
import type { Ingreso, Ocupacion, NuevoIngresoData } from "./Ingresos";
import { PRECIO_UTE, buscarConflictoAlGuardar, describirConflicto, datosFaltantes } from "./Ingresos";
import { buscarCochera, UBICACION_LABEL, MENSAJE_SIN_COCHERA, MarcaInput, MARCAS_AUTO } from "./Cocheras";
import type { Cochera } from "./Cocheras";
import { buscarResidenteActivo } from "./PropietariosInquilinos";
import {
  buscarContadorUte,
  calcularTorrePorApartamento,
  MENSAJE_SIN_CONTADOR,
  MENSAJE_TORRE_NO_DETERMINADA,
} from "./Ute";

interface Usuario {
  nombre: string;
  cargo: string;
  gmail: string;
  telefono: string;
  contrasena: string;
}

// El selector de ocupación del formulario necesita un valor más que el
// tipo Ocupacion real ("propietario_nuevo") — es un concepto que solo
// existe acá, en el formulario: le dice al modal "no autocompletes, dejá
// los campos vacíos". Al confirmar el ingreso, este valor se normaliza a
// "propietario" antes de guardarse (ver handleSubmit) — en Firestore
// nunca queda guardado "propietario_nuevo", porque para todo lo demás
// (notificaciones, listados, etc.) un propietario nuevo es, ya guardado,
// un propietario común.
type OcupacionFormulario = Ocupacion | "propietario_nuevo";

function hoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatearImporte(valor: number) {
  return valor.toLocaleString("es-UY", {
    style: "currency",
    currency: "UYU",
    maximumFractionDigits: 0,
  });
}

const inputClass =
  "w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none transition placeholder:text-subtle focus:border-line-strong";
// Las lecturas de UTE usan un campo de TEXTO (no type="number") a propósito:
// en Chrome, un <input type="number"> con foco cambia su valor con la rueda
// del mouse. Al bajar por el modal con el cursor encima del campo, una
// lectura de 1200 terminaba guardándose como 1197 sin que nadie lo notara.
// soloNumero deja pasar solo dígitos: las lecturas del contador (y los
// montos en pesos) son enteros, y así "1.200" escrito con punto de miles
// se toma como 1200 y no como 1,2.
export function soloNumero(valor: string) {
  return valor.replace(/[^0-9]/g, "");
}

const labelClass = "mb-1 block text-xs font-medium text-muted";

// Aviso reutilizable: muestra qué cochera corresponde a un depto, o el mensaje
// de "no tiene cochera" si no está en la lista.
function AvisoCochera({ apartamento }: { apartamento: string }) {
  const cochera: Cochera | undefined = buscarCochera(apartamento);

  if (cochera) {
    return (
      <div className="mt-2 flex items-start gap-2 rounded-lg border border-ok-line bg-ok-soft px-3 py-2.5 text-xs leading-relaxed text-ok">
        <CarFront size={14} className="mt-0.5 shrink-0" />
        <span>
          Debe usar la cochera <span className="font-semibold">{cochera.numeroCochera}</span> ·{" "}
          {UBICACION_LABEL[cochera.ubicacion]}
        </span>
      </div>
    );
  }

  return (
    <div className="mt-2 flex items-start gap-2 rounded-lg border border-warn-line bg-warn-soft px-3 py-2.5 text-xs leading-relaxed text-warn">
      <TriangleAlert size={14} className="mt-0.5 shrink-0" />
      <span className="font-medium">{MENSAJE_SIN_COCHERA}</span>
    </div>
  );
}

// Aviso reutilizable: muestra en qué torre y con qué número está el contador
// de UTE de un depto, usando los mismos datos que la pantalla de UTE.
function AvisoUte({ apartamento }: { apartamento: string }) {
  const registro = buscarContadorUte(apartamento);

  if (!registro) {
    return (
      <div className="mt-2 flex items-start gap-2 rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-xs text-warn">
        <TriangleAlert size={14} className="mt-0.5 shrink-0" />
        <span>No hay datos de UTE cargados para este apartamento. Confirmar con administración.</span>
      </div>
    );
  }

  if (!registro.recibo) {
    return (
      <div className="mt-2 flex items-start gap-2 rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-xs text-warn">
        <TriangleAlert size={14} className="mt-0.5 shrink-0" />
        <span>{MENSAJE_SIN_CONTADOR}</span>
      </div>
    );
  }

  // La torre depende del número de APARTAMENTO (posición física real),
  // no del número de recibo — ver comentario en Ute.tsx.
  const torre = calcularTorrePorApartamento(apartamento);

  if (!torre) {
    return (
      <div className="mt-2 flex items-start gap-2 rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-xs text-warn">
        <TriangleAlert size={14} className="mt-0.5 shrink-0" />
        <span>
          Contador {registro.recibo}: {MENSAJE_TORRE_NO_DETERMINADA}
        </span>
      </div>
    );
  }

  return (
    <div className="mt-2 flex items-start gap-2 rounded-lg border border-ok-line bg-ok-soft px-3 py-2 text-xs text-ok">
      <Zap size={14} className="mt-0.5 shrink-0" />
      <span>
        Contador en torre <span className="font-semibold">{torre}</span> · número{" "}
        <span className="font-semibold">{registro.recibo}</span>
      </span>
    </div>
  );
}

/* ---------------------------------------------------------- */
/* Aviso informativo: el depto está ocupado                     */
/* (se actualiza en vivo mientras se escribe el depto o se       */
/* cambia la fecha de ingreso; ver EstadoDeptoAviso más abajo)   */
/* ---------------------------------------------------------- */
// Mensaje inline (no modal) que se actualiza en vivo mientras se escribe el
// depto o se cambia la fecha de ingreso. Rojo si hay conflicto con un
// ingreso activo de ese depto, verde si está disponible. Se muestra para
// cualquier tipo de ocupación que se esté por crear: lo que importa acá es
// si el depto está libre, no qué se está por registrar.
function EstadoDeptoAviso({ conflicto }: { conflicto: Ingreso | undefined }) {
  if (conflicto) {
    return (
      <div className="mt-2 flex items-start gap-2 rounded-lg border border-err-line bg-err-soft px-3 py-2.5 text-xs leading-relaxed text-err">
        <TriangleAlert size={14} className="mt-0.5 shrink-0" />
        <span>
          Estas fechas se pisan con <span className="font-semibold">{describirConflicto(conflicto)}</span>.
          {conflicto.fechaSalida
            ? " Elegí fechas que no se superpongan (puede entrar el mismo día que el otro sale)."
            : " Hay que finalizar esa estadía primero."}
        </span>
      </div>
    );
  }

  return (
    <div className="mt-2 flex items-start gap-2 rounded-lg border border-ok-line bg-ok-soft px-3 py-2.5 text-xs leading-relaxed text-ok">
      <Check size={14} className="mt-0.5 shrink-0" />
      <span>Depto disponible para estas fechas.</span>
    </div>
  );
}

// Aviso que aparece cuando se elige "Propietario": informa si se
// encontraron datos guardados en Propietarios/Inquilinos para ese depto
// (y por lo tanto se autocompletaron) o si no había nada (caso normal).
function AvisoAutocompletadoPropietario({
  buscando,
  encontrado,
}: {
  buscando: boolean;
  encontrado: boolean | null;
}) {
  if (buscando) {
    return (
      <div className="mt-2 flex items-start gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-xs text-muted">
        Buscando datos del propietario en Propietarios/Inquilinos…
      </div>
    );
  }

  if (encontrado === null) return null;

  if (encontrado) {
    return (
      <div className="mt-2 flex items-start gap-2 rounded-lg border border-ok-line bg-ok-soft px-3 py-2 text-xs text-ok">
        <Check size={14} className="mt-0.5 shrink-0" />
        <span>Se encontraron datos guardados para este depto — se autocompletaron abajo.</span>
      </div>
    );
  }

  return (
    <div className="mt-2 flex items-start gap-2 rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-xs text-warn">
      <TriangleAlert size={14} className="mt-0.5 shrink-0" />
      <span>No hay un propietario registrado todavía para este depto. Completá los datos abajo.</span>
    </div>
  );
}

/* ---------------------------------------------------------- */
/* Nuevo ingreso                                                */
/* ---------------------------------------------------------- */

interface NewIngresoModalProps {
  isOpen: boolean;
  onClose: () => void;
  usuario: Usuario;
  ingresos: Ingreso[];
  onCrear: (datos: NuevoIngresoData) => Promise<boolean>;
  /** Si viene, el modal edita este ingreso en vez de crear uno. Montarlo con key={id}. */
  ingresoInicial?: Ingreso;
}

const ESTADO_INICIAL = {
  fechaIngreso: hoyISO(),
  fechaSalida: "",
  nombre: "",
  documento: "",
  domicilio: "",
  codigoPostal: "",
  email: "",
  telefono: "",
  ciudad: "",
  apartamento: "",
  lecturaUteEntrada: "",
  ocupacion: "inquilino" as OcupacionFormulario,
  auto: "",
  matricula: "",
};

function formDesdeIngreso(i: Ingreso): typeof ESTADO_INICIAL {
  return {
    fechaIngreso: i.fechaIngreso ?? "",
    fechaSalida: i.fechaSalida ?? "",
    nombre: i.nombre ?? "",
    documento: i.documento ?? "",
    domicilio: i.domicilio ?? "",
    codigoPostal: i.codigoPostal ?? "",
    email: i.email ?? "",
    telefono: i.telefono ?? "",
    ciudad: i.ciudad ?? "",
    apartamento: i.apartamento ?? "",
    lecturaUteEntrada: i.lecturaUteEntrada !== undefined ? String(i.lecturaUteEntrada) : "",
    ocupacion: i.ocupacion,
    auto: i.auto ?? "",
    matricula: i.matricula ?? "",
  };
}

export function NewIngresoModal({
  isOpen,
  onClose,
  usuario,
  ingresos,
  onCrear,
  ingresoInicial,
}: NewIngresoModalProps) {
  const esEdicion = !!ingresoInicial;
  const [form, setForm] = useState(() => (ingresoInicial ? formDesdeIngreso(ingresoInicial) : ESTADO_INICIAL));
  const [tomaConsumoUte, setTomaConsumoUte] = useState(ingresoInicial?.tomaConsumoUte ?? false);
  const [tieneAuto, setTieneAuto] = useState(!!(ingresoInicial?.auto || ingresoInicial?.matricula));
  const [enviando, setEnviando] = useState(false);

  // Estado del autocompletado al elegir "Propietario": buscando (mientras
  // consulta Firestore) y si encontró algo o no, para mostrar el aviso
  // correspondiente. null = todavía no se buscó nada.
  const [buscandoPropietario, setBuscandoPropietario] = useState(false);
  const [propietarioEncontrado, setPropietarioEncontrado] = useState<boolean | null>(null);

  // "Propietario" y "propietario nuevo" comparten dos comportamientos:
  // autocompletado desde Propietarios/Inquilinos (solo "propietario", ver
  // más abajo) y no piden fecha de salida.
  const esTipoPropietario = form.ocupacion === "propietario" || form.ocupacion === "propietario_nuevo";

  // A diferencia de inquilino/invitado, propietario e inquilino_anual no
  // tienen una fecha de salida fija que registrar acá: el propietario
  // entra y sale cuando quiere, y el inquilino anual puede renovar,
  // extenderse o irse antes de cumplir el año — la duración real no se
  // sabe de antemano. En ambos casos la estadía se finaliza manualmente
  // desde la lista de ingresos activos, y mientras no se finalice, el
  // depto queda bloqueado para cualquier ingreso nuevo (ver
  // buscarConflictoDeFechas en Ingresos.tsx).
  const sinFechaSalidaFija = esTipoPropietario || form.ocupacion === "inquilino_anual";

  // Autocompletado: cada vez que la ocupación es exactamente "propietario"
  // (no "propietario nuevo", ni ningún otro tipo) y hay un depto cargado,
  // busca en Propietarios/Inquilinos. Si encuentra, llena
  // nombre/teléfono/email; si no encuentra, los deja vacíos — es el caso
  // normal de "todavía no está registrado", no un error. Con un pequeño
  // debounce para no disparar una consulta por cada tecla mientras se
  // escribe el depto.
  useEffect(() => {
    // Al editar no se autocompleta: pisaría los datos ya cargados.
    if (esEdicion) return;
    if (form.ocupacion !== "propietario") {
      setPropietarioEncontrado(null);
      return;
    }

    const depto = form.apartamento.trim();
    if (!depto) {
      setPropietarioEncontrado(null);
      return;
    }

    let cancelado = false;
    setBuscandoPropietario(true);

    const timeoutId = setTimeout(async () => {
      try {
        const residente = await buscarResidenteActivo(depto, "propietario");
        if (cancelado) return;

        setForm((prev) => ({
          ...prev,
          nombre: residente ? `${residente.nombre} ${residente.apellido}`.trim() : "",
          telefono: residente?.telefono ?? "",
          email: residente?.email ?? "",
        }));
        setPropietarioEncontrado(!!residente);
      } catch (err) {
        console.error("Error al buscar propietario en Propietarios/Inquilinos:", err);
      } finally {
        if (!cancelado) setBuscandoPropietario(false);
      }
    }, 400);

    return () => {
      cancelado = true;
      clearTimeout(timeoutId);
    };
  }, [form.ocupacion, form.apartamento]);

  // Al pasar a "Propietario nuevo", se limpian nombre/teléfono/email — así
  // no queda pegado por error el dato de un propietario anterior que se
  // haya autocompletado antes de cambiar de opción.
  useEffect(() => {
    if (form.ocupacion === "propietario_nuevo") {
      setForm((prev) => ({ ...prev, nombre: "", telefono: "", email: "" }));
      setPropietarioEncontrado(null);
    }
  }, [form.ocupacion]);

  if (!isOpen) return null;

  // Se recalcula en cada render, en vivo, mientras cambian depto o fecha de
  // ingreso — no hace falta esperar a salir del campo ni a confirmar.
  const conflicto =
    form.apartamento.trim() !== "" && form.fechaIngreso
      ? buscarConflictoAlGuardar(
          ingresos,
          {
            apartamento: form.apartamento.trim(),
            fechaIngreso: form.fechaIngreso,
            fechaSalida: sinFechaSalidaFija ? "" : form.fechaSalida,
          },
          ingresoInicial
        )
      : undefined;

  const salidaAntesDeEntrada =
    !sinFechaSalidaFija && !!form.fechaSalida && !!form.fechaIngreso && form.fechaSalida < form.fechaIngreso;

  // Una reserva a futuro (avisan por teléfono y mandan los datos después) o
  // una edición se pueden guardar con lo mínimo: depto, fechas y nombre. Si
  // la persona entra hoy, se siguen pidiendo todos los datos.
  const aceptaDatosPendientes = esEdicion || form.fechaIngreso > hoyISO();
  const pendientes = datosFaltantes(form);
  // Para quien entra hoy se exige lo mismo que siempre: que no haya vacíos.
  const hayVacios = [form.documento, form.domicilio, form.codigoPostal, form.ciudad, form.email, form.telefono].some(
    (valor) => !valor.trim()
  );

  const set = (campo: keyof typeof ESTADO_INICIAL, valor: string) =>
    setForm((prev) => ({ ...prev, [campo]: valor }));

  // Estilo de un campo obligatorio: se pone verde apenas se completa, para
  // dar feedback visual de qué falta y qué ya está listo.
  const campoClass = (valor: string) =>
    `w-full rounded-lg border px-3 py-2 text-sm text-fg outline-none transition placeholder:text-subtle focus:border-line-strong ${
      valor.trim() !== "" ? "border-ok-line bg-ok-soft" : "border-line bg-bg"
    }`;

  // Todos los campos son obligatorios (salvo en reservas a futuro y
  // ediciones, ver aceptaDatosPendientes) EXCEPTO auto/matrícula (no todos los
  // inquilinos tienen auto), la lectura de UTE (se puede cargar después),
  // y la fecha de salida cuando es propietario o inquilino anual (no hay
  // una fecha fija que registrar acá). Tampoco se deja confirmar si el
  // depto tiene un conflicto activo — hay que finalizar esa estadía antes.
  const formCompleto =
    !conflicto &&
    form.fechaIngreso.trim() !== "" &&
    (sinFechaSalidaFija || form.fechaSalida.trim() !== "") &&
    !salidaAntesDeEntrada &&
    form.nombre.trim() !== "" &&
    form.apartamento.trim() !== "" &&
    (aceptaDatosPendientes || !hayVacios);

  const handleClose = () => {
    if (enviando) return;
    setForm(ESTADO_INICIAL);
    setTomaConsumoUte(false);
    setTieneAuto(false);
    setPropietarioEncontrado(null);
    onClose();
  };

  const handleSubmit = async () => {
    const faltantes: string[] = [];
    if (!form.nombre.trim()) faltantes.push("Nombre y apellido");
    if (!aceptaDatosPendientes && hayVacios) faltantes.push(...pendientes);
    if (!form.apartamento.trim()) faltantes.push("Apartamento");
    if (!form.fechaIngreso) faltantes.push("Fecha de ingreso");
    if (!sinFechaSalidaFija && !form.fechaSalida) faltantes.push("Fecha de salida");
    // Auto/matrícula quedan siempre opcionales (no todos tienen auto), y la
    // lectura de UTE ya NO es obligatoria: si se marcó el check pero no se
    // cargó, se guarda igual y se pide después (modal de "falta la lectura").

    if (faltantes.length > 0) {
      window.alert(`Faltan completar los siguientes datos obligatorios:\n\n${faltantes.join("\n")}`);
      return;
    }

    if (conflicto) {
      window.alert(`Estas fechas se pisan con ${describirConflicto(conflicto)}.`);
      return;
    }

    const tieneLecturaValida = form.lecturaUteEntrada !== "" && !isNaN(Number(form.lecturaUteEntrada));

    // "propietario_nuevo" es un concepto solo del formulario — se guarda
    // siempre como "propietario" en Firestore (ver comentario en la
    // definición de OcupacionFormulario, arriba del todo).
    const ocupacionFinal: Ocupacion =
      form.ocupacion === "propietario_nuevo" ? "propietario" : form.ocupacion;

    const datos: NuevoIngresoData = {
      fechaIngreso: form.fechaIngreso,
      fechaSalida: sinFechaSalidaFija ? "" : form.fechaSalida,
      nombre: form.nombre.trim(),
      documento: form.documento.trim(),
      domicilio: form.domicilio.trim(),
      codigoPostal: form.codigoPostal.trim(),
      email: form.email.trim(),
      telefono: form.telefono.trim(),
      ciudad: form.ciudad.trim(),
      apartamento: form.apartamento.trim(),
      tomaConsumoUte,
      lecturaUteEntrada: tomaConsumoUte && tieneLecturaValida ? Number(form.lecturaUteEntrada) : undefined,
      ocupacion: ocupacionFinal,
      auto: tieneAuto ? form.auto.trim() || undefined : undefined,
      matricula: tieneAuto ? form.matricula.trim() || undefined : undefined,
    };

    // El padre (Ingresos.tsx) vuelve a chequear conflicto de fechas y
    // errores de Firestore, y devuelve si salió bien o no. Si falla, el
    // padre ya se encarga de mostrar el motivo en su propio modal — acá
    // solo evitamos perder lo que la persona ya completó.
    setEnviando(true);
    const exito = await onCrear(datos);
    setEnviando(false);

    if (exito) {
      setForm(ESTADO_INICIAL);
      setTomaConsumoUte(false);
      setTieneAuto(false);
      setPropietarioEncontrado(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 "
      onClick={handleClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-line bg-surface p-6 text-fg shadow-lift aparecer sm:p-8"
      >
        <div className="mb-6 flex items-start justify-between">
          <h2 className="font-display text-[32px] leading-none tracking-tight text-fg">
            {esEdicion ? "Editar ingreso" : "Nuevo ingreso"}
          </h2>
          <button onClick={handleClose} className="rounded-full p-2 transition hover:bg-bg">
            <X className="text-fg" size={20} />
          </button>
        </div>

        <div className="flex flex-col gap-4">
          {/* Apartamento y ocupación: primero de todo, para que el aviso de
              disponibilidad se vea apenas se escribe el depto. */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Apartamento</label>
              <input
                type="text"
                autoFocus
                value={form.apartamento}
                onChange={(e) => set("apartamento", e.target.value)}
                placeholder="N.º de depto"
                className={
                  form.apartamento.trim() !== ""
                    ? conflicto
                      ? "w-full rounded-lg border border-err-line bg-err-soft px-3 py-2 text-sm text-fg outline-none transition placeholder:text-subtle focus:border-err-line"
                      : "w-full rounded-lg border border-ok-line bg-ok-soft px-3 py-2 text-sm text-fg outline-none transition placeholder:text-subtle focus:border-line-strong"
                    : "w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none transition placeholder:text-subtle focus:border-line-strong"
                }
              />
            </div>
            <div>
              <label className={labelClass}>Ocupación</label>
              <select
                value={form.ocupacion}
                onChange={(e) => set("ocupacion", e.target.value)}
                className={inputClass}
              >
                <option value="inquilino" className="bg-fg text-bg">Inquilino</option>
                <option value="inquilino_anual" className="bg-fg text-bg">Inquilino anual</option>
                <option value="invitado" className="bg-fg text-bg">Invitado</option>
                <option value="propietario" className="bg-fg text-bg">Propietario</option>
                {!esEdicion && (
                  <option value="propietario_nuevo" className="bg-fg text-bg">Propietario nuevo</option>
                )}
              </select>
            </div>
          </div>

          {form.apartamento.trim() !== "" && <EstadoDeptoAviso conflicto={conflicto} />}

          {form.ocupacion === "propietario" && !esEdicion && (
            <AvisoAutocompletadoPropietario
              buscando={buscandoPropietario}
              encontrado={propietarioEncontrado}
            />
          )}

          {/* Fechas — la de salida no aplica para propietario ni inquilino anual */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Fecha de ingreso</label>
              <input
                type="date"
                value={form.fechaIngreso}
                onChange={(e) => set("fechaIngreso", e.target.value)}
                className={campoClass(form.fechaIngreso)}
              />
            </div>
            {sinFechaSalidaFija ? (
              <div>
                <label className={labelClass}>Fecha de salida</label>
                <div className="flex h-[38px] items-center rounded-lg border border-line bg-bg px-3 text-xs text-subtle">
                  {esTipoPropietario
                    ? "No aplica — entra y sale cuando quiere"
                    : "No aplica — se finaliza manualmente al terminar el contrato"}
                </div>
              </div>
            ) : (
              <div>
                <label className={labelClass}>Fecha de salida</label>
                <input
                  type="date"
                  value={form.fechaSalida}
                  onChange={(e) => set("fechaSalida", e.target.value)}
                  className={campoClass(form.fechaSalida)}
                />
              </div>
            )}
          </div>

          {salidaAntesDeEntrada && (
            <p className="-mt-2 text-xs text-err">La fecha de salida es anterior a la de ingreso.</p>
          )}

          {/* Datos del inquilino/propietario */}
          <div>
            <label className={labelClass}>Nombre y apellido</label>
            <input
              type="text"
              value={form.nombre}
              onChange={(e) => set("nombre", e.target.value)}
              placeholder="Nombre completo"
              className={campoClass(form.nombre)}
            />
          </div>

          <div>
            <label className={labelClass}>Documento de identidad</label>
            <input
              type="text"
              value={form.documento}
              onChange={(e) => set("documento", e.target.value)}
              placeholder="CI / Pasaporte"
              className={campoClass(form.documento)}
            />
          </div>

          <div>
            <label className={labelClass}>Domicilio</label>
            <input
              type="text"
              value={form.domicilio}
              onChange={(e) => set("domicilio", e.target.value)}
              placeholder="Calle y número"
              className={campoClass(form.domicilio)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Código postal</label>
              <input
                type="text"
                value={form.codigoPostal}
                onChange={(e) => set("codigoPostal", e.target.value)}
                className={campoClass(form.codigoPostal)}
              />
            </div>
            <div>
              <label className={labelClass}>Ciudad</label>
              <input
                type="text"
                value={form.ciudad}
                onChange={(e) => set("ciudad", e.target.value)}
                className={campoClass(form.ciudad)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => set("email", e.target.value)}
                className={campoClass(form.email)}
              />
            </div>
            <div>
              <label className={labelClass}>Teléfono</label>
              <input
                type="text"
                value={form.telefono}
                onChange={(e) => set("telefono", e.target.value)}
                className={campoClass(form.telefono)}
              />
            </div>
          </div>

          {/* UTE: ahora es opcional, controlado por checkbox */}
          <div className="rounded-lg border border-line bg-bg px-3 py-3">
            <label className="flex cursor-pointer select-none items-center gap-2 text-sm text-fg">
              <input
                type="checkbox"
                checked={tomaConsumoUte}
                onChange={(e) => setTomaConsumoUte(e.target.checked)}
                className="h-4 w-4 rounded border-line-strong bg-line accent-[#4f6bed]"
              />
              Tomar consumo de UTE (se cobrará la luz al finalizar la estadía)
            </label>

            {tomaConsumoUte && (
              <div className="mt-3 flex flex-col gap-1">
                <div>
                  <label className={labelClass}>
                    Lectura de UTE (entrada) <span className="text-subtle">· opcional, se puede cargar después</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <Zap size={16} className="text-subtle" />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={form.lecturaUteEntrada}
                      onChange={(e) => set("lecturaUteEntrada", soloNumero(e.target.value))}
                      placeholder="Ej: 1820"
                      className={inputClass}
                    />
                  </div>
                </div>

                {form.apartamento.trim() !== "" && <AvisoUte apartamento={form.apartamento} />}
              </div>
            )}
          </div>

          {/* Auto: detrás de un toggle, así el aviso de cochera solo aparece
              si el inquilino realmente tiene auto (no todos tienen). */}
          <div className="rounded-lg border border-line bg-bg px-3 py-3">
            <label className="flex cursor-pointer select-none items-center gap-2 text-sm text-fg">
              <input
                type="checkbox"
                checked={tieneAuto}
                onChange={(e) => setTieneAuto(e.target.checked)}
                className="h-4 w-4 rounded border-line-strong bg-line accent-[#4f6bed]"
              />
              Tiene auto
            </label>

            {tieneAuto && (
              <div className="mt-3 flex flex-col gap-1">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Auto (opcional)</label>
                    <MarcaInput value={form.auto} onChange={(v) => set("auto", v)} marcas={MARCAS_AUTO} />
                  </div>
                  <div>
                    <label className={labelClass}>Matrícula (opcional)</label>
                    <input
                      type="text"
                      value={form.matricula}
                      onChange={(e) => set("matricula", e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                {form.apartamento.trim() !== "" && <AvisoCochera apartamento={form.apartamento} />}
              </div>
            )}
          </div>

          {aceptaDatosPendientes && pendientes.length > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-warn-line bg-warn-soft px-3 py-2.5 text-xs leading-relaxed text-warn">
              <TriangleAlert size={14} className="mt-0.5 shrink-0" />
              <span>
                Podés guardar igual y completar después. Falta: {pendientes.join(", ").toLowerCase()}.
              </span>
            </div>
          )}

          <p className="text-xs text-subtle">
            {esEdicion ? (
              <>
                Registrado por <span className="text-fg">{ingresoInicial.autor}</span>
              </>
            ) : (
              <>
                Firma del funcionario: <span className="text-fg">{usuario.nombre}</span> · se registra al confirmar
              </>
            )}
          </p>

          <div className="mt-2 flex gap-2">
            <button
              onClick={handleClose}
              disabled={enviando}
              className="flex-1 rounded-lg border border-line px-3 py-2.5 text-sm text-fg transition hover:bg-bg disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              onClick={handleSubmit}
              disabled={!formCompleto || enviando}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-fg px-3 py-2.5 text-sm font-medium text-bg transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-30 disabled:text-subtle "
            >
              <Check size={16} />
              {enviando ? "Guardando…" : esEdicion ? "Guardar cambios" : "Confirmar ingreso"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- */
/* Finalizar estadía                                            */
/* ---------------------------------------------------------- */

interface FinalizarIngresoModalProps {
  ingreso: Ingreso | null;
  onClose: () => void;
  onFinalizar: (id: string, lecturaUteSalida?: number, lecturaUteEntradaSiFaltaba?: number) => void;
  onCancelar: (id: string, motivo: string) => void;
}

export function FinalizarIngresoModal({ ingreso, onClose, onFinalizar, onCancelar }: FinalizarIngresoModalProps) {
  const [modo, setModo] = useState<"finalizar" | "cancelar">("finalizar");
  const [lecturaSalida, setLecturaSalida] = useState("");
  const [lecturaEntradaFaltante, setLecturaEntradaFaltante] = useState("");
  const [motivo, setMotivo] = useState("");

  if (!ingreso) return null;

  const necesitaEntrada = ingreso.tomaConsumoUte && ingreso.lecturaUteEntrada === undefined;
  const entradaEfectiva = necesitaEntrada
    ? Number(lecturaEntradaFaltante)
    : ingreso.lecturaUteEntrada ?? 0;

  const entradaValida = !necesitaEntrada || (lecturaEntradaFaltante !== "" && !isNaN(Number(lecturaEntradaFaltante)));
  const salidaNum = Number(lecturaSalida);
  const salidaValida = lecturaSalida !== "" && !isNaN(salidaNum) && salidaNum >= entradaEfectiva;

  const esValida = !ingreso.tomaConsumoUte || (entradaValida && salidaValida);
  const consumo = ingreso.tomaConsumoUte && esValida ? salidaNum - entradaEfectiva : null;
  const importe = consumo !== null ? consumo * PRECIO_UTE : null;

  const resetYCerrar = () => {
    setLecturaSalida("");
    setLecturaEntradaFaltante("");
    setMotivo("");
    setModo("finalizar");
    onClose();
  };

  const handleConfirmar = () => {
    if (ingreso.tomaConsumoUte && !esValida) {
      window.alert("Completá la lectura de UTE correctamente (la salida debe ser mayor o igual a la entrada).");
      return;
    }
    if (ingreso.tomaConsumoUte) {
      onFinalizar(ingreso.id, salidaNum, necesitaEntrada ? Number(lecturaEntradaFaltante) : undefined);
    } else {
      onFinalizar(ingreso.id);
    }
    resetYCerrar();
  };

  const handleConfirmarCancelacion = () => {
    if (!motivo.trim()) {
      window.alert("Tenés que indicar el motivo por el que el inquilino no se quedó.");
      return;
    }
    onCancelar(ingreso.id, motivo.trim());
    resetYCerrar();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 "
      onClick={resetYCerrar}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 text-fg shadow-lift aparecer sm:p-8"
      >
        <div className="mb-6 flex items-start justify-between">
          <div>
            <h2 className="font-display text-[32px] leading-none tracking-tight text-fg">
              {modo === "finalizar" ? "Finalizar estadía" : "Cancelar ingreso"}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {ingreso.nombre} · Depto {ingreso.apartamento}
            </p>
          </div>
          <button onClick={resetYCerrar} className="rounded-full p-2 transition hover:bg-bg">
            <X className="text-fg" size={20} />
          </button>
        </div>

        {modo === "finalizar" ? (
          <div className="flex flex-col gap-4">
            {!ingreso.tomaConsumoUte ? (
              <div className="rounded-lg border border-line bg-bg px-3 py-2 text-sm text-muted">
                Esta estadía no tiene cobro de luz asociado.
              </div>
            ) : (
              <>
                {necesitaEntrada ? (
                  <div>
                    <label className={labelClass}>
                      Falta la lectura de entrada <span className="text-err">· obligatorio</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <Zap size={16} className="text-subtle" />
                      <input
                        type="text"
                        inputMode="numeric"
                        value={lecturaEntradaFaltante}
                        onChange={(e) => setLecturaEntradaFaltante(soloNumero(e.target.value))}
                        placeholder="Ej: 1820"
                        className={inputClass}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg">
                    Lectura de entrada: <span className="font-semibold text-fg">{ingreso.lecturaUteEntrada}</span>
                  </div>
                )}

                <div>
                  <label className={labelClass}>
                    Lectura de UTE (salida) <span className="text-err">· obligatorio</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <Zap size={16} className="text-subtle" />
                    <input
                      autoFocus
                      type="text"
                      inputMode="numeric"
                      value={lecturaSalida}
                      onChange={(e) => setLecturaSalida(soloNumero(e.target.value))}
                      placeholder="Ej: 2020"
                      className={inputClass}
                    />
                  </div>
                </div>

                {esValida && consumo !== null && importe !== null && (
                  <div className="flex items-center justify-between rounded-lg border border-ok-line bg-ok-soft px-3 py-2 text-sm">
                    <span className="text-muted">
                      Consumo: <span className="text-fg">{consumo}</span> × {formatearImporte(PRECIO_UTE)}
                    </span>
                    <span className="font-semibold text-ok">{formatearImporte(importe)}</span>
                  </div>
                )}
              </>
            )}

            <div className="mt-2 flex gap-2">
              <button
                onClick={resetYCerrar}
                className="flex-1 rounded-lg border border-line px-3 py-2.5 text-sm text-fg transition hover:bg-bg"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmar}
                disabled={ingreso.tomaConsumoUte && !esValida}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-fg px-3 py-2.5 text-sm font-medium text-bg transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Check size={16} />
                {ingreso.tomaConsumoUte ? "Cobrar y finalizar" : "Finalizar estadía"}
              </button>
            </div>

            <button
              onClick={() => setModo("cancelar")}
              className="text-xs text-subtle underline-offset-2 transition hover:text-fg hover:underline"
            >
              El inquilino no se quedó (vio el depto y se fue)
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted">
              Esto cierra el ingreso sin cobrar UTE y deja registrado el motivo en una nota firmada por vos.
            </p>

            <div>
              <label className={labelClass}>
                Motivo <span className="text-err">· obligatorio</span>
              </label>
              <textarea
                autoFocus
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ej: El depto no estaba en condiciones"
                rows={3}
                className={inputClass}
              />
            </div>

            <div className="mt-2 flex gap-2">
              <button
                onClick={() => setModo("finalizar")}
                className="flex-1 rounded-lg border border-line px-3 py-2.5 text-sm text-fg transition hover:bg-bg"
              >
                Volver
              </button>
              <button
                onClick={handleConfirmarCancelacion}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-err-solid px-3 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
              >
                <Check size={16} />
                Confirmar cancelación
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- */
/* Aviso de cochera, tras confirmar un ingreso                  */
/* ---------------------------------------------------------- */

interface CocheraAvisoModalProps {
  ingreso: Ingreso | null;
  onClose: () => void;
}

export function CocheraAvisoModal({ ingreso, onClose }: CocheraAvisoModalProps) {
  if (!ingreso) return null;

  const cochera: Cochera | undefined = buscarCochera(ingreso.apartamento);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 "
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 text-fg shadow-lift aparecer sm:p-8"
      >
        <div className="mb-5 flex items-start justify-between">
          <div>
            <h2 className="font-display text-[32px] leading-none tracking-tight text-fg">Ingreso registrado</h2>
            <p className="mt-1 text-sm text-muted">
              {ingreso.nombre} · Depto {ingreso.apartamento}
            </p>
          </div>
          <button onClick={onClose} className="rounded-full p-2 transition hover:bg-bg">
            <X className="text-fg" size={20} />
          </button>
        </div>

        {cochera ? (
          <div className="flex items-start gap-3 rounded-2xl border border-ok-line bg-ok-soft p-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ok-soft text-ok">
              <CarFront size={20} />
            </div>
            <div>
              <p className="text-sm text-fg">
                Debe usar la cochera <span className="font-bold">{cochera.numeroCochera}</span>
              </p>
              <p className="mt-1 text-xs text-ok">{UBICACION_LABEL[cochera.ubicacion]}</p>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-3 rounded-2xl border border-warn-line bg-warn-soft p-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warn-soft text-warn">
              <TriangleAlert size={20} />
            </div>
            <p className="text-sm text-fg">{MENSAJE_SIN_COCHERA}</p>
          </div>
        )}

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

/* ---------------------------------------------------------- */
/* Falta la lectura de entrada de UTE (post-guardado)            */
/* ---------------------------------------------------------- */

interface CompletarLecturaUteModalProps {
  ingreso: Ingreso | null;
  onClose: () => void;
  onCompletar: (id: string, lectura: number) => void;
}

export function CompletarLecturaUteModal({ ingreso, onClose, onCompletar }: CompletarLecturaUteModalProps) {
  const [lectura, setLectura] = useState("");

  if (!ingreso) return null;

  const esValida = lectura !== "" && !isNaN(Number(lectura));

  const resetYCerrar = () => {
    setLectura("");
    onClose();
  };

  const handleConfirmar = () => {
    if (!esValida) {
      window.alert("Ingresá un número de lectura válido.");
      return;
    }
    onCompletar(ingreso.id, Number(lectura));
    resetYCerrar();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 "
      onClick={resetYCerrar}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 text-fg shadow-lift aparecer sm:p-8"
      >
        <div className="mb-5 flex items-start justify-between">
          <div>
            <h2 className="font-display text-[32px] leading-none tracking-tight text-fg">Falta la lectura de entrada</h2>
            <p className="mt-1 text-sm text-muted">
              {ingreso.nombre} · Depto {ingreso.apartamento}
            </p>
          </div>
          <button onClick={resetYCerrar} className="rounded-full p-2 transition hover:bg-bg">
            <X className="text-fg" size={20} />
          </button>
        </div>

        <div className="mb-4 flex items-start gap-3 rounded-2xl border border-warn-line bg-warn-soft p-4">
          <TriangleAlert size={20} className="mt-0.5 shrink-0 text-warn" />
          <p className="text-sm text-fg">
            Has marcado que a este ingreso se le debe tomar el consumo de UTE, pero todavía no cargaste el consumo de
            inicio.
          </p>
        </div>

        <label className={labelClass}>
          Lectura de UTE (entrada) <span className="text-err">· obligatorio</span>
        </label>
        <div className="flex items-center gap-2">
          <Zap size={16} className="text-subtle" />
          <input
            autoFocus
            type="text"
            inputMode="numeric"
            value={lectura}
            onChange={(e) => setLectura(soloNumero(e.target.value))}
            placeholder="Ej: 1820"
            className={inputClass}
          />
        </div>

        <div className="mt-5 flex gap-2">
          <button
            onClick={resetYCerrar}
            className="flex-1 rounded-lg border border-line px-3 py-2.5 text-sm text-fg transition hover:bg-bg"
          >
            Cargar más tarde
          </button>
          <button
            onClick={handleConfirmar}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-fg px-3 py-2.5 text-sm font-medium text-bg transition hover:opacity-90"
          >
            <Check size={16} />
            Guardar lectura
          </button>
        </div>
      </div>
    </div>
  );
}