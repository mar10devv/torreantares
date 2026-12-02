import { useEffect, useState } from "react";
import { X, ArrowRight } from "../lib/iconos";
import { MODULOS, COLOR_HEX, tinte } from "../lib/modulos";
import type { Notificacion, TipoNotificacion } from "../lib/resumen";

// Avisos del Dashboard con estilo de chat: cada aviso "llega" como un
// mensaje — primero aparece la burbuja de "escribiendo…" con los tres
// puntitos y después se convierte en el mensaje. Si hay varios, llegan
// de a uno. Todas las animaciones usan solo transform/opacity (baratas
// incluso en la PC de trabajo) y se desactivan con "reducir movimiento".

const ETIQUETA_TIPO: Record<TipoNotificacion, { texto: string; color: string }> = {
  vence_hoy: { texto: "Vence hoy", color: "#d19a12" },
  vencida: { texto: "Vencida", color: "#dc4a4a" },
  parrillero_impago: { texto: "Impago", color: "#e0702e" },
};

const MS_ESCRIBIENDO = 1100; // cuánto se ven los puntitos antes del mensaje
const MS_ENTRE_MENSAJES = 900; // separación entre la llegada de cada aviso
const MS_SALIDA = 260; // duración de la animación al descartar

type Fase = "esperando" | "escribiendo" | "mensaje" | "saliendo";

function Burbuja({
  notificacion,
  orden,
  onAbrir,
  onDescartar,
}: {
  notificacion: Notificacion;
  orden: number;
  onAbrir: () => void;
  onDescartar: () => void;
}) {
  const [fase, setFase] = useState<Fase>("esperando");

  const modulo = MODULOS.find((m) => m.nombre === notificacion.modulo);
  const colorModulo = modulo ? COLOR_HEX[modulo.color] : "#7a7a76";
  const Icon = modulo?.icon;
  const etiqueta = ETIQUETA_TIPO[notificacion.tipo];

  useEffect(() => {
    const inicio = 400 + orden * (MS_ESCRIBIENDO + MS_ENTRE_MENSAJES);
    const t1 = setTimeout(() => setFase("escribiendo"), inicio);
    const t2 = setTimeout(() => setFase("mensaje"), inicio + MS_ESCRIBIENDO);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const descartar = () => {
    setFase("saliendo");
    setTimeout(onDescartar, MS_SALIDA);
  };

  if (fase === "esperando") return null;

  return (
    <div
      className={`group flex flex-row-reverse items-end gap-2.5 ${fase === "saliendo" ? "burbuja-salir" : ""}`}
    >
      {/* Avatar del "remitente": el módulo que manda el aviso */}
      <div
        className="burbuja-avatar relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface shadow-soft"
        style={{ color: colorModulo }}
      >
        {Icon && <Icon size={16} strokeWidth={1.75} />}
        <span
          className="absolute -bottom-0.5 -left-0.5 h-3 w-3 rounded-full border-2 border-bg"
          style={{ backgroundColor: etiqueta.color }}
        />
      </div>

      {fase === "escribiendo" ? (
        <div className="burbuja-entrar origen-derecha flex h-10 items-center gap-1 rounded-[18px] rounded-br-[6px] border border-line bg-surface px-4 shadow-lift">
          <span className="punto-escribiendo" />
          <span className="punto-escribiendo" style={{ animationDelay: "0.15s" }} />
          <span className="punto-escribiendo" style={{ animationDelay: "0.3s" }} />
        </div>
      ) : (
        <div className="burbuja-entrar origen-derecha relative w-[340px]">
          <div className="mb-1 flex items-center justify-end gap-1.5 pr-1 text-[11px] text-muted">
            <span className="font-medium text-fg">{notificacion.modulo}</span>
            <span>·</span>
            <span>ahora</span>
          </div>

          {/* Adentro de la burbuja el texto va alineado a la izquierda, como en
              cualquier chat: solo la burbuja está del lado derecho. */}
          <div className="relative rounded-[18px] rounded-br-[6px] border border-line bg-surface px-4 pb-3.5 pt-3.5 text-left shadow-lift transition-transform duration-200 ease-out group-hover:-translate-y-0.5">
            <button
              onClick={descartar}
              aria-label="Descartar aviso"
              className="absolute -left-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-surface text-muted opacity-0 shadow-soft transition hover:text-fg group-hover:opacity-100"
            >
              <X size={12} strokeWidth={2} />
            </button>

            <span
              className="mb-2 inline-block rounded-full px-2 py-0.5 text-[10px] font-medium"
              style={{ backgroundColor: tinte(etiqueta.color, 0.14), color: etiqueta.color }}
            >
              {etiqueta.texto}
            </span>
            <p className="text-[14px] leading-relaxed text-fg">{notificacion.mensaje}</p>

            <button
              onClick={onAbrir}
              className="mt-3 flex items-center gap-1 text-xs font-medium transition-[gap] hover:gap-1.5"
              style={{ color: colorModulo }}
            >
              Ir a {notificacion.modulo}
              <ArrowRight size={12} strokeWidth={2} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function NotificacionesChat({
  notificaciones,
  onAbrir,
  onDescartar,
}: {
  notificaciones: Notificacion[];
  onAbrir: (n: Notificacion) => void;
  onDescartar: (n: Notificacion) => void;
}) {
  if (notificaciones.length === 0) return null;

  return (
    // Abajo a la derecha. Cada aviso va "espejado": el avatar del módulo
    // a la derecha y la burbuja (con su esquina en punta) saliendo hacia
    // la izquierda, con el texto alineado a la derecha.
    <div className="fixed bottom-6 right-6 z-40 flex flex-col items-end gap-4">
      {notificaciones.map((n, i) => (
        <Burbuja
          key={n.id}
          notificacion={n}
          orden={i}
          onAbrir={() => onAbrir(n)}
          onDescartar={() => onDescartar(n)}
        />
      ))}
    </div>
  );
}
