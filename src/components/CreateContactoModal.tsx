import { useState } from "react";
import { X, Check } from "../lib/iconos";
import type { Contacto, NuevoContactoData } from "./Contactos";

interface Usuario {
  nombre: string;
  cargo: string;
  gmail: string;
  telefono: string;
  contrasena: string;
}

interface CreateContactoModalProps {
  isOpen: boolean;
  onClose: () => void;
  usuario: Usuario;
  onCrear: (datos: NuevoContactoData) => void;
  /** Si viene, el modal precarga estos datos y pasa a modo edición. */
  contactoInicial?: Contacto | null;
}

const inputClass =
  "w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none transition placeholder:text-subtle focus:border-line-strong";
const labelClass = "mb-1 block text-xs font-medium text-muted";

const ESTADO_INICIAL = {
  nombre: "",
  apellido: "",
  apartamento: "",
  email: "",
  telefono: "",
};

export default function CreateContactoModal({
  isOpen,
  onClose,
  onCrear,
  contactoInicial,
}: CreateContactoModalProps) {
  const esEdicion = !!contactoInicial;

  const [form, setForm] = useState(() =>
    contactoInicial
      ? {
          nombre: contactoInicial.nombre,
          apellido: contactoInicial.apellido,
          apartamento: contactoInicial.apartamento ?? "",
          email: contactoInicial.email,
          telefono: contactoInicial.telefono,
        }
      : ESTADO_INICIAL
  );

  if (!isOpen) return null;

  const set = (campo: keyof typeof ESTADO_INICIAL, valor: string) =>
    setForm((prev) => ({ ...prev, [campo]: valor }));

  const handleClose = () => {
    setForm(ESTADO_INICIAL);
    onClose();
  };

  const handleSubmit = () => {
    const faltantes: string[] = [];
    if (!form.nombre.trim()) faltantes.push("Nombre");
    if (!form.apellido.trim()) faltantes.push("Apellido");
    if (!form.email.trim()) faltantes.push("Email");
    if (!form.telefono.trim()) faltantes.push("Teléfono");

    if (faltantes.length > 0) {
      window.alert(`Faltan completar los siguientes datos obligatorios:\n\n${faltantes.join("\n")}`);
      return;
    }

    const datos: NuevoContactoData = {
      nombre: form.nombre.trim(),
      apellido: form.apellido.trim(),
      apartamento: form.apartamento.trim() || undefined,
      email: form.email.trim(),
      telefono: form.telefono.trim(),
    };

    onCrear(datos);
    setForm(ESTADO_INICIAL);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 "
      onClick={handleClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-lift sm:p-8"
      >
        <div className="mb-6 flex items-start justify-between">
          <h2 className="font-display text-[32px] leading-none tracking-tight text-fg">{esEdicion ? "Editar contacto" : "Nuevo contacto"}</h2>
          <button onClick={handleClose} className="rounded-full p-2 transition hover:bg-bg">
            <X className="text-fg" size={20} />
          </button>
        </div>

        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Nombre</label>
              <input
                autoFocus
                type="text"
                value={form.nombre}
                onChange={(e) => set("nombre", e.target.value)}
                placeholder="Nombre"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Apellido</label>
              <input
                type="text"
                value={form.apellido}
                onChange={(e) => set("apellido", e.target.value)}
                placeholder="Apellido"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>
              Apartamento <span className="text-subtle">· opcional</span>
            </label>
            <input
              type="text"
              value={form.apartamento}
              onChange={(e) => set("apartamento", e.target.value)}
              placeholder="N.º de depto"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
              placeholder="correo@ejemplo.com"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Teléfono</label>
            <input
              type="text"
              value={form.telefono}
              onChange={(e) => set("telefono", e.target.value)}
              placeholder="09X XXX XXX"
              className={inputClass}
            />
          </div>

          <div className="mt-2 flex gap-2">
            <button
              onClick={handleClose}
              className="flex-1 rounded-lg border border-line px-3 py-2.5 text-sm text-fg transition hover:bg-bg"
            >
              Cancelar
            </button>
            <button
              onClick={handleSubmit}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-fg px-3 py-2.5 text-sm font-semibold text-bg transition hover:opacity-90"
            >
              <Check size={16} />
              {esEdicion ? "Guardar cambios" : "Guardar contacto"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}