import { X, Phone, Mail } from "../lib/iconos";
import AvatarUsuario from "./AvatarUsuario";

export interface ContactoDetalle {
  nombre: string;
  subtitulo?: string;
  telefono?: string;
  email?: string;
  /** Usuario de la app: muestra el avatar que eligió. */
  esPersonal?: boolean;
}

interface ContactoDetalleModalProps {
  contacto: ContactoDetalle | null;
  onClose: () => void;
}

// Algunos servicios tienen más de un número, separados por "/" (ej: "094402193 / 42232598").
// Se muestran como botones de llamada independientes.
function parsearTelefonos(telefono?: string): string[] {
  if (!telefono) return [];
  return telefono
    .split("/")
    .map((t) => t.trim())
    .filter(Boolean);
}

export default function ContactoDetalleModal({ contacto, onClose }: ContactoDetalleModalProps) {
  if (!contacto) return null;

  const inicial = contacto.nombre.trim().charAt(0).toUpperCase() || "?";
  const telefonos = parsearTelefonos(contacto.telefono);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 "
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-sm rounded-3xl border border-line bg-surface p-8 text-center shadow-lift "
      >
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-2 transition hover:bg-bg"
        >
          <X className="text-fg" size={20} />
        </button>

        {contacto.esPersonal ? (
          <AvatarUsuario nombre={contacto.nombre} tamano={88} className="mx-auto" />
        ) : (
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-bg text-3xl font-bold text-[#4f6bed]">
            {inicial}
          </div>
        )}

        <h2 className="mt-4 font-display text-[32px] leading-none tracking-tight text-fg">{contacto.nombre}</h2>
        {contacto.subtitulo && <p className="mt-1 text-base text-muted">{contacto.subtitulo}</p>}

        <div className="mt-7 flex flex-col gap-3">
          {telefonos.map((tel) => (
            <a
              key={tel}
              href={`tel:${tel.replace(/\s+/g, "")}`}
              className="flex items-center justify-center gap-3 rounded-2xl bg-fg px-4 py-4 text-xl font-bold tracking-wide text-bg transition hover:opacity-90 active:scale-[0.98]"
            >
              <Phone size={22} />
              {tel}
            </a>
          ))}

          {contacto.email && (
            <a
              href={`mailto:${contacto.email}`}
              className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-bg px-4 py-3 text-base text-fg transition hover:bg-bg"
            >
              <Mail size={18} />
              <span className="truncate">{contacto.email}</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
}