import { useState, useEffect } from "react";
import { ArrowLeft, Search, Zap, TriangleAlert, X } from "../lib/iconos";

interface Usuario {
  nombre: string;
  cargo: string;
  gmail: string;
  telefono: string;
  contrasena: string;
}

interface UteProps {
  usuario: Usuario;
  onVolver: () => void;
  onListo?: () => void;
}

export type Torre = "Puerta 1" | "Puerta 2" | "Puerta 3" | "Central" | "Antares 3";

export interface ContadorUte {
  apartamento: string;
  /** Número de recibo/contador. null = todavía no tiene contador asignado en la planilla. */
  recibo: string | null;
}

export const MENSAJE_SIN_CONTADOR =
  "Este apartamento todavía no tiene un contador de UTE asignado en la planilla. Confirmar con administración.";

export const MENSAJE_TORRE_NO_DETERMINADA =
  "El número de apartamento no permite determinar automáticamente la torre (caso especial de penthouse). Confirmar ubicación física con administración.";

/**
 * La torre donde está físicamente alojado el contador depende de los últimos
 * 2 dígitos del número de APARTAMENTO (posición física real del depto), NO
 * del número de recibo. El recibo es solo el ID administrativo que UTE le
 * puso al contador y no tiene relación con su ubicación física: por eso hay
 * casos como el depto 710, cuyo contador tiene el número 709 (eso no cambia),
 * pero está alojado en la torre que le corresponde al depto 710 (unidad "10"),
 * no en la que le correspondería al número "709".
 *
 * Ej: depto 710 → recibo 709 (número de contador) → torre Puerta 3 (por ser el "10" de depto 710).
 */
const RANGOS_UNIDAD_TORRE: { unidades: string[]; torre: Torre }[] = [
  { unidades: ["01", "02", "03", "04"], torre: "Puerta 1" },
  { unidades: ["05", "06", "13", "14"], torre: "Central" },
  { unidades: ["07", "08", "09"], torre: "Puerta 2" },
  { unidades: ["10", "11", "12"], torre: "Puerta 3" },
  { unidades: ["15", "16", "17", "18"], torre: "Antares 3" },
];

export function calcularTorrePorApartamento(apartamento: string): Torre | null {
  const soloNumeros = apartamento.replace(/\D/g, "");
  if (soloNumeros.length < 2) return null;
  const unidad = soloNumeros.slice(-2);
  const grupo = RANGOS_UNIDAD_TORRE.find((g) => g.unidades.includes(unidad));
  return grupo ? grupo.torre : null;
}

/**
 * Datos fijos, transcritos a mano desde la planilla física de UTE (2 hojas fotografiadas).
 * Para agregar, corregir o eliminar un registro: editar este array directamente.
 *
 * PENDIENTES DE REVISAR (marcados en la propia planilla como dudosos/incompletos):
 * — 213 y 215: aparecen resaltadas en la planilla SIN número de recibo. Se cargaron
 *   con recibo: null (se muestra "sin contador asignado"). Confirmar si ya se instaló.
 * — 210 → 209 y 218 → 209: dos deptos distintos apuntan al mismo número de recibo.
 *   Puede ser error de transcripción en la planilla original. Confirmar cuál es correcto.
 * — 602 → 603 tiene, en la foto, un círculo con las anotaciones "ES." y "NO" al lado,
 *   sugiriendo que ese dato podría estar mal. La fila "603 → 602" está remarcada en
 *   amarillo (aparentemente la corrección). Se cargaron ambos valores tal cual figuran
 *   impresos (602→603 y 603→602) pero conviene confirmar con administración cuál es
 *   el correcto, ya que podrían estar cruzados.
 * — 906 → 907 tiene un tachón con otra anotación al lado que no se pudo leer con
 *   certeza en la foto. Se cargó "907" como mejor lectura disponible. Además el
 *   recibo 907 se repite en 909 → 907 (posible duplicado a confirmar).
 * — 119 a 124 (penthouse): el número de apartamento no tiene una unidad de 2 dígitos
 *   reconocible en ninguna torre ("19" a "24" no existen en RANGOS_UNIDAD_TORRE).
 *   calcularTorrePorApartamento() va a devolver null para estos casos; la UI muestra
 *   un aviso pidiendo confirmar la torre a mano. Falta que nos digan en qué torre
 *   están estos 6 contadores.
 * — 1010 → 1009 tiene anotado al lado, a mano, "1011-1012" (motivo no confirmado).
 * — No existe información para los deptos 101 a 118 (no aparecen en ninguna de las
 *   dos hojas fotografiadas). Si existen, falta cargar esa parte de la planilla.
 */
export const CONTADORES_UTE: ContadorUte[] = [
  // --- Hoja 2 (119-124, 2xx, 3xx, 4xx, 5xx, 6xx) ---
  { apartamento: "119", recibo: "153" },
  { apartamento: "120", recibo: "154" },
  { apartamento: "121", recibo: "155" },
  { apartamento: "122", recibo: "156" },
  { apartamento: "123", recibo: "157" },
  { apartamento: "124", recibo: "158" },
  { apartamento: "201", recibo: "201" },
  { apartamento: "202", recibo: "202" },
  { apartamento: "203", recibo: "203" },
  { apartamento: "204", recibo: "204" },
  { apartamento: "205", recibo: "205" },
  { apartamento: "206", recibo: "212" },
  { apartamento: "207", recibo: "206" },
  { apartamento: "208", recibo: "207" },
  { apartamento: "209", recibo: "208" },
  { apartamento: "210", recibo: "209" }, // ver PENDIENTE: coincide con 218
  { apartamento: "211", recibo: "210" },
  { apartamento: "212", recibo: "211" },
  { apartamento: "213", recibo: null }, // ver PENDIENTE: sin recibo asignado
  { apartamento: "214", recibo: "214" },
  { apartamento: "215", recibo: null }, // ver PENDIENTE: sin recibo asignado
  { apartamento: "216", recibo: "216" },
  { apartamento: "217", recibo: "217" },
  { apartamento: "218", recibo: "209" }, // ver PENDIENTE: coincide con 210
  { apartamento: "301", recibo: "301" },
  { apartamento: "302", recibo: "302" },
  { apartamento: "303", recibo: "303" },
  { apartamento: "304", recibo: "401" },
  { apartamento: "305", recibo: "305" },
  { apartamento: "306", recibo: "312" },
  { apartamento: "307", recibo: "306" },
  { apartamento: "308", recibo: "307" },
  { apartamento: "309", recibo: "308" },
  { apartamento: "310", recibo: "309" },
  { apartamento: "311", recibo: "311" },
  { apartamento: "312", recibo: "310" },
  { apartamento: "313", recibo: "313" },
  { apartamento: "314", recibo: "314" },
  { apartamento: "315", recibo: "315" },
  { apartamento: "316", recibo: "316" },
  { apartamento: "317", recibo: "317" },
  { apartamento: "318", recibo: "318" },
  { apartamento: "401", recibo: "304" },
  { apartamento: "402", recibo: "402" },
  { apartamento: "403", recibo: "403" },
  { apartamento: "404", recibo: "404" },
  { apartamento: "405", recibo: "405" },
  { apartamento: "406", recibo: "412" },
  { apartamento: "407", recibo: "406" },
  { apartamento: "408", recibo: "407" },
  { apartamento: "409", recibo: "408" },
  { apartamento: "410", recibo: "409" },
  { apartamento: "411", recibo: "410" },
  { apartamento: "412", recibo: "411" },
  { apartamento: "413", recibo: "413" },
  { apartamento: "414", recibo: "414" },
  { apartamento: "415", recibo: "415" },
  { apartamento: "416", recibo: "416" },
  { apartamento: "417", recibo: "417" },
  { apartamento: "418", recibo: "418" },
  { apartamento: "501", recibo: "501" },
  { apartamento: "502", recibo: "502" },
  { apartamento: "503", recibo: "503" },
  { apartamento: "504", recibo: "504" },
  { apartamento: "505", recibo: "505" },
  { apartamento: "506", recibo: "512" },
  { apartamento: "507", recibo: "506" },
  { apartamento: "508", recibo: "507" },
  { apartamento: "509", recibo: "508" },
  { apartamento: "510", recibo: "509" },
  { apartamento: "511", recibo: "510" },
  { apartamento: "512", recibo: "511" },
  { apartamento: "513", recibo: "513" },
  { apartamento: "514", recibo: "514" },
  { apartamento: "515", recibo: "515" },
  { apartamento: "516", recibo: "516" },
  { apartamento: "517", recibo: "517" },
  { apartamento: "518", recibo: "518" },
  { apartamento: "601", recibo: "601" },
  { apartamento: "602", recibo: "603" }, // ver PENDIENTE: dato marcado dudoso en la planilla
  { apartamento: "603", recibo: "602" }, // ver PENDIENTE: dato marcado dudoso en la planilla
  { apartamento: "604", recibo: "604" },
  { apartamento: "605", recibo: "605" },
  { apartamento: "606", recibo: "612" },
  { apartamento: "607", recibo: "606" },
  { apartamento: "608", recibo: "607" },
  { apartamento: "609", recibo: "608" },
  { apartamento: "610", recibo: "609" },
  { apartamento: "611", recibo: "610" },
  { apartamento: "612", recibo: "611" },

  // --- Hoja 1 (6xx-9xx, 10xx, 11xx) ---
  { apartamento: "613", recibo: "613" },
  { apartamento: "614", recibo: "614" },
  { apartamento: "615", recibo: "615" },
  { apartamento: "616", recibo: "616" },
  { apartamento: "617", recibo: "617" },
  { apartamento: "618", recibo: "618" },
  { apartamento: "701", recibo: "701" },
  { apartamento: "702", recibo: "702" },
  { apartamento: "703", recibo: "703" },
  { apartamento: "704", recibo: "704" },
  { apartamento: "705", recibo: "705" },
  { apartamento: "706", recibo: "712" },
  { apartamento: "707", recibo: "706" },
  { apartamento: "708", recibo: "707" },
  { apartamento: "709", recibo: "708" },
  { apartamento: "710", recibo: "709" },
  { apartamento: "711", recibo: "710" },
  { apartamento: "712", recibo: "711" },
  { apartamento: "713", recibo: "713" },
  { apartamento: "714", recibo: "714" },
  { apartamento: "715", recibo: "715" },
  { apartamento: "716", recibo: "716" },
  { apartamento: "717", recibo: "717" },
  { apartamento: "718", recibo: "718" },
  { apartamento: "801", recibo: "801" },
  { apartamento: "802", recibo: "802" },
  { apartamento: "803", recibo: "803" },
  { apartamento: "804", recibo: "804" },
  { apartamento: "805", recibo: "805" },
  { apartamento: "806", recibo: "811" },
  { apartamento: "807", recibo: "806" },
  { apartamento: "808", recibo: "807" },
  { apartamento: "809", recibo: "808" },
  { apartamento: "810", recibo: "809" },
  { apartamento: "811", recibo: "810" },
  { apartamento: "813", recibo: "813" },
  { apartamento: "814", recibo: "814" },
  { apartamento: "815", recibo: "815" },
  { apartamento: "816", recibo: "816" },
  { apartamento: "817", recibo: "817" },
  { apartamento: "818", recibo: "818" },
  { apartamento: "901", recibo: "901" },
  { apartamento: "902", recibo: "902" },
  { apartamento: "903", recibo: "903" },
  { apartamento: "904", recibo: "904" },
  { apartamento: "905", recibo: "905" },
  { apartamento: "906", recibo: "907" }, // ver PENDIENTE: tachado en la planilla, confirmar
  { apartamento: "907", recibo: "906" },
  { apartamento: "908", recibo: "908" },
  { apartamento: "909", recibo: "907" }, // ver PENDIENTE: recibo repetido con 906
  { apartamento: "910", recibo: "909" },
  { apartamento: "911", recibo: "910" },
  { apartamento: "912", recibo: "911" },
  { apartamento: "913", recibo: "913" },
  { apartamento: "914", recibo: "914" },
  { apartamento: "915", recibo: "915" },
  { apartamento: "916", recibo: "916" },
  { apartamento: "917", recibo: "917" },
  { apartamento: "918", recibo: "918" },
  { apartamento: "1001", recibo: "1001" },
  { apartamento: "1002", recibo: "1002" },
  { apartamento: "1003", recibo: "1003" },
  { apartamento: "1004", recibo: "1004" },
  { apartamento: "1005", recibo: "1005" },
  { apartamento: "1006", recibo: "1012" },
  { apartamento: "1007", recibo: "1006" },
  { apartamento: "1008", recibo: "1007" },
  { apartamento: "1009", recibo: "1008" },
  { apartamento: "1010", recibo: "1009" }, // anotado a mano "1011-1012" al lado, ver PENDIENTE
  { apartamento: "1011", recibo: "1010" },
  { apartamento: "1013", recibo: "1013" },
  { apartamento: "1014", recibo: "1014" },
  { apartamento: "1015", recibo: "1015" },
  { apartamento: "1016", recibo: "1016" },
  { apartamento: "1017", recibo: "1017" },
  { apartamento: "1018", recibo: "1018" },
  { apartamento: "1101", recibo: "1101" },
  { apartamento: "1102", recibo: "1102" },
  { apartamento: "1103", recibo: "1103" },
  { apartamento: "1104", recibo: "1104" },
  { apartamento: "1105", recibo: "1105" },
  { apartamento: "1106", recibo: "1106" },
  { apartamento: "1107", recibo: "1107" },
  { apartamento: "1108", recibo: "1108" },
  { apartamento: "1109", recibo: "1109" },
  { apartamento: "1110", recibo: "1110" },
  { apartamento: "1111", recibo: "1111" },
];

export function buscarContadorUte(apartamento: string): ContadorUte | undefined {
  const query = apartamento.trim();
  return CONTADORES_UTE.find((c) => c.apartamento === query);
}

export default function Ute({ onVolver, onListo }: UteProps) {
  const [busqueda, setBusqueda] = useState("");

  useEffect(() => {
    // Datos estáticos (transcritos de la planilla física), sin fetch:
    // avisamos que ya está listo apenas se monta.
    onListo?.();
  }, []);

  const buscoAlgo = busqueda.trim().length > 0;
  const registro = buscoAlgo ? buscarContadorUte(busqueda) : undefined;
  // La torre sale del número de APARTAMENTO (posición física real), no del recibo.
  const torre = registro ? calcularTorrePorApartamento(registro.apartamento) : null;

  return (
    <main className="flex min-h-screen flex-col items-center bg-bg px-6 pb-24 pt-12 text-fg">
      <div className="w-full max-w-3xl">
        {/* Encabezado */}
        <header className="aparecer">
          <button
            onClick={onVolver}
            className="mb-3 flex items-center gap-1.5 text-[13px] text-muted transition hover:text-fg"
          >
            <ArrowLeft size={14} strokeWidth={1.75} />
            Inicio
          </button>
          <h1 className="font-display text-5xl leading-none tracking-tight">UTE</h1>
          <p className="mt-2 text-sm text-muted">Encontrá el contador de luz de un depto y en qué torre está.</p>
        </header>

        {/* Buscador grande */}
        <div
          className="aparecer mt-8 flex h-14 items-center gap-3 rounded-full border border-line bg-surface pl-5 pr-2 shadow-soft transition focus-within:border-line-strong"
          style={{ "--delay": "60ms" } as React.CSSProperties}
        >
          <Search size={18} strokeWidth={1.75} className="shrink-0 text-subtle" />
          <input
            autoFocus
            type="text"
            inputMode="numeric"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Número de apartamento… ej: 914"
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

        {!buscoAlgo && (
          <div className="aparecer mt-16 flex flex-col items-center text-center" style={{ "--delay": "120ms" } as React.CSSProperties}>
            <div
              className="flex h-14 w-14 items-center justify-center rounded-full"
              style={{ backgroundColor: "rgba(209, 154, 18, 0.13)", color: "#d19a12" }}
            >
              <Zap size={22} strokeWidth={1.75} />
            </div>
            <p className="mt-4 text-sm text-muted">Escribí el número de apartamento para ver su contador.</p>
          </div>
        )}

        {buscoAlgo && (
          <div key={registro?.apartamento ?? "sin"} className="burbuja-entrar mt-5" style={{ transformOrigin: "top center" }}>
            {!registro ? (
              <Aviso titulo="Apartamento no encontrado" texto="No hay datos cargados de UTE para ese número de apartamento." />
            ) : !registro.recibo ? (
              <Aviso
                etiqueta={`Depto ${registro.apartamento}`}
                titulo="Sin contador asignado"
                texto={MENSAJE_SIN_CONTADOR}
              />
            ) : torre ? (
              <div className="rounded-3xl border border-line bg-surface p-6 shadow-soft">
                <div className="flex items-center justify-between gap-6">
                  <div className="flex items-center gap-4">
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
                      style={{ backgroundColor: "rgba(209, 154, 18, 0.13)", color: "#d19a12" }}
                    >
                      <Zap size={22} strokeWidth={1.75} />
                    </div>
                    <div>
                      <p className="text-sm text-muted">Depto {registro.apartamento} · el contador está en</p>
                      <p className="mt-0.5 font-display text-4xl leading-none tracking-tight">{torre}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] uppercase tracking-[0.12em] text-subtle">N.º de contador</p>
                    <p className="mt-1 inline-block rounded-lg border border-line-strong bg-bg px-3 py-1 font-mono text-2xl font-semibold tracking-wider tabular-nums">
                      {registro.recibo}
                    </p>
                  </div>
                </div>
                {registro.recibo !== registro.apartamento && (
                  <p className="mt-4 rounded-xl bg-bg px-4 py-2.5 text-[13px] text-muted">
                    Ojo: el número del contador ({registro.recibo}) no coincide con el del depto ({registro.apartamento}).
                  </p>
                )}
              </div>
            ) : (
              <Aviso
                etiqueta={`Depto ${registro.apartamento} · contador ${registro.recibo}`}
                titulo="Torre sin determinar"
                texto={MENSAJE_TORRE_NO_DETERMINADA}
              />
            )}
          </div>
        )}
      </div>
    </main>
  );
}

function Aviso({ etiqueta, titulo, texto }: { etiqueta?: string; titulo: string; texto: string }) {
  return (
    <div className="flex items-start gap-4 rounded-3xl border border-warn-line bg-surface p-6 shadow-soft">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-warn-soft text-warn">
        <TriangleAlert size={22} strokeWidth={1.75} />
      </div>
      <div>
        {etiqueta && <p className="text-[12px] text-subtle">{etiqueta}</p>}
        <p className="text-[15px] font-medium">{titulo}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted">{texto}</p>
      </div>
    </div>
  );
}
