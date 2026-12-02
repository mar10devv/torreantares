import { useState, useEffect } from "react";
import { ArrowLeft, Beef, ShieldAlert, Receipt, ChevronRight } from "../lib/iconos";
import Penalizaciones from "./Penalizaciones";
import CobrarParrilleros from "./CobrarParrilleros";
import Facturas from "./Facturas";
import { tinte } from "../lib/modulos";

interface Usuario {
  nombre: string;
  cargo: string;
  gmail: string;
  telefono: string;
  contrasena: string;
}

interface AdministracionProps {
  usuario: Usuario;
  onVolver: () => void;
  onListo?: () => void;
}

// 🔽 Acá se van sumando más secciones a medida que las armemos
// (ej: "Reportes", "Configuración", etc.)
const secciones: { nombre: string; descripcion: string; icon: typeof Beef; color: string }[] = [
  { nombre: "Cobrar Parrilleros", descripcion: "Retirar el dinero cobrado en recepción", icon: Beef, color: "#e0702e" },
  { nombre: "Penalizaciones", descripcion: "Multas por depto y su pago", icon: ShieldAlert, color: "#dc4a4a" },
  { nombre: "Facturas", descripcion: "Comprobantes generados automáticamente", icon: Receipt, color: "#4f6bed" },
];

export default function Administracion({ usuario, onVolver, onListo }: AdministracionProps) {
  const [subvista, setSubvista] = useState<"menu" | "cobrar-parrilleros" | "penalizaciones" | "facturas">("menu");
  const [modalCobrarAbierto, setModalCobrarAbierto] = useState(false);

  useEffect(() => {
    // --------------------------------------------------------------------
    // ACCESO RESTRINGIDO A ADMINISTRADORES — comentado por ahora.
    // Todavía no se definieron los roles/permisos, así que cualquier
    // usuario puede entrar. Cuando estén definidos, descomentar esto:
    //
    //   if (usuario.cargo !== "Administrador") {
    //     onVolver();
    //     return;
    //   }
    // --------------------------------------------------------------------

    // El Administración no tiene fetch propio todavía: avisamos que
    // ya está listo apenas se monta, para cerrar el loader.
    onListo?.();
  }, []);

  const handleAbrirSeccion = (nombre: string) => {
    if (nombre === "Penalizaciones") {
      setSubvista("penalizaciones");
    } else if (nombre === "Cobrar Parrilleros") {
      setModalCobrarAbierto(true);
    } else if (nombre === "Facturas") {
      setSubvista("facturas");
    } else {
      console.log(`Sección "${nombre}" todavía no implementada`);
    }
  };

  // Navegación interna (menú <-> secciones): no dispara el loader global,
  // mismo criterio que usamos en Notas para el cambio de mes — es instantáneo,
  // no una consulta real.
  if (subvista === "penalizaciones") {
    return <Penalizaciones usuario={usuario} onVolver={() => setSubvista("menu")} />;
  }

  if (subvista === "facturas") {
    return <Facturas usuario={usuario} onVolver={() => setSubvista("menu")} />;
  }

  return (
    <main className="flex min-h-screen flex-col items-center bg-bg px-6 pb-24 pt-12 text-fg">
      <div className="w-full max-w-3xl">
        <header className="aparecer">
          <button
            onClick={onVolver}
            className="mb-3 flex items-center gap-1.5 text-[13px] text-muted transition hover:text-fg"
          >
            <ArrowLeft size={14} strokeWidth={1.75} />
            Inicio
          </button>
          <h1 className="font-display text-5xl leading-none tracking-tight">Administración</h1>
          <p className="mt-2 text-sm text-muted">Contabilidad y control del dinero que pasa por recepción.</p>
        </header>

        {/* Secciones: mismas cards que el Dashboard (el ícono se "enciende"
            con su color al pasar el mouse — ver .tarjeta-color en global.css) */}
        <div className="mt-10 grid grid-cols-3 gap-5">
          {secciones.map(({ nombre, descripcion, icon: Icon, color }, i) => (
            <button
              key={nombre}
              onClick={() => handleAbrirSeccion(nombre)}
              className="aparecer tarjeta-color group flex flex-col items-start gap-6 rounded-3xl border border-line bg-surface p-6 text-left transition-[transform,border-color] duration-200 ease-out will-change-transform hover:-translate-y-1 hover:border-line-strong"
              style={
                {
                  "--delay": `${80 + i * 50}ms`,
                  "--c": color,
                  "--c-soft": tinte(color, 0.13),
                  "--c-glow": tinte(color, 0.4),
                } as React.CSSProperties
              }
            >
              <div className="icono-modulo flex h-12 w-12 items-center justify-center rounded-2xl transition-[background-color,color,transform] duration-200 ease-out group-hover:scale-105">
                <Icon size={22} strokeWidth={1.6} />
              </div>
              <div className="w-full">
                <p className="flex items-center justify-between text-[16px] font-medium tracking-tight">
                  {nombre}
                  <ChevronRight
                    size={16}
                    strokeWidth={1.75}
                    className="text-subtle transition-transform duration-200 group-hover:translate-x-0.5"
                  />
                </p>
                <p className="mt-1 text-[13px] leading-snug text-muted">{descripcion}</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      <CobrarParrilleros
        isOpen={modalCobrarAbierto}
        onClose={() => setModalCobrarAbierto(false)}
        usuario={usuario}
      />
    </main>
  );
}
