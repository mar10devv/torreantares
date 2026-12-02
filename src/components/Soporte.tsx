import {
  ArrowLeft,
  StickyNote,
  Beef,
  DoorOpen,
  Home,
  Car,
  Zap,
  Users,
  Settings,
  Database,
  Code2,
  Tag,
} from "../lib/iconos";
import logo from "../assets/logo.png";
import { COLOR_HEX, tinte } from "../lib/modulos";
interface SoporteProps {
  onVolver: () => void;
}

// Mismos colores que el Dashboard y el menú lateral para cada módulo.
type ColorModulo = keyof typeof COLOR_HEX;

interface SeccionModulo {
  nombre: string;
  icon: typeof StickyNote;
  color: ColorModulo;
  descripcion: string;
}

// Descripción funcional de cada módulo del sistema, pensada para que
// cualquier empleado nuevo entienda de un vistazo qué hace cada sección
// y por qué existe, sin necesidad de que se lo expliquen de palabra.
const MODULOS_INFO: SeccionModulo[] = [
  {
    nombre: "Notas",
    icon: StickyNote,
    color: "blue",
    descripcion:
      "Cumple la función del libro de actas tradicional: permite dejar asentados los sucesos importantes de recepción y administración. Incorpora un buscador que localiza cualquier nota por depto o palabra clave, sin importar la antigüedad de la publicación, evitando así la pérdida de información que suele ocurrir con el registro en papel.",
  },
  {
    nombre: "Parrilleros",
    icon: Beef,
    color: "orange",
    descripcion:
      "Genera una planilla mensual para la reserva de los espacios de parrillero, tanto internos como externos. Cada reserva queda asociada al depto correspondiente y a un estado de pago —pagado o pendiente—, que debe actualizarse en cuanto se recibe el pago, de forma que administración cuente siempre con un registro contable preciso.",
  },
  {
    nombre: "Ingresos",
    icon: DoorOpen,
    color: "emerald",
    descripcion:
      "Permite registrar el ingreso de inquilinos, inquilinos anuales, invitados y propietarios, nuevos o existentes. Al cargar cada ingreso se consulta si corresponde tomar el consumo de UTE y si el ingresante cuenta con vehículo, para que sus datos queden completos desde el primer momento.",
  },
  {
    nombre: "Propietarios/Inquilinos",
    icon: Home,
    color: "indigo",
    descripcion:
      "Concentra el registro de los residentes fijos del edificio: propietarios e inquilinos con contrato anual, manteniendo su información disponible de forma permanente más allá de estadías puntuales.",
  },
  {
    nombre: "Cocheras",
    icon: Car,
    color: "cyan",
    descripcion:
      "Guarda el registro de los vehículos pertenecientes a inquilinos y propietarios. Ante un choque, un reclamo por mal estacionamiento o cualquier inconveniente, permite identificar rápidamente al responsable a partir del número de matrícula.",
  },
  {
    nombre: "UTE",
    icon: Zap,
    color: "yellow",
    descripcion:
      "Facilita la localización del contador correspondiente a cada torre y depto a la hora de tomar la lectura de consumo, agilizando ese trámite durante el proceso de ingreso.",
  },
  {
    nombre: "Contactos",
    icon: Users,
    color: "fuchsia",
    descripcion:
      "Reúne los números de servicios de uso frecuente, como Cardiomóvil o Central de Informática, junto con los contactos de los empleados del sistema y de propietarios, inquilinos e invitados. Los contactos de residentes o visitantes temporales se eliminan al finalizar su estadía, conservándose únicamente los de propietarios e inquilinos anuales.",
  },
  {
    nombre: "Controles/Tag",
    icon: Tag,
    color: "red",
    descripcion:
      "Registra la venta de controles de portón y tags a cada depto, con su número de serie y su estado de pago. Cuando un control o tag queda pagado, el sistema genera la factura automáticamente.",
  },
  {
    nombre: "Administración",
    icon: Settings,
    color: "slate",
    descripcion:
      "Módulo de acceso restringido al personal de administración. Concentra la contabilidad del dinero que circula por recepción y un sistema de multas que deja constancia de los deptos que incumplen el reglamento, generando un historial de comportamiento documentado.",
  },
];

export default function Soporte({ onVolver }: SoporteProps) {
  return (
    <main className="flex min-h-screen flex-col items-center bg-bg px-6 pb-24 pt-12 text-fg">
      <div className="w-full max-w-3xl">
        {/* Encabezado */}
        <header className="aparecer">
          <button
            onClick={onVolver}
            className="mb-3 flex items-center gap-1.5 text-[13px] text-muted transition hover:text-fg"
          >
            <ArrowLeft size={14} strokeWidth={1.75} />
            Inicio
          </button>
          <h1 className="font-display text-5xl leading-none tracking-tight">Soporte</h1>
          <p className="mt-2 text-sm text-muted">Todo lo que necesitás saber sobre el sistema y cómo utilizarlo.</p>
        </header>

        {/* Propósito del sistema */}
        <section
          className="aparecer mt-10 rounded-3xl border border-line bg-surface p-7 shadow-soft"
          style={{ "--delay": "60ms" } as React.CSSProperties}
        >
          <div className="flex items-center gap-3">
            <img src={logo.src} alt="" className="h-8 w-8 object-contain invert dark:invert-0" />
            <h2 className="font-display text-3xl leading-none tracking-tight">¿Para qué sirve este sistema?</h2>
          </div>
          <p className="mt-5 text-[15px] leading-relaxed">
            Torre Antares es un sistema de gestión desarrollado para ordenar y optimizar el trabajo diario de la
            administración y recepción del edificio. Su respaldo es Firebase, la base de datos de Google, lo que
            garantiza que la información quede almacenada de forma segura y accesible en todo momento.
          </p>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">
            Cada empleado de recepción y administración cuenta con su propio usuario dentro del sistema, desde el cual
            puede consultar las notas publicadas por sus compañeros, los parrilleros alquilados y los ingresos
            registrados. Centralizar esta información reduce errores de facturación, evita el papeleo disperso y
            elimina el riesgo de perder notas o registros con el paso del tiempo.
          </p>
        </section>

        {/* Módulos */}
        <section className="mt-12">
          <p className="mb-4 text-[11px] font-medium uppercase tracking-[0.12em] text-subtle">Los módulos del sistema</p>
          <div className="grid grid-cols-2 gap-4">
            {MODULOS_INFO.map(({ nombre, icon: Icon, color, descripcion }, i) => {
              const hex = COLOR_HEX[color];
              return (
                <article
                  key={nombre}
                  className="aparecer tarjeta-color group flex flex-col gap-4 rounded-3xl border border-line bg-surface p-6 transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-line-strong"
                  style={
                    {
                      "--delay": `${100 + i * 40}ms`,
                      "--c": hex,
                      "--c-soft": tinte(hex, 0.13),
                      "--c-glow": tinte(hex, 0.35),
                    } as React.CSSProperties
                  }
                >
                  <div className="flex items-center gap-3">
                    <div className="icono-modulo flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-[background-color,color] duration-200">
                      <Icon size={19} strokeWidth={1.75} />
                    </div>
                    <p className="text-[16px] font-medium tracking-tight">{nombre}</p>
                  </div>
                  <p className="text-[14px] leading-relaxed text-muted">{descripcion}</p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Sobre el desarrollo */}
        <section
          className="aparecer mt-12 rounded-3xl border border-line bg-surface p-7 shadow-soft"
          style={{ "--delay": "200ms" } as React.CSSProperties}
        >
          <h2 className="font-display text-3xl leading-none tracking-tight">Desarrollo y respaldo técnico</h2>
          <div className="mt-6 grid grid-cols-2 gap-6">
            <div className="flex items-start gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-bg text-muted">
                <Code2 size={19} strokeWidth={1.75} />
              </div>
              <p className="text-[14px] leading-relaxed text-muted">
                Este sistema fue desarrollado por <span className="font-medium text-fg">iNovaTech</span>, empresa de
                desarrollo de software fundada por <span className="font-medium text-fg">Martín Martínez</span>,
                programador responsable del diseño y la implementación de esta aplicación.
              </p>
            </div>
            <div className="flex items-start gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-bg text-muted">
                <Database size={19} strokeWidth={1.75} />
              </div>
              <p className="text-[14px] leading-relaxed text-muted">
                La información del sistema se almacena y respalda mediante Firebase, la plataforma de base de datos de
                Google, asegurando estabilidad, disponibilidad y protección de los datos administrados por el edificio.
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
