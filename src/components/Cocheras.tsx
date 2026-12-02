import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  Search,
  CarFront,
  TriangleAlert,
  Plus,
  X,
  Check,
  Phone,
  Mail,
  Pencil,
  Bike,
  Trash2,
} from "../lib/iconos";
import {
  crearVehiculoEnDB,
  obtenerVehiculosDeDB,
  actualizarVehiculoEnDB,
  eliminarVehiculoEnDB,
} from "../lib/firebase";

interface Usuario {
  nombre: string;
  cargo: string;
  gmail: string;
  telefono: string;
  contrasena: string;
}

interface CocherasProps {
  usuario: Usuario;
  onVolver: () => void;
  onListo?: () => void;
}

export type UbicacionCochera = "afuera" | "adentro";

export interface Cochera {
  apartamento: string;
  numeroCochera: string;
  ubicacion: UbicacionCochera;
}

export const UBICACION_LABEL: Record<UbicacionCochera, string> = {
  afuera: "Afuera del edificio",
  adentro: "Dentro del edificio",
};

export const MENSAJE_SIN_COCHERA =
  "Este apartamento no tiene cochera asignada. Debe estacionar frente al edificio o en el estacionamiento de la barrera frente al Cantegril (por orden de llegada).";

/**
 * Datos fijos, cargados a mano desde la planilla física.
 * Para agregar, corregir o eliminar una cochera: editar este array directamente.
 *
 * PENDIENTES DE REVISAR (no se cargaron por no poder leerse con certeza en la planilla):
 * — Bicicletero (items "Bicis" de Garage Adentro): no son cocheras de auto, se dejaron afuera.
 * — Varias cocheras de "Garage Adentro" tienen la anotación "Godin" con números entre
 *   paréntesis (ej. items 27, 29, 30, 31, 32, 33, 44): parecen alquiladas de forma
 *   independiente y no ligadas a un depto puntual. No se cargaron. Confirmar con el
 *   encargado qué depto (si corresponde) va en cada una.
 * — Items 13, 15, 18, 20 de Garage Adentro tienen texto tachado/superpuesto
 *   ("UP Postal", "Local 112"): no se pudieron leer con confianza. Revisar planilla física.
 * — Item 16 y 19 de Garage Adentro ambos parecen decir "916": posible duplicado o error
 *   de transcripción en la planilla original. Confirmar cuál es el correcto.
 * — Item 22 y 23 de Garage Adentro ambos dicen "417": ídem, revisar planilla física.
 * — Item 44 de Cocheras Afuera: dice "405" con una nota al lado tipo "Alquilada 5/4"
 *   que no se entendió bien. Se cargó el depto 405, pero confirmar esa nota.
 * — Item 45 de Cocheras Afuera: número de cochera ilegible en la foto, no se cargó.
 * — Item 33 de Garage Adentro ("Godin (1008)") coincide con el número 1008 que ya está
 *   usado por la cochera 41 de "Cocheras Afuera" (depto 1008). Puede ser una casualidad
 *   de numeración entre las dos listas, pero conviene confirmarlo.
 */
export const COCHERAS: Cochera[] = [
  // Cocheras Afuera
  { apartamento: "410", numeroCochera: "1", ubicacion: "afuera" },
  { apartamento: "1102", numeroCochera: "2", ubicacion: "afuera" },
  { apartamento: "206", numeroCochera: "3", ubicacion: "afuera" },
  { apartamento: "606", numeroCochera: "4", ubicacion: "afuera" },
  { apartamento: "205", numeroCochera: "5", ubicacion: "afuera" },
  { apartamento: "810", numeroCochera: "6", ubicacion: "afuera" },
  { apartamento: "809", numeroCochera: "7", ubicacion: "afuera" },
  { apartamento: "909", numeroCochera: "8", ubicacion: "afuera" },
  { apartamento: "910", numeroCochera: "9", ubicacion: "afuera" },
  { apartamento: "1107", numeroCochera: "10", ubicacion: "afuera" },
  { apartamento: "702", numeroCochera: "11", ubicacion: "afuera" },
  { apartamento: "1002", numeroCochera: "12", ubicacion: "afuera" },
  { apartamento: "906", numeroCochera: "13", ubicacion: "afuera" },
  { apartamento: "808", numeroCochera: "14", ubicacion: "afuera" },
  { apartamento: "506", numeroCochera: "15", ubicacion: "afuera" },
  { apartamento: "1007", numeroCochera: "16", ubicacion: "afuera" },
  { apartamento: "1003", numeroCochera: "17", ubicacion: "afuera" },
  { apartamento: "805", numeroCochera: "18", ubicacion: "afuera" },
  { apartamento: "411", numeroCochera: "19", ubicacion: "afuera" },
  { apartamento: "1104", numeroCochera: "20", ubicacion: "afuera" },
  { apartamento: "1103", numeroCochera: "21", ubicacion: "afuera" },
  { apartamento: "703", numeroCochera: "22", ubicacion: "afuera" },
  { apartamento: "204", numeroCochera: "23", ubicacion: "afuera" },
  { apartamento: "603", numeroCochera: "24", ubicacion: "afuera" },
  { apartamento: "1006", numeroCochera: "25", ubicacion: "afuera" },
  { apartamento: "602", numeroCochera: "26", ubicacion: "afuera" },
  { apartamento: "507", numeroCochera: "27", ubicacion: "afuera" },
  { apartamento: "803", numeroCochera: "28", ubicacion: "afuera" },
  { apartamento: "802", numeroCochera: "29", ubicacion: "afuera" },
  { apartamento: "706", numeroCochera: "30", ubicacion: "afuera" },
  { apartamento: "811", numeroCochera: "31", ubicacion: "afuera" },
  { apartamento: "305", numeroCochera: "32", ubicacion: "afuera" },
  { apartamento: "508", numeroCochera: "33", ubicacion: "afuera" },
  { apartamento: "511", numeroCochera: "34", ubicacion: "afuera" },
  { apartamento: "711", numeroCochera: "35", ubicacion: "afuera" },
  { apartamento: "708", numeroCochera: "36", ubicacion: "afuera" },
  { apartamento: "306", numeroCochera: "37", ubicacion: "afuera" },
  { apartamento: "406", numeroCochera: "38", ubicacion: "afuera" },
  { apartamento: "1005", numeroCochera: "39", ubicacion: "afuera" },
  { apartamento: "907", numeroCochera: "40", ubicacion: "afuera" },
  { apartamento: "1008", numeroCochera: "41", ubicacion: "afuera" },
  { apartamento: "309", numeroCochera: "42", ubicacion: "afuera" },
  { apartamento: "1109", numeroCochera: "43", ubicacion: "afuera" },
  { apartamento: "405", numeroCochera: "44", ubicacion: "afuera" }, // "Alquilada 5/4" sin confirmar, ver nota arriba
  { apartamento: "316", numeroCochera: "46", ubicacion: "afuera" },

  // Garage Adentro
  { apartamento: "717", numeroCochera: "1", ubicacion: "adentro" },
  { apartamento: "601", numeroCochera: "2", ubicacion: "adentro" },
  { apartamento: "617", numeroCochera: "3", ubicacion: "adentro" },
  { apartamento: "613", numeroCochera: "6", ubicacion: "adentro" },
  { apartamento: "217", numeroCochera: "7", ubicacion: "adentro" },
  { apartamento: "408", numeroCochera: "8", ubicacion: "adentro" },
  { apartamento: "418", numeroCochera: "9", ubicacion: "adentro" },
  { apartamento: "905", numeroCochera: "10", ubicacion: "adentro" },
  { apartamento: "803", numeroCochera: "11", ubicacion: "adentro" },
  { apartamento: "1101", numeroCochera: "12", ubicacion: "adentro" },
  { apartamento: "122", numeroCochera: "14", ubicacion: "adentro" },
  { apartamento: "913", numeroCochera: "17", ubicacion: "adentro" },
  { apartamento: "1108", numeroCochera: "21", ubicacion: "adentro" },
  { apartamento: "417", numeroCochera: "22", ubicacion: "adentro" }, // items 22 y 23 decían ambos "417", ver nota arriba
  { apartamento: "203", numeroCochera: "24", ubicacion: "adentro" },
  { apartamento: "908", numeroCochera: "25", ubicacion: "adentro" },
  { apartamento: "502", numeroCochera: "26", ubicacion: "adentro" },
  { apartamento: "313", numeroCochera: "34", ubicacion: "adentro" },
  { apartamento: "1016", numeroCochera: "35", ubicacion: "adentro" },
  { apartamento: "413", numeroCochera: "36", ubicacion: "adentro" },
  { apartamento: "318", numeroCochera: "37", ubicacion: "adentro" },
  { apartamento: "914", numeroCochera: "38", ubicacion: "adentro" },
  { apartamento: "716", numeroCochera: "39", ubicacion: "adentro" },
  { apartamento: "516", numeroCochera: "40", ubicacion: "adentro" },
  { apartamento: "813", numeroCochera: "41", ubicacion: "adentro" },
  { apartamento: "1110", numeroCochera: "42", ubicacion: "adentro" },
  { apartamento: "1111", numeroCochera: "43", ubicacion: "adentro" },
  { apartamento: "801", numeroCochera: "45", ubicacion: "adentro" },
];

export function buscarCochera(apartamento: string): Cochera | undefined {
  const query = apartamento.trim();
  return COCHERAS.find((c) => c.apartamento === query);
}

/* ---------------------------------------------------------- */
/* Vehículos registrados (persistidos en Firestore)             */
/* ---------------------------------------------------------- */

export interface Vehiculo {
  id: string;
  tipo: "auto" | "moto";
  matricula: string; // normalizada: mayúsculas, sin espacios/guiones — para buscar
  matriculaOriginal: string; // como se cargó, para mostrar
  marca: string;
  nombre: string;
  apellido: string;
  apartamento: string;
  telefono: string;
  correo: string;
  autor: string;
  fechaCreacion: string; // ISO
}

// Marcas más comunes en Uruguay, para el autocompletado del campo "Marca".
// Es una lista sugerida: el campo sigue aceptando cualquier texto libre.
// Se exportan para reutilizar el mismo autocompletado en otros formularios
// (por ejemplo, el campo "Auto" del modal de Nuevo ingreso).
export const MARCAS_AUTO = [
  "Volkswagen",
  "Chevrolet",
  "Toyota",
  "Renault",
  "Fiat",
  "Peugeot",
  "Citroën",
  "Ford",
  "Nissan",
  "Honda",
  "Hyundai",
  "Kia",
  "Suzuki",
  "Mitsubishi",
  "Chery",
  "JAC",
  "Great Wall",
  "BAIC",
  "DFSK",
  "Geely",
  "Jeep",
  "Subaru",
  "Mazda",
  "BMW",
  "Mercedes-Benz",
  "Audi",
  "Volvo",
  "Land Rover",
];

export const MARCAS_MOTO = [
  "Yamaha",
  "Honda",
  "Suzuki",
  "Zanella",
  "Corven",
  "Gilera",
  "Beta",
  "KTM",
  "Bajaj",
  "TVS",
  "Guerrero",
  "Motomel",
  "Keeway",
  "Benelli",
  "Kawasaki",
  "Royal Enfield",
  "Vespa / Piaggio",
  "Yumbo",
  "Jianshe",
];

export function normalizarMatricula(matricula: string) {
  return matricula.trim().toUpperCase().replace(/[\s-]/g, "");
}

function normalizarTexto(texto: string) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, ""); // saca acentos
}

export default function Cocheras({ usuario, onVolver, onListo }: CocherasProps) {
  const [busqueda, setBusqueda] = useState("");
  const [modalNuevoAbierto, setModalNuevoAbierto] = useState(false);
  const [vehiculoEditando, setVehiculoEditando] = useState<Vehiculo | null>(null);
  const [seleccionado, setSeleccionado] = useState<Vehiculo | null>(null);

  // Los vehículos ahora viven en Firestore, no en localStorage.
  const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
  const [cargandoVehiculos, setCargandoVehiculos] = useState(true);
  const [errorVehiculos, setErrorVehiculos] = useState("");

  const cargarVehiculos = async () => {
    try {
      setErrorVehiculos("");
      const datos = await obtenerVehiculosDeDB();
      setVehiculos(datos as unknown as Vehiculo[]);
    } catch (err) {
      console.error("Error al cargar vehículos desde Firestore:", err);
      setErrorVehiculos("No se pudieron cargar los vehículos. Revisá tu conexión.");
    } finally {
      setCargandoVehiculos(false);
    }
  };

  useEffect(() => {
    (async () => {
      await cargarVehiculos();
      onListo?.();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCrearVehiculo = async (
    datos: Omit<Vehiculo, "id" | "matricula" | "autor" | "fechaCreacion">
  ) => {
    const nuevo = {
      ...datos,
      matricula: normalizarMatricula(datos.matriculaOriginal),
      autor: usuario.nombre,
      fechaCreacion: new Date().toISOString(),
    };

    try {
      await crearVehiculoEnDB(nuevo);
      await cargarVehiculos();
      setModalNuevoAbierto(false);
    } catch (err) {
      console.error("Error al crear vehículo en Firestore:", err);
      setErrorVehiculos("No se pudo registrar el vehículo. Intentá de nuevo.");
    }
  };

  const handleEditarVehiculo = async (
    id: string,
    datos: Omit<Vehiculo, "id" | "matricula" | "autor" | "fechaCreacion">
  ) => {
    try {
      await actualizarVehiculoEnDB(id, {
        ...datos,
        matricula: normalizarMatricula(datos.matriculaOriginal),
      });
      await cargarVehiculos();
      setVehiculoEditando(null);
    } catch (err) {
      console.error("Error al editar vehículo en Firestore:", err);
      setErrorVehiculos("No se pudo guardar la edición. Intentá de nuevo.");
    }
  };

  const handleBorrarVehiculo = async (id: string) => {
    try {
      await eliminarVehiculoEnDB(id);
      await cargarVehiculos();
      setVehiculoEditando(null);
    } catch (err) {
      console.error("Error al borrar vehículo en Firestore:", err);
      setErrorVehiculos("No se pudo borrar el vehículo. Intentá de nuevo.");
    }
  };

  const query = busqueda.trim();
  const buscoAlgo = query.length > 0;
  const queryMatricula = normalizarMatricula(query);
  const queryTexto = normalizarTexto(query);

  const cochera = buscoAlgo ? buscarCochera(query) : undefined;

  // Búsqueda PARCIAL (no exacta) por matrícula, nombre/apellido o depto —
  // así encontrás el vehículo aunque escribas solo una parte del dato.
  //
  // Uso "?? ''" en cada campo porque puede haber vehículos guardados con
  // versiones anteriores del formulario, sin el campo "marca" (u otros).
  // Sin esto, .toLowerCase() sobre un campo undefined rompe toda la pantalla
  // apenas se escribe algo en el buscador.
  const vehiculosFiltrados = [...vehiculos]
    .filter((v) => {
      if (!buscoAlgo) return true;
      const matriculaMatch = (v.matricula ?? "").includes(queryMatricula);
      const nombreMatch = normalizarTexto(`${v.nombre ?? ""} ${v.apellido ?? ""}`).includes(queryTexto);
      const deptoMatch = (v.apartamento ?? "").includes(query);
      const marcaMatch = normalizarTexto(v.marca ?? "").includes(queryTexto);
      return matriculaMatch || nombreMatch || deptoMatch || marcaMatch;
    })
    .sort(
      (a, b) =>
        normalizarTexto(a.apellido ?? "").localeCompare(normalizarTexto(b.apellido ?? "")) ||
        normalizarTexto(a.nombre ?? "").localeCompare(normalizarTexto(b.nombre ?? ""))
    );

  const sinCocheraNiVehiculos =
    buscoAlgo && !cochera && /^\d+$/.test(query) && vehiculosFiltrados.length === 0;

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
            <h1 className="font-display text-5xl leading-none tracking-tight">Cocheras</h1>
            <p className="mt-2 text-sm text-muted">Buscá la cochera de un depto o un vehículo por matrícula o nombre.</p>
          </div>

          <button
            onClick={() => setModalNuevoAbierto(true)}
            className="flex items-center gap-2 rounded-full bg-fg py-2.5 pl-4 pr-5 text-sm font-medium text-bg shadow-soft transition-[opacity,transform] hover:-translate-y-px hover:opacity-90"
          >
            <Plus size={16} strokeWidth={2} />
            Vehículo
          </button>
        </header>

        {errorVehiculos && <p className="mt-6 text-sm text-danger">{errorVehiculos}</p>}

        {/* Buscador grande */}
        <div
          className="aparecer mt-8 flex h-14 items-center gap-3 rounded-full border border-line bg-surface pl-5 pr-2 shadow-soft transition focus-within:border-line-strong"
          style={{ "--delay": "60ms" } as React.CSSProperties}
        >
          <Search size={18} strokeWidth={1.75} className="shrink-0 text-subtle" />
          <input
            autoFocus
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Ej: 601, ABC1234 o un nombre"
            className="min-w-0 flex-1 bg-transparent text-base text-fg outline-none placeholder:text-subtle"
          />
          {busqueda && (
            <button
              onClick={() => setBusqueda("")}
              aria-label="Limpiar búsqueda"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-subtle transition hover:bg-bg hover:text-fg"
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          )}
        </div>

        {/* Resultado de cochera para un depto */}
        {buscoAlgo && cochera && (
          <div className="burbuja-entrar mt-5 flex items-center justify-between gap-6 rounded-3xl border border-ok-line bg-surface p-6 shadow-soft" style={{ transformOrigin: "top center" }}>
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ok-soft text-ok">
                <CarFront size={22} strokeWidth={1.75} />
              </div>
              <div>
                <p className="text-sm text-muted">Depto {cochera.apartamento}</p>
                <p className="mt-0.5 text-[15px]">
                  Cochera asignada · <span className="text-ok">{UBICACION_LABEL[cochera.ubicacion]}</span>
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[11px] uppercase tracking-[0.12em] text-subtle">Cochera</p>
              <p className="font-display text-6xl leading-none tracking-tight tabular-nums">{cochera.numeroCochera}</p>
            </div>
          </div>
        )}

        {buscoAlgo && query.length > 0 && /^\d+$/.test(query) && !cochera && (
          <div className="burbuja-entrar mt-5 flex items-start gap-4 rounded-3xl border border-warn-line bg-surface p-6 shadow-soft" style={{ transformOrigin: "top center" }}>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-warn-soft text-warn">
              <TriangleAlert size={22} strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-[15px] font-medium">Sin cochera asignada</p>
              <p className="mt-1 text-sm leading-relaxed text-muted">{MENSAJE_SIN_COCHERA}</p>
            </div>
          </div>
        )}

        {/* Lista de vehículos: siempre visible, tipo agenda. Si hay
            búsqueda, se filtra sola (matrícula, nombre o depto, parcial). */}
        <div className="mt-10">
          <div className="mb-3 flex items-baseline justify-between">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-subtle">Vehículos registrados</p>
            <p className="text-xs tabular-nums text-subtle">
              {buscoAlgo ? `${vehiculosFiltrados.length} de ${vehiculos.length}` : vehiculos.length}
            </p>
          </div>

          {cargandoVehiculos ? (
            <div className="flex flex-col gap-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-[76px] animate-pulse rounded-2xl bg-line" />
              ))}
            </div>
          ) : vehiculosFiltrados.length === 0 ? (
            <div className="aparecer flex flex-col items-center py-16 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-line bg-surface text-subtle shadow-soft">
                <CarFront size={22} strokeWidth={1.5} />
              </div>
              <p className="mt-4 text-sm text-muted">
                {vehiculos.length === 0
                  ? "Todavía no hay vehículos registrados."
                  : "No se encontró ningún vehículo con esa búsqueda."}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {vehiculosFiltrados.map((v, i) => (
                <div
                  key={v.id}
                  className="aparecer group/veh relative"
                  style={{ "--delay": `${Math.min(i * 25, 400)}ms` } as React.CSSProperties}
                >
                  <button
                    onClick={() => setSeleccionado(v)}
                    className="flex w-full items-center gap-4 rounded-2xl border border-line bg-surface p-3.5 pr-14 text-left shadow-soft transition-[transform,border-color] duration-150 hover:-translate-y-px hover:border-line-strong"
                  >
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-bg text-muted">
                      {v.tipo === "moto" ? <Bike size={20} strokeWidth={1.75} /> : <CarFront size={20} strokeWidth={1.75} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {/* Matrícula con estilo de chapa */}
                        <span className="rounded-md border border-line-strong bg-bg px-2 py-0.5 font-mono text-[13px] font-semibold tracking-wider">
                          {v.matriculaOriginal ?? v.matricula}
                        </span>
                        <p className="truncate text-[15px] font-medium tracking-tight">
                          {v.nombre ?? ""} {v.apellido ?? ""}
                        </p>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[13px] text-muted">
                        {v.marca && <span>{v.marca}</span>}
                        {v.apartamento && <span>Depto {v.apartamento}</span>}
                        {v.telefono && (
                          <span className="flex items-center gap-1.5">
                            <Phone size={13} strokeWidth={1.75} className="text-subtle" /> {v.telefono}
                          </span>
                        )}
                        {v.correo && (
                          <span className="flex min-w-0 items-center gap-1.5 truncate">
                            <Mail size={13} strokeWidth={1.75} className="text-subtle" /> {v.correo}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setVehiculoEditando(v);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-2 text-subtle opacity-0 transition hover:bg-bg hover:text-fg group-hover/veh:opacity-100 focus:opacity-100"
                    title="Editar vehículo"
                    aria-label="Editar vehículo"
                  >
                    <Pencil size={15} strokeWidth={1.75} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {modalNuevoAbierto && (
        <VehiculoModal
          vehiculos={vehiculos}
          onClose={() => setModalNuevoAbierto(false)}
          onGuardar={handleCrearVehiculo}
        />
      )}

      {vehiculoEditando && (
        <VehiculoModal
          vehiculoInicial={vehiculoEditando}
          vehiculos={vehiculos}
          onBorrar={() => handleBorrarVehiculo(vehiculoEditando.id)}
          onClose={() => setVehiculoEditando(null)}
          onGuardar={(datos) => handleEditarVehiculo(vehiculoEditando.id, datos)}
        />
      )}

      {seleccionado && (
        <VehiculoDetalleModal vehiculo={seleccionado} onClose={() => setSeleccionado(null)} />
      )}
    </main>
  );
}

/* ---------------------------------------------------------- */
/* Modal: registrar vehículo                                    */
/* ---------------------------------------------------------- */

const inputClass =
  "w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none transition placeholder:text-subtle focus:border-line-strong";
const labelClass = "mb-1 block text-xs font-medium text-muted";

function normalizarTextoSimple(texto: string) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

// Autocompletado propio para campos de "Marca": reemplaza al <datalist> nativo
// porque ese lo dibuja el navegador como un panel aparte que no respeta el
// tamaño del contenedor. Este desplegable queda contenido donde se use.
// Exportado para reutilizarlo en otros formularios (ej: Ingresos → "Auto").
export function MarcaInput({
  value,
  onChange,
  marcas,
}: {
  value: string;
  onChange: (v: string) => void;
  marcas: string[];
}) {
  const [abierto, setAbierto] = useState(false);

  const sugerencias = marcas.filter((m) => normalizarTextoSimple(m).includes(normalizarTextoSimple(value)));

  return (
    <div className="relative">
      <input
        type="text"
        autoComplete="off"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setAbierto(true);
        }}
        onFocus={() => setAbierto(true)}
        onBlur={() => setTimeout(() => setAbierto(false), 120)}
        placeholder="Ej: Volkswagen"
        className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none transition placeholder:text-subtle focus:border-line-strong"
      />
      {abierto && sugerencias.length > 0 && (
        <ul className="absolute z-10 mt-1 max-h-40 w-full overflow-y-auto rounded-lg border border-line bg-[#1c2028] shadow-soft">
          {sugerencias.map((m) => (
            <li key={m}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(m);
                  setAbierto(false);
                }}
                className="block w-full px-3 py-2 text-left text-sm text-fg transition hover:bg-bg"
              >
                {m}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function VehiculoModal({
  vehiculoInicial,
  vehiculos,
  onBorrar,
  onClose,
  onGuardar,
}: {
  vehiculoInicial?: Vehiculo | null;
  vehiculos: Vehiculo[];
  /** Solo en edición: borra el vehículo (pide confirmar con un segundo clic). */
  onBorrar?: () => Promise<void>;
  onClose: () => void;
  onGuardar: (datos: {
    tipo: "auto" | "moto";
    matriculaOriginal: string;
    marca: string;
    nombre: string;
    apellido: string;
    apartamento: string;
    telefono: string;
    correo: string;
  }) => void;
}) {
  const esEdicion = !!vehiculoInicial;

  const [tipo, setTipo] = useState<"auto" | "moto">(vehiculoInicial?.tipo ?? "auto");
  const [matricula, setMatricula] = useState(vehiculoInicial?.matriculaOriginal ?? "");
  const [marca, setMarca] = useState(vehiculoInicial?.marca ?? "");
  const [nombre, setNombre] = useState(vehiculoInicial?.nombre ?? "");
  const [apellido, setApellido] = useState(vehiculoInicial?.apellido ?? "");
  const [apartamento, setApartamento] = useState(vehiculoInicial?.apartamento ?? "");
  const [telefono, setTelefono] = useState(vehiculoInicial?.telefono ?? "");
  const [correo, setCorreo] = useState(vehiculoInicial?.correo ?? "");

  const marcasDisponibles = tipo === "auto" ? MARCAS_AUTO : MARCAS_MOTO;

  // Borrar en dos pasos: el primer clic pide confirmación en el mismo botón.
  const [confirmandoBorrado, setConfirmandoBorrado] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const handleBorrar = async () => {
    if (!onBorrar) return;
    if (!confirmandoBorrado) {
      setConfirmandoBorrado(true);
      return;
    }
    setBorrando(true);
    try {
      await onBorrar();
    } finally {
      setBorrando(false);
    }
  };

  // Regla anti-duplicados: la matrícula identifica al vehículo, así que no
  // puede haber dos con la misma. Una persona o un depto sí pueden tener
  // varios vehículos (con matrículas distintas).
  const otros = vehiculos.filter((v) => v.id !== vehiculoInicial?.id);
  const matriculaNormalizada = normalizarMatricula(matricula);
  const duplicado = matriculaNormalizada
    ? otros.find((v) => normalizarMatricula(v.matricula || v.matriculaOriginal || "") === matriculaNormalizada)
    : undefined;

  // Aviso suave (no bloquea): la misma persona ya tiene OTRO vehículo en
  // ese depto. Puede ser un segundo auto de verdad, o el mismo auto con la
  // matrícula mal tipeada.
  const nombreCompleto = normalizarTextoSimple(`${nombre} ${apellido}`).replace(/\s+/g, " ").trim();
  const otrosDeLaPersona =
    !duplicado && !esEdicion && nombre.trim() && apellido.trim() && apartamento.trim()
      ? otros.filter(
          (v) =>
            (v.apartamento ?? "").trim() === apartamento.trim() &&
            normalizarTextoSimple(`${v.nombre} ${v.apellido}`).replace(/\s+/g, " ").trim() === nombreCompleto
        )
      : [];

  const handleConfirmar = () => {
    if (duplicado) return;
    const faltantes: string[] = [];
    if (!matricula.trim()) faltantes.push("Matrícula");
    if (!nombre.trim()) faltantes.push("Nombre");
    if (!apellido.trim()) faltantes.push("Apellido");
    if (!apartamento.trim()) faltantes.push("Apartamento");

    if (faltantes.length > 0) {
      window.alert(`Faltan completar: ${faltantes.join(", ")}`);
      return;
    }

    onGuardar({
      tipo,
      matriculaOriginal: matricula.trim().toUpperCase(),
      marca: marca.trim(),
      nombre: nombre.trim(),
      apellido: apellido.trim(),
      apartamento: apartamento.trim(),
      telefono: telefono.trim(),
      correo: correo.trim(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 "
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="aparecer w-full max-w-md rounded-3xl border border-line bg-surface p-6 text-fg shadow-lift sm:p-8"
      >
        <div className="mb-6 flex items-start justify-between">
          <h2 className="font-display text-[32px] leading-none tracking-tight text-fg">{esEdicion ? "Editar vehículo" : "Registrar vehículo"}</h2>
          <button onClick={onClose} className="rounded-full p-2 transition hover:bg-bg">
            <X className="text-fg" size={20} />
          </button>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex rounded-xl border border-line bg-bg p-1">
            <button
              type="button"
              onClick={() => setTipo("auto")}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition ${
                tipo === "auto" ? "bg-fg text-bg" : "text-muted hover:text-fg"
              }`}
            >
              <CarFront size={16} />
              Auto
            </button>
            <button
              type="button"
              onClick={() => setTipo("moto")}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition ${
                tipo === "moto" ? "bg-fg text-bg" : "text-muted hover:text-fg"
              }`}
            >
              <Bike size={16} />
              Moto
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Matrícula</label>
              <input
                autoFocus
                type="text"
                value={matricula}
                onChange={(e) => setMatricula(e.target.value)}
                placeholder="Ej: ABC 1234"
                className={`${inputClass} uppercase ${duplicado ? "border-err-line" : ""}`}
              />
            </div>
            <div>
              <label className={labelClass}>
                Marca <span className="text-subtle">· opcional</span>
              </label>
              <MarcaInput value={marca} onChange={setMarca} marcas={marcasDisponibles} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Nombre</label>
              <input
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

          <div>
            <label className={labelClass}>Apartamento</label>
            <input
              type="text"
              value={apartamento}
              onChange={(e) => setApartamento(e.target.value)}
              placeholder="Ej: 914"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Teléfono (opcional)</label>
              <input
                type="text"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Correo (opcional)</label>
              <input
                type="email"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          {duplicado && (
            <div className="flex items-start gap-2 rounded-lg border border-err-line bg-err-soft px-3 py-2.5 text-xs leading-relaxed text-err">
              <TriangleAlert size={14} className="mt-0.5 shrink-0" />
              <span>
                La matrícula <span className="font-semibold">{duplicado.matriculaOriginal || duplicado.matricula}</span> ya
                está registrada a nombre de{" "}
                <span className="font-semibold">
                  {duplicado.nombre} {duplicado.apellido}
                </span>{" "}
                (depto {duplicado.apartamento}). Si cambió de dueño o de depto, editá ese vehículo en vez de crear otro.
              </span>
            </div>
          )}

          {otrosDeLaPersona.length > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-warn-line bg-warn-soft px-3 py-2.5 text-xs leading-relaxed text-warn">
              <TriangleAlert size={14} className="mt-0.5 shrink-0" />
              <span>
                {nombre.trim()} ya tiene{" "}
                {otrosDeLaPersona.length === 1 ? "otro vehículo" : `${otrosDeLaPersona.length} vehículos`} en este depto:{" "}
                <span className="font-semibold">
                  {otrosDeLaPersona.map((v) => `${v.matriculaOriginal || v.matricula}${v.marca ? ` (${v.marca})` : ""}`).join(", ")}
                </span>
                . Si es un segundo vehículo, seguí normal. Si es el mismo con la matrícula mal escrita, editá ese.
              </span>
            </div>
          )}

          <div className="mt-2 flex gap-2">
            {esEdicion && onBorrar ? (
              // En edición no hace falta "Cancelar": para cerrar está la X o
              // tocar afuera. Este botón borra el vehículo.
              <button
                onClick={handleBorrar}
                onMouseLeave={() => !borrando && setConfirmandoBorrado(false)}
                disabled={borrando}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-sm font-medium transition disabled:opacity-50 ${
                  confirmandoBorrado
                    ? "bg-err-solid text-white hover:opacity-90"
                    : "border border-err-line text-err hover:bg-err-soft"
                }`}
              >
                <Trash2 size={15} />
                {borrando ? "Borrando…" : confirmandoBorrado ? "¿Seguro? Borrar" : "Borrar"}
              </button>
            ) : (
              <button
                onClick={onClose}
                className="flex-1 rounded-lg border border-line px-3 py-2.5 text-sm text-fg transition hover:bg-bg"
              >
                Cancelar
              </button>
            )}
            <button
              onClick={handleConfirmar}
              disabled={!!duplicado}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-fg px-3 py-2.5 text-sm font-semibold text-bg transition hover:opacity-90 disabled:opacity-30"
            >
              <Check size={16} />
              {esEdicion ? "Guardar cambios" : "Registrar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- */
/* Modal: detalle de un vehículo (al tocar una tarjeta)          */
/* ---------------------------------------------------------- */

function VehiculoDetalleModal({ vehiculo, onClose }: { vehiculo: Vehiculo; onClose: () => void }) {
  const nombreCompleto = `${vehiculo.nombre ?? ""} ${vehiculo.apellido ?? ""}`.trim() || "Sin nombre";
  const [aviso, setAviso] = useState<string | null>(null);
  const avisoTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const copiarAlPortapapeles = async (texto: string, etiqueta: string) => {
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      // Fallback para navegadores/contextos sin permiso de portapapeles moderno
      const textarea = document.createElement("textarea");
      textarea.value = texto;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }

    if (avisoTimeoutRef.current) clearTimeout(avisoTimeoutRef.current);
    setAviso(`${etiqueta} copiado al portapapeles`);
    avisoTimeoutRef.current = setTimeout(() => setAviso(null), 1900);
  };

  const tipoLabel = vehiculo.tipo === "moto" ? "Moto" : "Auto";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 "
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="aparecer relative w-full max-w-sm rounded-3xl border border-line bg-surface p-8 text-center text-fg shadow-lift"
      >
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-2 transition hover:bg-bg"
        >
          <X className="text-fg" size={20} />
        </button>

        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-bg text-[#4f6bed]">
          {vehiculo.tipo === "moto" ? <Bike size={34} /> : <CarFront size={34} />}
        </div>

        <h2 className="mt-4 font-display text-[32px] leading-none tracking-tight text-fg">{nombreCompleto}</h2>
        {vehiculo.apartamento && (
          <p className="mt-0.5 text-base text-fg">{vehiculo.apartamento}</p>
        )}
        <p className="mt-1 text-sm text-subtle">{tipoLabel}</p>
        {vehiculo.marca && (
          <p className="mt-0.5 text-sm text-subtle">
            Marca: <span className="text-fg">{vehiculo.marca}</span>
          </p>
        )}
        <p className="mt-0.5 text-sm text-subtle">
          Matrícula: <span className="text-fg">{vehiculo.matriculaOriginal ?? vehiculo.matricula}</span>
        </p>

        <div className="mt-7 flex flex-col gap-3">
          {vehiculo.telefono && (
            <a
              href={`tel:${vehiculo.telefono.replace(/\s+/g, "")}`}
              onClick={() => copiarAlPortapapeles(vehiculo.telefono, "Teléfono")}
              className="flex items-center justify-center gap-3 rounded-2xl bg-fg px-4 py-4 text-xl font-bold tracking-wide text-bg transition hover:opacity-90 active:scale-[0.98]"
            >
              <Phone size={22} />
              {vehiculo.telefono}
            </a>
          )}

          {vehiculo.correo && (
            <a
              href={`mailto:${vehiculo.correo}`}
              onClick={() => copiarAlPortapapeles(vehiculo.correo, "Correo")}
              className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-bg px-4 py-3 text-base text-fg transition hover:bg-bg"
            >
              <Mail size={18} />
              <span className="truncate">{vehiculo.correo}</span>
            </a>
          )}

          {!vehiculo.telefono && !vehiculo.correo && (
            <p className="text-sm text-subtle">No hay teléfono ni correo cargados para este vehículo.</p>
          )}
        </div>

        <div
          className={`pointer-events-none absolute inset-x-0 -bottom-3 flex justify-center transition-all duration-300 ${
            aviso ? "translate-y-full opacity-100" : "translate-y-[calc(100%+8px)] opacity-0"
          }`}
        >
          <div className="flex items-center gap-2 rounded-full border border-ok-line bg-ok-solid px-4 py-2.5 text-sm font-semibold text-white shadow-soft">
            <Check size={16} />
            {aviso}
          </div>
        </div>
      </div>
    </div>
  );
}