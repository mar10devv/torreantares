import { useState } from "react";
import { MessageCircle, ArrowUp, Trash2 } from "../lib/iconos";
import { colorParaNombre, tinte } from "../lib/modulos";

interface Comentario {
  contenido: string;
  autor: string;
  fecha: string; // ISO string
}

interface Nota {
  contenido: string;
  autor: string;
  fecha: string; // ISO string
  comentarios: Comentario[];
}

interface NoteCardProps {
  nota: Nota;
  onAddComment: (contenido: string) => void;
  formatearFecha: (iso: string) => string;
  /** La escribió el usuario logueado: va a la izquierda. Las del resto, a la derecha. */
  esMia: boolean;
  /** Es la primera de una tanda seguida del mismo autor: muestra avatar y nombre. */
  esPrimeraDelGrupo: boolean;
  /** Orden en la lista, para escalonar la animación de entrada. */
  orden: number;
  esNueva?: boolean;
  puedeBorrar?: boolean;
  onDelete?: () => void;
}

function Avatar({ nombre, tamano = 36 }: { nombre: string; tamano?: number }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full font-display leading-none text-white"
      style={{
        width: tamano,
        height: tamano,
        fontSize: tamano * 0.5,
        backgroundColor: colorParaNombre(nombre),
      }}
    >
      {nombre.trim().charAt(0).toUpperCase()}
    </div>
  );
}

// Notas generadas automáticamente (cancelación o ingreso nuevo): se
// separa el prefijo fijo del resto para destacarlo con un fondo de color.
const PREFIJOS_DESTACADOS: { regex: RegExp; color: string }[] = [
  { regex: /^(Cancela (?:parrillero unidad|ingreso depto)[^:]*:)\s*([\s\S]*)$/, color: "#dc4a4a" },
  { regex: /^(Nuevo ingreso depto[^:]*:)\s*([\s\S]*)$/, color: "#23a07a" },
];

function ContenidoTexto({ contenido }: { contenido: string }) {
  for (const { regex, color } of PREFIJOS_DESTACADOS) {
    const match = contenido.match(regex);
    if (!match) continue;

    const [, prefijo, resto] = match;
    return (
      <p className="whitespace-pre-wrap pr-4 text-[15px] leading-[1.6] text-fg">
        <span
          className="mr-1.5 inline-block rounded-md px-1.5 py-px text-[13.5px] font-medium"
          style={{ backgroundColor: tinte(color, 0.14), color }}
        >
          {prefijo}
        </span>
        {resto}
      </p>
    );
  }

  return <p className="whitespace-pre-wrap pr-4 text-[15px] leading-[1.6] text-fg">{contenido}</p>;
}

// Modal de confirmación propio (reemplaza al confirm() nativo del navegador).
function ConfirmarEliminarModal({ onConfirmar, onCancelar }: { onConfirmar: () => void; onCancelar: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay px-4" onClick={onCancelar}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="aparecer w-full max-w-sm rounded-2xl border border-line bg-surface p-6 text-fg shadow-lift"
      >
        <h2 className="text-base font-medium tracking-tight">Eliminar nota</h2>
        <p className="mt-2 text-sm text-muted">
          ¿Seguro que querés eliminar esta nota? Esta acción no se puede deshacer.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button
            onClick={onCancelar}
            className="rounded-xl border border-line px-4 py-2 text-sm text-fg transition hover:bg-bg"
          >
            Cancelar
          </button>
          <button
            onClick={onConfirmar}
            className="rounded-xl bg-[#dc4a4a] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
          >
            Eliminar
          </button>
        </div>
      </div>
    </div>
  );
}

function hora(iso: string) {
  return new Date(iso).toLocaleTimeString("es-UY", { hour: "2-digit", minute: "2-digit", hour12: false });
}

export default function NoteCard({
  nota,
  onAddComment,
  formatearFecha,
  esMia,
  esPrimeraDelGrupo,
  orden,
  esNueva,
  puedeBorrar,
  onDelete,
}: NoteCardProps) {
  const [comentario, setComentario] = useState("");
  const [mostrarInput, setMostrarInput] = useState(false);
  const [mostrarConfirmar, setMostrarConfirmar] = useState(false);

  const colorAutor = colorParaNombre(nota.autor);

  const handleEnviar = () => {
    if (!comentario.trim()) return;
    onAddComment(comentario.trim());
    setComentario("");
    setMostrarInput(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleEnviar();
    if (e.key === "Escape") setMostrarInput(false);
  };

  const handleConfirmarEliminar = () => {
    setMostrarConfirmar(false);
    onDelete?.();
  };

  // La "punta" de la burbuja queda del lado del avatar, y solo en la
  // primera nota de una tanda seguida del mismo autor (como en WhatsApp).
  const esquina = esPrimeraDelGrupo ? (esMia ? "rounded-tl-[6px]" : "rounded-tr-[6px]") : "";

  return (
    <div
      className={`group/nota flex items-start gap-3 ${esMia ? "" : "flex-row-reverse"} ${
        esPrimeraDelGrupo ? "mt-4" : "mt-1.5"
      }`}
    >
      {/* Avatar (o un hueco del mismo ancho, para que la tanda quede alineada) */}
      {esPrimeraDelGrupo ? <Avatar nombre={nota.autor} /> : <div className="w-9 shrink-0" />}

      <div
        className={`burbuja-entrar relative max-w-[72%] rounded-[18px] ${esquina} bg-burbuja px-4 pb-2 pt-2.5 ${
          esMia ? "" : "origen-derecha"
        }`}
        style={{
          animationDelay: `${Math.min(orden * 45, 450)}ms`,
          // Mis notas llevan un tinte suave de mi color, como las burbujas
          // propias de un chat; las del resto quedan neutras.
          backgroundImage: esMia
            ? `linear-gradient(${tinte(colorAutor, 0.1)}, ${tinte(colorAutor, 0.1)})`
            : undefined,
          boxShadow: esNueva ? `0 0 0 1.5px ${tinte("#4f6bed", 0.6)}` : undefined,
        }}
      >
        {/* Borrar (solo admins): flota en la esquina, aparece al pasar el
            mouse y no ocupa lugar, así no deja un hueco arriba del texto. */}
        {puedeBorrar && (
          <button
            onClick={() => setMostrarConfirmar(true)}
            title="Eliminar nota"
            aria-label="Eliminar nota"
            className="absolute right-2 top-2 rounded-full p-1 text-subtle opacity-0 transition hover:bg-bg hover:text-[#dc4a4a] group-hover/nota:opacity-100"
          >
            <Trash2 size={14} strokeWidth={1.75} />
          </button>
        )}

        {/* Encabezado: nombre + "Nuevo" (solo si hay algo que mostrar) */}
        {(esPrimeraDelGrupo || esNueva) && (
          <div className="mb-1 flex items-center gap-2 pr-6">
            {esPrimeraDelGrupo && (
              <span className="text-[13.5px] font-medium" style={{ color: colorAutor }}>
                {esMia ? "Yo" : nota.autor}
              </span>
            )}
            {esNueva && (
              <span className="rounded-full bg-[#4f6bed] px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-white">
                Nuevo
              </span>
            )}
          </div>
        )}

        <ContenidoTexto contenido={nota.contenido} />

        {/* Pie: responder + hora */}
        <div className="mt-1.5 flex items-center justify-between gap-4">
          <button
            onClick={() => setMostrarInput((v) => !v)}
            className="flex items-center gap-1.5 text-[12.5px] text-muted transition hover:text-fg"
          >
            <MessageCircle size={13} strokeWidth={1.75} />
            Comentar
          </button>
          <span className="text-[11.5px] tabular-nums text-subtle" title={formatearFecha(nota.fecha)}>
            {hora(nota.fecha)}
          </span>
        </div>

        {/* Comentarios: hilo dentro de la burbuja */}
        {nota.comentarios.length > 0 && (
          <div className="mt-2 flex flex-col gap-2.5 border-t border-line pt-3">
            {nota.comentarios.map((c, index) => (
              <div key={index} className="flex items-start gap-2.5">
                <Avatar nombre={c.autor} tamano={22} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-[12.5px] font-medium" style={{ color: colorParaNombre(c.autor) }}>
                      {c.autor}
                    </span>
                    <span className="text-[11.5px] text-muted">{formatearFecha(c.fecha)}</span>
                  </div>
                  <p className="text-[14px] leading-[1.55] text-fg">{c.contenido}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Caja para comentar */}
        {mostrarInput && (
          <div className="aparecer mt-3 flex items-center gap-2 rounded-full border border-line bg-bg py-1 pl-4 pr-1 transition focus-within:border-line-strong">
            <input
              autoFocus
              type="text"
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Escribí un comentario…"
              className="min-w-0 flex-1 bg-transparent text-[14px] text-fg outline-none placeholder:text-subtle"
            />
            <button
              onClick={handleEnviar}
              disabled={!comentario.trim()}
              aria-label="Enviar comentario"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-fg text-bg transition-opacity enabled:hover:opacity-90 disabled:opacity-30"
            >
              <ArrowUp size={14} strokeWidth={2} />
            </button>
          </div>
        )}
      </div>

      {mostrarConfirmar && (
        <ConfirmarEliminarModal
          onConfirmar={handleConfirmarEliminar}
          onCancelar={() => setMostrarConfirmar(false)}
        />
      )}
    </div>
  );
}
