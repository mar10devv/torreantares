import { useEffect, useState } from "react";
import { Moon, Sun } from "../lib/iconos";

const TEMA_KEY = "torreantares_tema";

// Botón que alterna entre modo claro y oscuro. La clase "dark" vive en
// <html> (Layout.astro la aplica antes del primer render para evitar
// el parpadeo); acá solo la cambiamos y guardamos la preferencia.
export default function ThemeToggle({ className = "" }: { className?: string }) {
  const [oscuro, setOscuro] = useState(true);

  useEffect(() => {
    const root = document.documentElement;
    const sincronizar = () => setOscuro(root.classList.contains("dark"));
    sincronizar();
    // Puede haber más de un botón en pantalla (barra superior y menú
    // lateral): todos escuchan la clase de <html> y se mantienen iguales.
    const obs = new MutationObserver(sincronizar);
    obs.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  const alternar = () => {
    const root = document.documentElement;
    const siguiente = !oscuro;
    root.classList.add("theme-transition");
    root.classList.toggle("dark", siguiente);
    window.setTimeout(() => root.classList.remove("theme-transition"), 300);
    try {
      localStorage.setItem(TEMA_KEY, siguiente ? "dark" : "light");
    } catch {}
    setOscuro(siguiente);
  };

  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={oscuro ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      title={oscuro ? "Modo claro" : "Modo oscuro"}
      className={`flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-muted transition-colors hover:border-line-strong hover:text-fg ${className}`}
    >
      {oscuro ? <Sun size={16} strokeWidth={1.75} /> : <Moon size={16} strokeWidth={1.75} />}
    </button>
  );
}
