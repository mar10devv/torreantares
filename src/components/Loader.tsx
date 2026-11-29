import { useEffect, useState } from "react";

interface LoaderProps {
  visible: boolean;
  mensaje?: string;
}

// Los tres "brazos" del logo de Torre Antares (mismo trazado que el logo).
const BRAZOS = [
  "M597.00,839.60 L597.00,623.20 L590.30,618.90 C571.40,606.90 432.00,513.80 386.50,483.00 C357.90,463.60 319.40,437.60 301.00,425.20 C282.60,412.80 262.60,399.30 256.60,395.20 L245.70,387.80 L200.40,433.10 L155.10,478.40 L171.60,487.20 C215.40,510.60 263.40,543.10 302.00,575.40 C318.50,589.20 354.50,624.60 367.10,639.50 C393.60,670.70 412.70,699.30 429.30,732.50 C445.70,765.40 455.00,790.80 464.00,827.20 C480.10,892.30 482.10,973.40 469.40,1051.80 L468.70,1056.00 L532.90,1056.00 L597.00,1056.00 L597.00,839.60 Z",
  "M785.60,1051.30 C780.50,1015.60 779.00,997.50 778.30,962.50 C777.50,919.90 780.00,885.00 786.10,853.30 C809.90,728.50 876.80,629.60 996.00,543.00 C1023.50,522.90 1066.80,496.10 1091.00,484.00 C1095.70,481.70 1099.70,479.60 1100.00,479.30 C1100.50,478.80 1010.80,389.00 1009.70,389.00 C1009.00,389.00 993.10,399.60 878.20,477.40 C788.30,538.20 678.40,611.10 661.30,621.30 L658.00,623.20 L658.00,839.60 L658.00,1056.00 L722.10,1056.00 L786.30,1056.00 L785.60,1051.30 Z",
  "M650.30,559.30 C727.20,508.20 842.00,428.30 902.50,383.70 C939.00,356.80 968.00,334.60 968.00,333.50 C968.00,332.90 949.10,313.60 926.00,290.50 L883.90,248.50 L881.70,251.50 C864.90,274.20 830.50,307.90 802.60,328.70 C757.90,362.10 712.40,382.10 664.00,389.70 C647.70,392.20 610.20,392.20 593.50,389.60 C563.90,385.10 536.60,376.20 507.00,361.40 C462.30,339.00 419.70,304.90 382.30,261.30 C376.50,254.50 371.50,249.00 371.10,249.00 C370.30,249.00 287.00,332.30 287.00,333.20 C287.00,334.60 365.80,392.60 425.50,435.10 C497.20,486.20 624.50,573.80 627.30,573.90 C627.80,574.00 638.10,567.40 650.30,559.30 Z",
];

function Marca({ brazos, className }: { brazos: number[]; className?: string }) {
  return (
    <svg viewBox="0 0 1254 1254" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <g transform="translate(0,1254) scale(1,-1)">
        {brazos.map((i) => (
          <path key={i} d={BRAZOS[i]} />
        ))}
      </g>
    </svg>
  );
}

// Loader de pantalla completa.
//
// Por qué ahora va fluido (60 fps): la versión anterior animaba `fill` y
// `filter: drop-shadow` dentro del SVG, y encima tenía un backdrop-blur
// fuerte detrás. Esas propiedades obligan al navegador a volver a PINTAR
// en cada cuadro (en la CPU), y en la PC de recepción eso se veía a
// tirones. Ahora cada brazo encendido es su propia capa (un SVG aparte,
// con el brillo ya dibujado una sola vez) y solo se anima su `opacity`;
// el "respirar" del logo, el anillo que gira y la barrita usan solo
// `transform`. Opacity y transform las resuelve la placa de video sin
// repintar nada, por eso se mantienen a 60 fps.
export default function Loader({ visible, mensaje = "Cargando…" }: LoaderProps) {
  const [render, setRender] = useState(visible);
  const [saliendo, setSaliendo] = useState(false);

  useEffect(() => {
    if (visible) {
      setRender(true);
      setSaliendo(false);
      return;
    }

    if (render) {
      setSaliendo(true);
      const timeout = setTimeout(() => {
        setRender(false);
        setSaliendo(false);
      }, 350);
      return () => clearTimeout(timeout);
    }
  }, [visible, render]);

  if (!render) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`loader-fondo fixed inset-0 z-[100] flex flex-col items-center justify-center gap-7 transition-opacity duration-300 ${
        saliendo ? "opacity-0" : "opacity-100"
      }`}
    >
      <div className={`loader-entrada relative h-28 w-28 ${saliendo ? "loader-salida" : ""}`}>
        {/* Anillo que gira alrededor del logo */}
        <svg viewBox="0 0 120 120" className="loader-orbita absolute -inset-5 h-[152px] w-[152px]" aria-hidden="true">
          <circle cx="60" cy="60" r="56" fill="none" stroke="var(--line)" strokeWidth="1.5" />
          <circle
            cx="60"
            cy="60"
            r="56"
            fill="none"
            stroke="var(--fg)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray="70 282"
          />
        </svg>

        {/* El logo respira (escala) */}
        <div className="loader-respira absolute inset-0">
          {/* Base: los tres brazos apagados */}
          <Marca brazos={[0, 1, 2]} className="loader-base absolute inset-0 h-full w-full" />
          {/* Cada brazo encendido es una capa propia que solo cambia de opacidad */}
          {[0, 1, 2].map((i) => (
            // escalonado: izquierda → derecha → abajo
            <div key={i} className="loader-brazo absolute inset-0" style={{ animationDelay: `${i * 0.3}s` }}>
              <Marca brazos={[i]} className="h-full w-full" />
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col items-center gap-3">
        <p className="loader-texto text-[13px] font-medium tracking-wide text-muted">{mensaje}</p>
        {/* Barrita indeterminada */}
        <div className="h-[3px] w-36 overflow-hidden rounded-full bg-line">
          <div className="loader-barra h-full w-1/3 rounded-full bg-fg" />
        </div>
      </div>
    </div>
  );
}
