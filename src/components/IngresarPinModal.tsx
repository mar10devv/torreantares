import { useState, useEffect, useRef } from "react";
import { X, Lock } from "../lib/iconos";

interface Usuario {
  nombre: string;
  cargo: string;
  gmail: string;
  telefono: string;
  contrasena: string;
}

interface IngresarPinModalProps {
  /** Usuario que está intentando iniciar sesión. null = modal cerrado. */
  usuario: Usuario | null;
  onClose: () => void;
  /** Se llama solo cuando el PIN ingresado coincide con el del usuario. */
  onCoincide: (usuario: Usuario) => void;
}

export default function IngresarPinModal({ usuario, onClose, onCoincide }: IngresarPinModalProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Cada vez que se abre para un usuario nuevo, arranca limpio y enfoca el input.
  useEffect(() => {
    if (usuario) {
      setPin("");
      setError(false);
      const t = setTimeout(() => inputRef.current?.focus(), 50);
      return () => clearTimeout(t);
    }
  }, [usuario]);

  if (!usuario) return null;

  const handleChange = (valor: string) => {
    const soloNumeros = valor.replace(/\D/g, "").slice(0, 4);
    setPin(soloNumeros);
    setError(false);

    // Se verifica solo, apenas se completan los 4 dígitos (no hace falta botón).
    if (soloNumeros.length === 4) {
      if (soloNumeros === usuario.contrasena) {
        onCoincide(usuario);
      } else {
        setError(true);
      }
    }
  };

  const handleClose = () => {
    setPin("");
    setError(false);
    onClose();
  };

  const color = ["#4f6bed", "#2f9e7a", "#d9743a", "#b05cc9", "#2a9bb5", "#6a5fd6"][
    usuario.nombre.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0) % 6
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4"
      onClick={handleClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-xs rounded-2xl border border-line bg-surface p-8 text-center shadow-soft"
      >
        <button
          onClick={handleClose}
          aria-label="Cerrar"
          className="absolute right-3 top-3 rounded-full p-1.5 text-subtle transition hover:bg-bg hover:text-fg"
        >
          <X size={16} strokeWidth={1.75} />
        </button>

        <div
          className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full font-display text-[28px] leading-none text-white"
          style={{ backgroundColor: color }}
        >
          {usuario.nombre.trim().charAt(0).toUpperCase()}
        </div>

        <h2 className="text-base font-medium tracking-tight text-fg">{usuario.nombre}</h2>
        <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-muted">
          <Lock size={12} strokeWidth={1.75} /> Ingresá tu PIN
        </p>

        <input
          ref={inputRef}
          type="password"
          inputMode="numeric"
          autoComplete="off"
          value={pin}
          onChange={(e) => handleChange(e.target.value)}
          maxLength={4}
          className={`mt-6 w-full rounded-xl border bg-bg px-4 py-3.5 text-center text-2xl tracking-[0.6em] text-fg outline-none transition placeholder:text-subtle ${
            error ? "border-danger" : "border-line focus:border-line-strong"
          }`}
          placeholder="••••"
        />

        {error && <p className="mt-3 text-xs text-danger">PIN incorrecto, intentá de nuevo.</p>}
      </div>
    </div>
  );
}
