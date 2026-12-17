import { useState, useEffect, useRef, useMemo } from "react";
import {
  ArrowLeft,
  Plus,
  Search,
  Phone,
  Mail,
  MapPin,
  UserRound,
  Building2,
  Wrench,
  MoreHorizontal,
  Pencil,
  Trash2,
  X,
  Check,
} from "../lib/iconos";
import CreateContactoModal from "./CreateContactoModal";
import { colorParaNombre } from "../lib/modulos";
import AvatarUsuario from "./AvatarUsuario";
import ContactoDetalleModal, { type ContactoDetalle } from "./ContactoDetalleModal";
import {
  crearContactoEnDB,
  obtenerContactosDeDB,
  actualizarContactoEnDB,
  eliminarContactoEnDB,
  crearServicioEnDB,
  obtenerServiciosDeDB,
  actualizarServicioEnDB,
  eliminarServicioEnDB,
} from "../lib/firebase";

interface Usuario {
  nombre: string;
  cargo: string;
  gmail: string;
  telefono: string;
  contrasena: string;
  accesoAdministracion?: boolean;
}

export interface Contacto {
  id: string;
  nombre: string;
  apellido: string;
  apartamento?: string;
  email: string;
  telefono: string;
  autor: string;
  fechaCreacion: string; // ISO
}

export type NuevoContactoData = Omit<Contacto, "id" | "autor" | "fechaCreacion">;

interface ContactosProps {
  usuario: Usuario;
  /** Usuarios (personal) cargados en Home; se muestran anclados arriba de todo. */
  usuarios: Usuario[];
  onVolver: () => void;
  onListo?: () => void;
}

/**
 * Números de servicios / reclamos / terceros (cardiomóvil, ascensores, taxis,
 * piscina, etc.). Se muestran anclados debajo de "Personal de Torre Antares"
 * y arriba de la agenda normal de contactos. Viven en Firestore (colección
 * "servicios"), editables desde la app igual que los contactos.
 *
 * La lista de acá abajo es solo la "semilla" inicial: si la colección
 * "servicios" está vacía la primera vez que se abre la pantalla (proyecto
 * recién migrado), se cargan estos valores a Firestore una única vez. Una
 * vez que existen documentos ahí, esta lista ya no se vuelve a usar.
 */
interface ServicioTercero {
  id: string;
  nombre: string;
  subtitulo?: string;
  telefono: string;
}

const SERVICIOS_TERCEROS_SEMILLA: Omit<ServicioTercero, "id">[] = [
  { nombre: "Administración", telefono: "Int. 1030-1040" },
  { nombre: "D'Atlántico", subtitulo: "Ascensores e informática", telefono: "094402193 / 42232598" },
  { nombre: "Cardiomóvil", telefono: "42228700 / 42229000" },
  { nombre: "Taxis Cantegril", telefono: "42486680" },
  { nombre: "Supermercado Tortu", telefono: "095025602 / 42485019" },
  { nombre: "Barométrica", telefono: "099575689" },
  // UTE: acá va el número de cuenta de reclamos, no un teléfono. El "0061" no
  // se pudo identificar con certeza en la planilla física, se deja tal cual
  // hasta confirmarlo.
  { nombre: "UTE", subtitulo: "N.º de cuenta (a confirmar)", telefono: "34538100 · 0061" },
  { nombre: "Scotiabank", subtitulo: "Sucursal 19", telefono: "0695801100" },
  { nombre: "Noguerina", subtitulo: "Cocinas", telefono: "42224561" },
  { nombre: "Megal", telefono: "098300700" },
  { nombre: "Acodike", telefono: "42221201" },
  { nombre: "Riogas", telefono: "42221235" },
  { nombre: "Punta Cable", telefono: "42494242" },
];

function normalizar(texto: string) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, ""); // saca acentos para que la búsqueda no dependa de tildes
}

const inputClass =
  "w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none transition placeholder:text-subtle focus:border-line-strong";
const labelClass = "mb-1 block text-xs font-medium text-muted";

// Tarjeta de contacto con menú de 3 puntitos (Editar / Eliminar), mismo
// patrón que ya usa UserCard.tsx en el login.
// Fila de contacto reutilizada por las tres secciones (agenda, personal y
// servicios): avatar redondo con inicial, nombre, datos y menú ⋯ opcional.
function FilaContacto({
  nombre,
  colorAvatar,
  esPersonal = false,
  datos,
  orden,
  onClick,
  onEditar,
  onEliminar,
  textoEditar = "Editar",
  textoEliminar = "Eliminar",
}: {
  nombre: string;
  colorAvatar: string;
  /** Usuario de la app: muestra el avatar que eligió. */
  esPersonal?: boolean;
  datos: { icon?: typeof Phone; texto: string }[];
  orden: number;
  onClick: () => void;
  onEditar?: () => void;
  onEliminar?: () => void;
  textoEditar?: string;
  textoEliminar?: string;
}) {
  const inicial = nombre.trim().charAt(0).toUpperCase() || "?";
  const editable = Boolean(onEditar || onEliminar);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!editable) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuAbierto(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [editable]);

  return (
    <div
      ref={menuRef}
      className="aparecer group/fila relative"
      style={{ "--delay": `${Math.min(orden * 20, 400)}ms` } as React.CSSProperties}
    >
      <button
        onClick={onClick}
        className={`flex w-full items-center gap-4 rounded-2xl border border-line bg-surface p-3.5 text-left shadow-soft transition-[transform,border-color] duration-150 hover:-translate-y-px hover:border-line-strong ${
          editable ? "pr-14" : ""
        }`}
      >
        {esPersonal ? (
          <AvatarUsuario nombre={nombre} tamano={44} />
        ) : (
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-display text-[20px] leading-none text-white"
            style={{ backgroundColor: colorAvatar }}
          >
            {inicial}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-medium tracking-tight">{nombre}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[13px] text-muted">
            {datos
              .filter((d) => d.texto)
              .map(({ icon: Icon, texto }, i) => (
                <span key={i} className="flex min-w-0 items-center gap-1.5 truncate">
                  {Icon && <Icon size={13} strokeWidth={1.75} className="shrink-0 text-subtle" />}
                  {texto}
                </span>
              ))}
          </div>
        </div>
      </button>

      {editable && (
        <>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setMenuAbierto((prev) => !prev);
            }}
            aria-label="Opciones"
            className={`absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full border border-line-strong bg-bg text-fg shadow-soft transition hover:bg-fg hover:text-bg ${
              menuAbierto ? "opacity-100" : "opacity-0 group-hover/fila:opacity-100 focus:opacity-100"
            }`}
          >
            <MoreHorizontal size={20} strokeWidth={2.5} />
          </button>

          {menuAbierto && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="aparecer absolute right-2.5 top-12 z-20 w-48 overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-lift"
            >
              {onEditar && (
                <button
                  onClick={() => {
                    setMenuAbierto(false);
                    onEditar();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-bg"
                >
                  <Pencil size={14} strokeWidth={1.75} className="text-muted" />
                  {textoEditar}
                </button>
              )}
              {onEliminar && (
                <button
                  onClick={() => {
                    setMenuAbierto(false);
                    onEliminar();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-err transition hover:bg-bg"
                >
                  <Trash2 size={14} strokeWidth={1.75} />
                  {textoEliminar}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ContactoCard({
  contacto,
  orden,
  onClick,
  onEditar,
  onEliminar,
}: {
  contacto: Contacto;
  orden: number;
  onClick: () => void;
  onEditar: () => void;
  onEliminar?: () => void;
}) {
  return (
    <FilaContacto
      nombre={`${contacto.nombre} ${contacto.apellido}`}
      colorAvatar={colorParaNombre(contacto.nombre)}
      datos={[
        { icon: MapPin, texto: contacto.apartamento ? `Depto ${contacto.apartamento}` : "" },
        { icon: Phone, texto: contacto.telefono },
        { icon: Mail, texto: contacto.email },
      ]}
      orden={orden}
      onClick={onClick}
      onEditar={onEditar}
      onEliminar={onEliminar}
      textoEditar="Editar contacto"
      textoEliminar="Eliminar contacto"
    />
  );
}

// Secciones ancladas (Personal / Servicios). Solo "Servicios" pasa
// onEditar/onEliminar: "Personal" sale directo de los usuarios de Home.
interface ItemFijo {
  nombre: string;
  subtitulo?: string;
  telefono: string;
  email?: string;
  esPersonal?: boolean;
}

function ItemFijoCard({
  item,
  color,
  orden,
  onClick,
  onEditar,
  onEliminar,
}: {
  item: ItemFijo;
  color: "emerald" | "amber";
  orden: number;
  onClick: () => void;
  onEditar?: () => void;
  onEliminar?: () => void;
}) {
  return (
    <FilaContacto
      nombre={item.nombre}
      colorAvatar={color === "emerald" ? colorParaNombre(item.nombre) : "#c08a0c"}
      esPersonal={item.esPersonal}
      datos={[
        { texto: item.subtitulo ?? "" },
        { icon: Phone, texto: item.telefono },
        { icon: Mail, texto: item.email ?? "" },
      ]}
      orden={orden}
      onClick={onClick}
      onEditar={onEditar}
      onEliminar={onEliminar}
    />
  );
}

// Encabezado de cada sección de la agenda
function TituloSeccion({
  icon: Icon,
  texto,
  cantidad,
  accion,
}: {
  icon?: typeof Phone;
  texto: string;
  cantidad?: number;
  accion?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.12em] text-subtle">
        {Icon && <Icon size={13} strokeWidth={1.75} />}
        {texto}
        {cantidad !== undefined && <span className="tabular-nums normal-case tracking-normal">· {cantidad}</span>}
      </div>
      {accion}
    </div>
  );
}

// Modal de crear/editar un servicio de terceros (mismo patrón que VehiculoModal en Cocheras.tsx)
function ServicioModal({
  servicioInicial,
  onClose,
  onGuardar,
}: {
  servicioInicial?: ServicioTercero | null;
  onClose: () => void;
  onGuardar: (datos: { nombre: string; subtitulo?: string; telefono: string }) => void;
}) {
  const esEdicion = !!servicioInicial;
  const [nombre, setNombre] = useState(servicioInicial?.nombre ?? "");
  const [subtitulo, setSubtitulo] = useState(servicioInicial?.subtitulo ?? "");
  const [telefono, setTelefono] = useState(servicioInicial?.telefono ?? "");

  const handleConfirmar = () => {
    if (!nombre.trim() || !telefono.trim()) {
      window.alert("Completá al menos el nombre y el teléfono / dato de contacto.");
      return;
    }
    onGuardar({
      nombre: nombre.trim(),
      subtitulo: subtitulo.trim() || undefined,
      telefono: telefono.trim(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 "
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-lift sm:p-8"
      >
        <div className="mb-6 flex items-start justify-between">
          <h2 className="font-display text-[32px] leading-none tracking-tight text-fg">{esEdicion ? "Editar servicio" : "Nuevo servicio"}</h2>
          <button onClick={onClose} className="rounded-full p-2 transition hover:bg-bg">
            <X className="text-fg" size={20} />
          </button>
        </div>

        <div className="flex flex-col gap-3">
          <div>
            <label className={labelClass}>Nombre</label>
            <input
              autoFocus
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej: Cardiomóvil"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>
              Detalle <span className="text-subtle">· opcional</span>
            </label>
            <input
              type="text"
              value={subtitulo}
              onChange={(e) => setSubtitulo(e.target.value)}
              placeholder="Ej: Emergencias médicas"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Teléfono / dato de contacto</label>
            <input
              type="text"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="Ej: 42228700"
              className={inputClass}
            />
          </div>

          <div className="mt-2 flex gap-2">
            <button
              onClick={onClose}
              className="flex-1 rounded-lg border border-line px-3 py-2.5 text-sm text-fg transition hover:bg-bg"
            >
              Cancelar
            </button>
            <button
              onClick={handleConfirmar}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-fg px-3 py-2.5 text-sm font-semibold text-bg transition hover:opacity-90"
            >
              <Check size={16} />
              {esEdicion ? "Guardar cambios" : "Agregar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Contactos({ usuario, usuarios, onVolver, onListo }: ContactosProps) {
  // Todos pueden editar; eliminar es solo para administradores.
  const esAdmin = usuario.accesoAdministracion === true;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [contactoEditando, setContactoEditando] = useState<Contacto | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [seleccionado, setSeleccionado] = useState<ContactoDetalle | null>(null);
  const [modalServicioAbierto, setModalServicioAbierto] = useState(false);
  const [servicioEditando, setServicioEditando] = useState<ServicioTercero | null>(null);

  // Contactos y servicios ahora viven en Firestore, no en localStorage.
  const [contactos, setContactos] = useState<Contacto[]>([]);
  const [servicios, setServicios] = useState<ServicioTercero[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  const cargarContactos = async () => {
    const datos = await obtenerContactosDeDB();
    setContactos(datos as unknown as Contacto[]);
  };

  const cargarServicios = async () => {
    let datos = await obtenerServiciosDeDB();

    // Primera vez que se usa esta colección (proyecto recién migrado): la
    // sembramos una única vez con la lista de siempre.
    if (datos.length === 0) {
      for (const s of SERVICIOS_TERCEROS_SEMILLA) {
        await crearServicioEnDB(s);
      }
      datos = await obtenerServiciosDeDB();
    }

    setServicios(datos as unknown as ServicioTercero[]);
  };

  useEffect(() => {
    (async () => {
      try {
        setError("");
        await Promise.all([cargarContactos(), cargarServicios()]);
      } catch (err) {
        console.error("Error al cargar contactos/servicios desde Firestore:", err);
        setError("No se pudieron cargar los contactos. Revisá tu conexión.");
      } finally {
        setCargando(false);
        onListo?.();
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleContactoCreado = async (datos: NuevoContactoData) => {
    try {
      await crearContactoEnDB({
        ...datos,
        autor: usuario.nombre,
        fechaCreacion: new Date().toISOString(),
      });
      await cargarContactos();
      setIsModalOpen(false);
    } catch (err) {
      console.error("Error al crear contacto en Firestore:", err);
      setError("No se pudo crear el contacto. Intentá de nuevo.");
    }
  };

  const handleContactoEditado = async (datos: NuevoContactoData) => {
    if (!contactoEditando) return;
    try {
      await actualizarContactoEnDB(contactoEditando.id, datos);
      await cargarContactos();
      setContactoEditando(null);
    } catch (err) {
      console.error("Error al editar contacto en Firestore:", err);
      setError("No se pudo guardar la edición. Intentá de nuevo.");
    }
  };

  const handleEliminarContacto = async (contacto: Contacto) => {
    if (!esAdmin) return;
    const confirmado = window.confirm(
      `¿Seguro que querés eliminar a ${contacto.nombre} ${contacto.apellido} de los contactos?`
    );
    if (!confirmado) return;
    try {
      await eliminarContactoEnDB(contacto.id);
      await cargarContactos();
    } catch (err) {
      console.error("Error al eliminar contacto en Firestore:", err);
      setError("No se pudo eliminar el contacto. Intentá de nuevo.");
    }
  };

  const handleCrearServicio = async (datos: { nombre: string; subtitulo?: string; telefono: string }) => {
    try {
      await crearServicioEnDB(datos);
      await cargarServicios();
      setModalServicioAbierto(false);
    } catch (err) {
      console.error("Error al crear servicio en Firestore:", err);
      setError("No se pudo agregar el servicio. Intentá de nuevo.");
    }
  };

  const handleEditarServicio = async (datos: { nombre: string; subtitulo?: string; telefono: string }) => {
    if (!servicioEditando) return;
    try {
      await actualizarServicioEnDB(servicioEditando.id, datos);
      await cargarServicios();
      setServicioEditando(null);
    } catch (err) {
      console.error("Error al editar servicio en Firestore:", err);
      setError("No se pudo guardar la edición. Intentá de nuevo.");
    }
  };

  const handleEliminarServicio = async (servicio: ServicioTercero) => {
    if (!esAdmin) return;
    const confirmado = window.confirm(`¿Seguro que querés eliminar "${servicio.nombre}" de los servicios?`);
    if (!confirmado) return;
    try {
      await eliminarServicioEnDB(servicio.id);
      await cargarServicios();
    } catch (err) {
      console.error("Error al eliminar servicio en Firestore:", err);
      setError("No se pudo eliminar el servicio. Intentá de nuevo.");
    }
  };

  const query = normalizar(busqueda.trim());

  // "Personal de Torre Antares": se arma solo con los usuarios de Home,
  // no hace falta cargarlos a mano acá.
  const personalFiltrado = useMemo(() => {
    const items: ItemFijo[] = usuarios
      .map((u) => ({ nombre: u.nombre, subtitulo: u.cargo, telefono: u.telefono, email: u.gmail, esPersonal: true }))
      .sort((a, b) => normalizar(a.nombre).localeCompare(normalizar(b.nombre)));

    if (!query) return items;
    return items.filter((i) => normalizar(i.nombre).includes(query));
  }, [usuarios, query]);

  const serviciosFiltrados = useMemo(() => {
    if (!query) return servicios;
    return servicios.filter((s) => normalizar(s.nombre).includes(query));
  }, [servicios, query]);

  const contactosFiltrados = useMemo(() => {
    if (!query) return contactos;
    return contactos.filter((c) => {
      const nombreCompleto = normalizar(`${c.nombre} ${c.apellido}`);
      const apartamento = normalizar(c.apartamento ?? "");
      return nombreCompleto.includes(query) || apartamento.includes(query);
    });
  }, [contactos, query]);

  // Orden alfabético por nombre, agrupado por inicial (estilo agenda de teléfono)
  const grupos = useMemo(() => {
    const ordenados = [...contactosFiltrados].sort((a, b) =>
      normalizar(a.nombre).localeCompare(normalizar(b.nombre)) ||
      normalizar(a.apellido).localeCompare(normalizar(b.apellido))
    );

    const mapa: { letra: string; items: Contacto[] }[] = [];
    ordenados.forEach((contacto) => {
      const letra = contacto.nombre.trim().charAt(0).toUpperCase() || "#";
      const grupoExistente = mapa.find((g) => g.letra === letra);
      if (grupoExistente) {
        grupoExistente.items.push(contacto);
      } else {
        mapa.push({ letra, items: [contacto] });
      }
    });

    return mapa;
  }, [contactosFiltrados]);

  let orden = 0;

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
            <h1 className="font-display text-5xl leading-none tracking-tight">Contactos</h1>
            <p className="mt-2 text-sm text-muted">Personal, servicios de reclamos y agenda de residentes.</p>
          </div>

          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 rounded-full bg-fg py-2.5 pl-4 pr-5 text-sm font-medium text-bg shadow-soft transition-[opacity,transform] hover:-translate-y-px hover:opacity-90"
          >
            <Plus size={16} strokeWidth={2} />
            Nuevo contacto
          </button>
        </header>

        {error && <p className="mt-6 text-sm text-danger">{error}</p>}

        {/* Buscador */}
        <div
          className="aparecer sticky top-0 z-20 -mx-2 mt-8 bg-bg px-2 py-3"
          style={{ "--delay": "60ms" } as React.CSSProperties}
        >
          <div className="flex h-11 items-center gap-2 rounded-full border border-line bg-surface pl-4 pr-1.5 shadow-soft transition focus-within:border-line-strong">
            <Search size={16} strokeWidth={1.75} className="shrink-0 text-subtle" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por nombre o apartamento…"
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
        </div>

        {cargando ? (
          <div className="mt-3 flex flex-col gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-[74px] animate-pulse rounded-2xl bg-line" />
            ))}
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-10">
            {personalFiltrado.length === 0 && serviciosFiltrados.length === 0 && grupos.length === 0 && (
              <div className="aparecer flex flex-col items-center py-20 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full border border-line bg-surface text-subtle shadow-soft">
                  <UserRound size={22} strokeWidth={1.5} />
                </div>
                <p className="mt-4 text-sm text-muted">
                  {contactos.length === 0 && usuarios.length === 0
                    ? "Todavía no hay contactos cargados."
                    : "No se encontraron contactos con esa búsqueda."}
                </p>
              </div>
            )}

            {personalFiltrado.length > 0 && (
              <section>
                <TituloSeccion icon={Building2} texto="Personal de Torre Antares" cantidad={personalFiltrado.length} />
                <div className="flex flex-col gap-2">
                  {personalFiltrado.map((item) => (
                    <ItemFijoCard
                      key={`personal-${item.nombre}-${item.telefono}`}
                      item={item}
                      color="emerald"
                      orden={orden++}
                      onClick={() => setSeleccionado(item)}
                    />
                  ))}
                </div>
              </section>
            )}

            {(serviciosFiltrados.length > 0 || !query) && (
              <section>
                <TituloSeccion
                  icon={Wrench}
                  texto="Servicios de reclamos o terceros"
                  cantidad={serviciosFiltrados.length}
                  accion={
                    <button
                      onClick={() => setModalServicioAbierto(true)}
                      className="flex items-center gap-1 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium shadow-soft transition hover:border-line-strong"
                    >
                      <Plus size={13} strokeWidth={2} />
                      Agregar
                    </button>
                  }
                />
                <div className="flex flex-col gap-2">
                  {serviciosFiltrados.map((item) => (
                    <ItemFijoCard
                      key={item.id}
                      item={item}
                      color="amber"
                      orden={orden++}
                      onClick={() => setSeleccionado(item)}
                      onEditar={() => setServicioEditando(item)}
                      onEliminar={esAdmin ? () => handleEliminarServicio(item) : undefined}
                    />
                  ))}
                </div>
              </section>
            )}

            {grupos.length > 0 && (
              <section>
                <TituloSeccion icon={UserRound} texto="Agenda" cantidad={contactosFiltrados.length} />
                <div className="flex flex-col gap-6">
                  {grupos.map((grupo) => (
                    <div key={grupo.letra} className="flex gap-4">
                      {/* Letra del grupo, como en la agenda del celular */}
                      <span className="sticky top-[72px] h-fit w-6 shrink-0 pt-3 text-center font-display text-2xl leading-none text-subtle">
                        {grupo.letra}
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col gap-2">
                        {grupo.items.map((contacto) => (
                          <ContactoCard
                            key={contacto.id}
                            contacto={contacto}
                            orden={orden++}
                            onClick={() =>
                              setSeleccionado({
                                nombre: `${contacto.nombre} ${contacto.apellido}`,
                                subtitulo: contacto.apartamento ? `Depto ${contacto.apartamento}` : undefined,
                                telefono: contacto.telefono,
                                email: contacto.email,
                              })
                            }
                            onEditar={() => setContactoEditando(contacto)}
                            onEliminar={esAdmin ? () => handleEliminarContacto(contacto) : undefined}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      <CreateContactoModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        usuario={usuario}
        onCrear={handleContactoCreado}
      />

      <CreateContactoModal
        isOpen={!!contactoEditando}
        onClose={() => setContactoEditando(null)}
        usuario={usuario}
        onCrear={handleContactoEditado}
        contactoInicial={contactoEditando}
      />

      {modalServicioAbierto && (
        <ServicioModal onClose={() => setModalServicioAbierto(false)} onGuardar={handleCrearServicio} />
      )}

      {servicioEditando && (
        <ServicioModal
          servicioInicial={servicioEditando}
          onClose={() => setServicioEditando(null)}
          onGuardar={handleEditarServicio}
        />
      )}

      <ContactoDetalleModal contacto={seleccionado} onClose={() => setSeleccionado(null)} />
    </main>
  );
}
