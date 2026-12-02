import { useState, useEffect, useRef } from "react";
import { ArrowLeft, Plus, ChevronLeft, ChevronRight, Search, X, MessagesSquare } from "../lib/iconos";
import CreateNoteModal from "./CreateNoteModal";
import NoteCard from "./NoteCard";
import Loader from "./Loader";
import {
  crearNotaEnDB,
  obtenerNotasPorMesDeDB,
  buscarNotasPorPalabrasClaveDeDB,
  palabrasParaBuscar,
  agregarComentarioEnDB,
  eliminarNotaEnDB, // 👈 nuevo
} from "../lib/firebase";

interface Usuario {
  nombre: string;
  cargo: string;
  gmail: string;
  telefono: string;
  contrasena: string;
  accesoAdministracion?: boolean;
}

interface Comentario {
  contenido: string;
  autor: string;
  fecha: string; // ISO string
}

interface Nota {
  id: string;
  contenido: string;
  autor: string;
  fecha: string; // ISO string
  comentarios: Comentario[];
}

interface NotasProps {
  usuario: Usuario;
  onVolver: () => void;
  onListo?: () => void;
}

const LEIDAS_KEY = "torreantares_notas_leidas";

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

function cargarLeidasPorUsuario(): Record<string, string[]> {
  if (typeof window === "undefined") return {};
  try {
    const guardado = localStorage.getItem(LEIDAS_KEY);
    return guardado ? JSON.parse(guardado) : {};
  } catch {
    return {};
  }
}

// Rango [inicioISO, finISO) de un mes calendario, en el mismo formato ISO
// que se usa para guardar "fecha" en cada nota (new Date().toISOString()),
// así la comparación en la consulta a Firestore es consistente.
function rangoDelMes(anio: number, mes: number) {
  const inicio = new Date(anio, mes, 1);
  const fin = new Date(anio, mes + 1, 1);
  return { inicioISO: inicio.toISOString(), finISO: fin.toISOString() };
}

function claveMes(anio: number, mes: number) {
  return `${anio}-${mes}`;
}

export default function Notas({ usuario, onVolver, onListo }: NotasProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [mesSeleccionado, setMesSeleccionado] = useState(() => {
    const hoy = new Date();
    return { anio: hoy.getFullYear(), mes: hoy.getMonth() };
  });

  const [busqueda, setBusqueda] = useState("");
  const [terminoActivo, setTerminoActivo] = useState("");
  const [buscando, setBuscando] = useState(false);

  // Notas del mes actualmente seleccionado (lo único que se pide a
  // Firestore al navegar por meses) y resultados del buscador (que
  // consultan por palabra clave, sin importar el mes). Solo una de las
  // dos se muestra a la vez, según haya o no una búsqueda activa.
  const [notasDelMes, setNotasDelMes] = useState<Nota[]>([]);
  const [resultadosBusqueda, setResultadosBusqueda] = useState<Nota[]>([]);
  const [cargandoNotas, setCargandoNotas] = useState(true);
  const [errorNotas, setErrorNotas] = useState("");

  // Notas que este usuario todavía no había visto la última vez que entró.
  // Es un snapshot fijo: se calcula una sola vez, apenas terminan de cargar
  // las notas del mes actual por primera vez, y no vuelve a recalcularse en
  // esta visita. Al cargar por mes en vez de traer todo, este cálculo
  // queda acotado a las notas del mes que se esté viendo — en la práctica
  // casi siempre alcanza, porque lo nuevo suele ser del mes en curso.
  const [notasNuevasIds, setNotasNuevasIds] = useState<Set<string>>(new Set());
  const esPrimeraCargaRef = useRef(true);

  // Caché en memoria de meses ya consultados en esta sesión: volver a un
  // mes ya visitado no vuelve a pedirle nada a Firestore.
  const cacheMesesRef = useRef<Map<string, Nota[]>>(new Map());

  // Trae las notas de un mes puntual, usando la caché si ya se consultó
  // antes en esta sesión. `forzar` ignora la caché (se usa después de
  // crear una nota o un comentario, para reflejar el cambio).
  const cargarMes = async (anio: number, mes: number, forzar = false): Promise<Nota[]> => {
    const key = claveMes(anio, mes);

    if (!forzar && cacheMesesRef.current.has(key)) {
      const datosEnCache = cacheMesesRef.current.get(key)!;
      setNotasDelMes(datosEnCache);
      return datosEnCache;
    }

    try {
      setErrorNotas("");
      const { inicioISO, finISO } = rangoDelMes(anio, mes);
      const datos = (await obtenerNotasPorMesDeDB(inicioISO, finISO)) as unknown as Nota[];
      cacheMesesRef.current.set(key, datos);
      setNotasDelMes(datos);
      return datos;
    } catch (err) {
      console.error("Error al cargar notas del mes desde Firestore:", err);
      setErrorNotas("No se pudieron cargar las notas. Revisá tu conexión.");
      return [];
    }
  };

  // Ejecuta la búsqueda por palabra clave contra Firestore (no filtra en
  // el navegador: la consulta ya viene filtrada del servidor).
  const ejecutarBusqueda = async (termino: string) => {
    const palabras = palabrasParaBuscar(termino);

    if (palabras.length === 0) {
      setResultadosBusqueda([]);
      return;
    }

    setBuscando(true);
    try {
      setErrorNotas("");
      const datos = (await buscarNotasPorPalabrasClaveDeDB(palabras)) as unknown as Nota[];
      setResultadosBusqueda(datos);
    } catch (err) {
      console.error("Error al buscar notas en Firestore:", err);
      setErrorNotas("No se pudo completar la búsqueda. Intentá de nuevo.");
    } finally {
      setBuscando(false);
    }
  };

  // Vuelve a pedir lo que esté visible en este momento (mes actual o
  // resultados de búsqueda), invalidando la caché de meses. Se usa después
  // de publicar una nota o agregar un comentario, para que el cambio se
  // vea reflejado sin tener que recargar toda la pantalla.
  const recargarVistaActual = async () => {
    cacheMesesRef.current.clear();
    if (terminoActivo.trim() !== "") {
      await ejecutarBusqueda(terminoActivo);
    } else {
      await cargarMes(mesSeleccionado.anio, mesSeleccionado.mes, true);
    }
  };

  // Carga el mes seleccionado cada vez que cambia (incluye la carga
  // inicial al montar). Solo la primera vez calcula "notas nuevas" y
  // marca como leídas las notas de ese mes.
  useEffect(() => {
    (async () => {
      setCargandoNotas(true);
      const datos = await cargarMes(mesSeleccionado.anio, mesSeleccionado.mes);

      if (esPrimeraCargaRef.current) {
        esPrimeraCargaRef.current = false;

        const leidasPorUsuario = cargarLeidasPorUsuario();
        const leidasDeEsteUsuario = new Set(leidasPorUsuario[usuario.nombre] ?? []);
        const nuevas = new Set(
          datos
            .filter((n) => n.autor !== usuario.nombre && !leidasDeEsteUsuario.has(n.id))
            .map((n) => n.id)
        );
        setNotasNuevasIds(nuevas);

        leidasPorUsuario[usuario.nombre] = datos.map((n) => n.id);
        localStorage.setItem(LEIDAS_KEY, JSON.stringify(leidasPorUsuario));

        onListo?.();
      }

      setCargandoNotas(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mesSeleccionado.anio, mesSeleccionado.mes]);

  const handleBuscar = () => {
    const termino = busqueda.trim();
    setTerminoActivo(termino);

    if (termino === "") {
      setResultadosBusqueda([]);
      return;
    }

    ejecutarBusqueda(termino);
  };

  const handleLimpiarBusqueda = () => {
    setBusqueda("");
    setTerminoActivo("");
    setResultadosBusqueda([]);
    setBuscando(false);
    setErrorNotas("");
  };

  const handleBusquedaKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleBuscar();
  };

  const handleNoteCreated = async (contenido: string) => {
    try {
      await crearNotaEnDB({ contenido, autor: usuario.nombre });
      await recargarVistaActual();
    } catch (err) {
      console.error("Error al crear nota en Firestore:", err);
      setErrorNotas("No se pudo crear la nota. Intentá de nuevo.");
      throw err;
    }
  };

  const handleAddComment = async (notaId: string, contenido: string) => {
    try {
      await agregarComentarioEnDB(notaId, { contenido, autor: usuario.nombre });
      await recargarVistaActual();
    } catch (err) {
      console.error("Error al agregar comentario en Firestore:", err);
      setErrorNotas("No se pudo agregar el comentario. Intentá de nuevo.");
    }
  };

  const esAdmin = usuario.accesoAdministracion === true;

  const handleEliminarNota = async (notaId: string) => {
    if (!esAdmin) return; // por las dudas, defensa extra en el cliente
    try {
      await eliminarNotaEnDB(notaId);
      await recargarVistaActual();
    } catch (err) {
      console.error("Error al eliminar nota en Firestore:", err);
      setErrorNotas("No se pudo eliminar la nota. Intentá de nuevo.");
    }
  };

  const cambiarMes = (delta: number) => {
    setMesSeleccionado((prev) => {
      const nuevaFecha = new Date(prev.anio, prev.mes + delta, 1);
      return { anio: nuevaFecha.getFullYear(), mes: nuevaFecha.getMonth() };
    });
  };

  // "Intérprete" de fechas: si la nota es de hoy, ayer o antes de ayer,
  // muestra un texto relativo + la hora ("Hoy 14:30", "Ayer 14:30",
  // "Antes de ayer 14:30"). Para cualquier fecha más vieja, muestra la
  // fecha completa como antes. La comparación de días ignora la hora,
  // así que se compara solo año/mes/día en la zona horaria local.
  const formatearFecha = (iso: string) => {
    const fecha = new Date(iso);
    const hoy = new Date();

    const soloFecha = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDias = Math.round((soloFecha(hoy) - soloFecha(fecha)) / 86_400_000);

    const hora = fecha.toLocaleString("es-UY", { hour: "2-digit", minute: "2-digit" });

    if (diffDias === 0) return `Hoy ${hora}`;
    if (diffDias === 1) return `Ayer ${hora}`;
    if (diffDias === 2) return `Antes de ayer ${hora}`;

    return fecha.toLocaleString("es-UY", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const hayBusqueda = terminoActivo.trim() !== "";

  // Con búsqueda activa se muestran los resultados de Firestore (ya vienen
  // ordenados por fecha desc); sin búsqueda, las notas del mes seleccionado
  // (también ya ordenadas por la consulta) — no hace falta volver a
  // filtrar ni ordenar del lado del cliente en ninguno de los dos casos.
  const notasVisibles = hayBusqueda ? resultadosBusqueda : notasDelMes;

  // Agrupa las notas por día (separadores tipo "Hoy", "Ayer"… como en
  // un chat), manteniendo el orden que ya traen.
  const gruposPorDia: { clave: string; etiqueta: string; notas: Nota[] }[] = [];
  notasVisibles.forEach((nota) => {
    const d = new Date(nota.fecha);
    const clave = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const ultimo = gruposPorDia[gruposPorDia.length - 1];
    if (ultimo && ultimo.clave === clave) ultimo.notas.push(nota);
    else gruposPorDia.push({ clave, etiqueta: etiquetaDia(d), notas: [nota] });
  });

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
            <h1 className="font-display text-5xl leading-none tracking-tight">Notas</h1>
            <p className="mt-2 text-sm text-muted">El muro de recepción, compartido entre todos.</p>
          </div>

          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 rounded-full bg-fg py-2.5 pl-4 pr-5 text-sm font-medium text-bg shadow-soft transition-[opacity,transform] hover:-translate-y-px hover:opacity-90"
          >
            <Plus size={16} strokeWidth={2} />
            Nueva nota
          </button>
        </header>

        {/* Barra de herramientas: buscador + selector de mes */}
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
              onKeyDown={handleBusquedaKeyDown}
              placeholder="Buscar por depto, recepción, mantenimiento…"
              className="min-w-0 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-subtle"
            />
            {busqueda && (
              <button
                onClick={handleLimpiarBusqueda}
                aria-label="Limpiar búsqueda"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-subtle transition hover:bg-bg hover:text-fg"
              >
                <X size={14} strokeWidth={1.75} />
              </button>
            )}
            <button
              onClick={handleBuscar}
              disabled={!busqueda.trim()}
              className="h-8 shrink-0 rounded-full bg-fg px-4 text-[13px] font-medium text-bg transition-opacity enabled:hover:opacity-90 disabled:opacity-25"
            >
              Buscar
            </button>
          </div>

          {!hayBusqueda && (
            <div className="flex h-11 shrink-0 items-center rounded-full border border-line bg-surface p-1 shadow-soft">
              <button
                onClick={() => cambiarMes(-1)}
                aria-label="Mes anterior"
                className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition hover:bg-bg hover:text-fg"
              >
                <ChevronLeft size={16} strokeWidth={1.75} />
              </button>
              <span className="w-36 text-center text-sm font-medium tabular-nums">
                {MESES[mesSeleccionado.mes]} {mesSeleccionado.anio}
              </span>
              <button
                onClick={() => cambiarMes(1)}
                aria-label="Mes siguiente"
                className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition hover:bg-bg hover:text-fg"
              >
                <ChevronRight size={16} strokeWidth={1.75} />
              </button>
            </div>
          )}
        </div>

        {hayBusqueda && (
          <div className="aparecer mt-2 flex items-center gap-2 text-sm text-muted">
            <span>
              {buscando ? "Buscando" : `${notasVisibles.length} resultado${notasVisibles.length === 1 ? "" : "s"}`} para
              <span className="ml-1 font-medium text-fg">“{terminoActivo}”</span>
            </span>
            <button
              onClick={handleLimpiarBusqueda}
              className="rounded-full border border-line px-2.5 py-0.5 text-xs transition hover:bg-surface hover:text-fg"
            >
              Ver todas
            </button>
          </div>
        )}

        {/* Muro */}
        <div className="mt-4">
          {cargandoNotas ? (
            // Esqueleto mientras carga: burbujas grises alternadas
            <div className="flex flex-col gap-4 pt-4">
              {[60, 45, 70, 38].map((ancho, i) => (
                <div key={i} className={`flex items-start gap-3 ${i % 2 ? "flex-row-reverse" : ""}`}>
                  <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-line" />
                  <div className="h-16 animate-pulse rounded-[18px] bg-line" style={{ width: `${ancho}%` }} />
                </div>
              ))}
            </div>
          ) : errorNotas ? (
            <p className="py-16 text-center text-sm text-danger">{errorNotas}</p>
          ) : notasVisibles.length === 0 ? (
            <div className="aparecer flex flex-col items-center py-20 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-line bg-surface text-subtle shadow-soft">
                <MessagesSquare size={22} strokeWidth={1.5} />
              </div>
              <p className="mt-4 text-sm text-muted">
                {hayBusqueda
                  ? `No se encontraron notas para “${terminoActivo}”.`
                  : `No hay notas en ${MESES[mesSeleccionado.mes].toLowerCase()} de ${mesSeleccionado.anio}.`}
              </p>
            </div>
          ) : (
            gruposPorDia.map((grupo) => (
              <section key={grupo.clave} className="mb-4">
                {/* Separador de día, como en WhatsApp */}
                <div className="my-5 flex justify-center">
                  <span className="rounded-full border border-line bg-surface px-3 py-1 text-[11.5px] font-medium text-muted shadow-soft">
                    {grupo.etiqueta}
                  </span>
                </div>

                {grupo.notas.map((nota, i) => {
                  const anterior = grupo.notas[i - 1];
                  return (
                    <NoteCard
                      key={nota.id}
                      nota={nota}
                      esMia={nota.autor === usuario.nombre}
                      esPrimeraDelGrupo={!anterior || anterior.autor !== nota.autor}
                      orden={orden++}
                      esNueva={notasNuevasIds.has(nota.id)}
                      formatearFecha={formatearFecha}
                      onAddComment={(contenido) => handleAddComment(nota.id, contenido)}
                      puedeBorrar={esAdmin}
                      onDelete={() => handleEliminarNota(nota.id)}
                    />
                  );
                })}
              </section>
            ))
          )}
        </div>
      </div>

      <CreateNoteModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onNoteCreated={handleNoteCreated}
      />

      <Loader visible={buscando} mensaje="Buscando notas…" />
    </main>
  );
}

// "Hoy", "Ayer" o "Viernes 27 de noviembre" (con año si no es el actual).
function etiquetaDia(fecha: Date) {
  const hoy = new Date();
  const soloFecha = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((soloFecha(hoy) - soloFecha(fecha)) / 86_400_000);
  if (diff === 0) return "Hoy";
  if (diff === 1) return "Ayer";
  const texto = fecha.toLocaleDateString("es-UY", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(fecha.getFullYear() !== hoy.getFullYear() ? { year: "numeric" } : {}),
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
