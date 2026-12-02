import { useRef, useState } from "react";
import { X, ArrowUp, Loader2 } from "../lib/iconos";

interface CreateNoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNoteCreated: (contenido: string) => void | Promise<void>;
}

const ALTURA_MAX_TEXTAREA = 200; // px, a partir de acá el textarea scrollea en vez de seguir creciendo

export default function CreateNoteModal({
  isOpen,
  onClose,
  onNoteCreated,
}: CreateNoteModalProps) {
  const [contenido, setContenido] = useState("");
  const [error, setError] = useState("");
  const [publicando, setPublicando] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  if (!isOpen) return null;

  const resetForm = () => {
    setContenido("");
    setError("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
  };

  // Mientras se está publicando, no dejamos cerrar el modal (ni por la X
  // ni haciendo click afuera), para que el usuario no pierda de vista que
  // la nota se está guardando.
  const handleClose = () => {
    if (publicando) return;
    resetForm();
    onClose();
  };

  // El textarea crece con el contenido, como el compositor de un chat,
  // hasta un tope, a partir del cual empieza a scrollear internamente.
  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setContenido(e.target.value);
    const el = e.target;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, ALTURA_MAX_TEXTAREA)}px`;
  };

  const handleGuardar = async () => {
    if (!contenido.trim()) {
      setError("La nota no puede estar vacía.");
      return;
    }

    setError("");
    setPublicando(true);
    try {
      // Esperamos a que la nota quede realmente publicada (creada en la
      // base de datos y reflejada en la lista) antes de cerrar el modal.
      await onNoteCreated(contenido.trim());
      resetForm();
      onClose();
    } catch (err) {
      console.error("Error al publicar la nota:", err);
      setError("No se pudo publicar la nota. Intentá de nuevo.");
    } finally {
      setPublicando(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter publica, Shift+Enter agrega un salto de línea (como en Telegram).
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleGuardar();
    }
  };

  const puedeEnviar = contenido.trim() !== "" && !publicando;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4"
      onClick={handleClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="burbuja-entrar w-full max-w-[564px] rounded-3xl border border-line bg-surface text-fg shadow-lift"
        style={{ transformOrigin: "center" }}
      >
        {/* Encabezado */}
        <div className="flex items-start justify-between px-6 pb-2 pt-6">
          <div>
            <h2 className="font-display text-[34px] leading-none tracking-tight">Nueva nota</h2>
            <p className="mt-2 text-[13px] text-muted">Se publica en el muro para todos.</p>
          </div>

          <button
            onClick={handleClose}
            disabled={publicando}
            aria-label="Cerrar"
            className="rounded-full p-1.5 text-subtle transition hover:bg-bg hover:text-fg disabled:pointer-events-none disabled:opacity-30"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        {/* Compositor estilo chat */}
        <div className="px-6 pb-6 pt-4">
          <div
            className={`flex items-end gap-2 rounded-[22px] border bg-bg py-2 pl-4 pr-2 transition ${
              error ? "border-danger" : "border-line focus-within:border-line-strong"
            }`}
          >
            <textarea
              ref={textareaRef}
              rows={1}
              autoFocus
              value={contenido}
              onChange={handleInput}
              onKeyDown={handleKeyDown}
              placeholder="Escribí una nota, ej: Apartamento 500 rompió un vaso…"
              disabled={publicando}
              className="max-h-[200px] flex-1 resize-none bg-transparent py-1.5 text-[15px] leading-relaxed text-fg outline-none placeholder:text-subtle disabled:opacity-50"
            />

            <button
              onClick={handleGuardar}
              disabled={!puedeEnviar}
              aria-label="Publicar nota"
              className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-fg text-bg transition-[opacity,transform] enabled:hover:scale-105 disabled:cursor-not-allowed disabled:opacity-25"
            >
              {publicando ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <ArrowUp size={16} strokeWidth={2} />
              )}
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-between px-1">
            <p className="text-xs text-danger">{error}</p>
            <p className="text-[11px] text-subtle">
              <kbd className="rounded border border-line px-1 font-sans">Enter</kbd> publica ·{" "}
              <kbd className="rounded border border-line px-1 font-sans">Shift</kbd>+
              <kbd className="rounded border border-line px-1 font-sans">Enter</kbd> salto de línea
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
