import { useState, useRef, useEffect } from "react";
import { MoreHorizontal, ArrowRight, Pencil, Trash2 } from "../lib/iconos";

interface Usuario {
  nombre: string;
  cargo: string;
  gmail: string;
  telefono: string;
  contrasena: string;
}

interface UserCardProps {
  usuario: Usuario;
  onEdit: () => void;
  onDelete: () => void;
  onLogin: () => void;
}

// Cada usuario tiene un color de avatar fijo (según su nombre). Son hex
// planos usados vía style inline — nada de from-/to- ni "/opacidad" de
// Tailwind, que generan color-mix() y Chrome 109 (PC de trabajo) los
// descarta. Tonos apagados para que funcionen igual en claro y oscuro.
const COLORES_AVATAR = ["#4f6bed", "#2f9e7a", "#d9743a", "#b05cc9", "#2a9bb5", "#6a5fd6"];

function colorParaNombre(nombre: string): string {
  const hash = nombre.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return COLORES_AVATAR[hash % COLORES_AVATAR.length];
}

export default function UserCard({ usuario, onEdit, onDelete, onLogin }: UserCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const inicial = usuario.nombre.trim().charAt(0).toUpperCase();
  const color = colorParaNombre(usuario.nombre);

  return (
    <div
      onClick={onLogin}
      className="group relative flex h-52 w-44 cursor-pointer flex-col items-center justify-center gap-4 rounded-3xl border border-line bg-surface px-4 shadow-soft transition-[transform,box-shadow,border-color] duration-200 ease-out will-change-transform hover:-translate-y-1 hover:border-line-strong hover:shadow-lift"
    >
        <button
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((prev) => !prev);
          }}
          aria-label="Opciones de usuario"
          className={`absolute right-2 top-2 rounded-full p-1.5 text-subtle transition hover:bg-bg hover:text-fg ${
            menuOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus:opacity-100"
          }`}
        >
          <MoreHorizontal size={16} strokeWidth={1.75} />
        </button>

        {menuOpen && (
          <div
            ref={menuRef}
            onClick={(e) => e.stopPropagation()}
            className="absolute right-2 top-10 z-20 w-40 overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-lift"
          >
            <button
              onClick={() => {
                setMenuOpen(false);
                onEdit();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-fg transition hover:bg-bg"
            >
              <Pencil size={14} strokeWidth={1.75} className="text-muted" />
              Editar
            </button>
            <button
              onClick={() => {
                setMenuOpen(false);
                onDelete();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-danger transition hover:bg-bg"
            >
              <Trash2 size={14} strokeWidth={1.75} />
              Eliminar
            </button>
          </div>
        )}

        <div
          className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-full font-display text-[36px] leading-none text-white transition-transform duration-200 ease-out group-hover:scale-105"
          style={{ backgroundColor: color, boxShadow: `0 10px 24px -10px ${color}` }}
        >
          {inicial}
        </div>

        <div className="flex flex-col items-center gap-0.5 text-center">
          <span className="text-[15px] font-medium leading-tight tracking-tight text-fg">
            {usuario.nombre}
          </span>
          {usuario.cargo && <span className="text-xs text-muted">{usuario.cargo}</span>}
        </div>

        <span className="absolute bottom-3 flex items-center gap-1 text-[11px] font-medium text-muted opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          Entrar <ArrowRight size={12} strokeWidth={1.75} />
        </span>
    </div>
  );
}
