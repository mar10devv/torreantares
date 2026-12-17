import { createContext, useContext } from "react";
import { colorParaNombre } from "../lib/modulos";

// Toda imagen que se agregue en src/assets/avatares aparece sola en la
// galería. En Firestore se guarda el nombre del archivo sin extensión (ej:
// "avatar-07"): si se renombra o borra un archivo, quien lo usaba vuelve a
// ver su inicial.
const archivos = import.meta.glob<string>("../assets/avatares/*.{webp,png,jpg,jpeg}", {
  eager: true,
  query: "?url",
  import: "default",
});

export const AVATARES: { id: string; url: string }[] = Object.entries(archivos)
  .map(([ruta, url]) => ({ id: ruta.split("/").pop()!.replace(/\.[^.]+$/, ""), url }))
  .sort((a, b) => a.id.localeCompare(b.id));

const URL_POR_ID = new Map(AVATARES.map((a) => [a.id, a.url]));

// Descarga la galería de fondo, así al abrir "Editar perfil" ya está lista.
// Se guardan las referencias para que el navegador no descarte las imágenes.
const precargadas: HTMLImageElement[] = [];
export function precargarAvatares() {
  if (precargadas.length > 0) return;
  for (const { url } of AVATARES) {
    const img = new Image();
    img.src = url;
    precargadas.push(img);
  }
}

// Avatar elegido por cada usuario, por nombre: las notas y comentarios solo
// guardan el nombre del autor. Lo provee Home con la lista de usuarios.
export const AvataresContext = createContext<Record<string, string>>({});

// Avatar + nombre en una línea, para mostrar quién registró algo.
export function AutorConAvatar({ nombre, tamano = 22 }: { nombre?: string; tamano?: number }) {
  if (!nombre) return <span>—</span>;
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-2 align-middle">
      <AvatarUsuario nombre={nombre} tamano={tamano} />
      <span className="truncate font-medium text-fg">{nombre}</span>
    </span>
  );
}

// Avatar redondo de un usuario: la imagen que eligió o, si no eligió
// ninguna, su inicial sobre su color.
export default function AvatarUsuario({
  nombre,
  tamano,
  avatar,
  sombra = false,
  className = "",
}: {
  nombre: string;
  tamano: number;
  /** Fuerza un avatar puntual (vista previa). Si no se pasa, usa el guardado. */
  avatar?: string;
  sombra?: boolean;
  className?: string;
}) {
  const guardados = useContext(AvataresContext);
  const url = URL_POR_ID.get(avatar ?? guardados[nombre] ?? "");
  const color = colorParaNombre(nombre);

  if (url) {
    return (
      <img
        src={url}
        alt=""
        draggable={false}
        className={`shrink-0 rounded-full object-cover ${className}`}
        style={{
          width: tamano,
          height: tamano,
          boxShadow: sombra ? "0 10px 24px -10px rgba(0,0,0,0.45)" : undefined,
        }}
      />
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full font-display leading-none text-white ${className}`}
      style={{
        width: tamano,
        height: tamano,
        fontSize: tamano * 0.5,
        backgroundColor: color,
        boxShadow: sombra ? `0 10px 24px -10px ${color}` : undefined,
      }}
    >
      {nombre.trim().charAt(0).toUpperCase() || "?"}
    </div>
  );
}
