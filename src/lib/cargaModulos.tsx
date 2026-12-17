import { Component, lazy, type ComponentType, type ReactNode } from "react";

// Cada deploy en Netlify cambia el nombre de los archivos de las secciones y
// borra los anteriores. Si la app quedó abierta desde antes del deploy, al
// entrar a una sección pide un archivo que ya no existe (404), y sin este
// manejo React desmontaba todo: pantalla en negro, sin barra lateral.

const RECARGA_KEY = "torreantares_recarga_version";
const ESPERA_ENTRE_RECARGAS_MS = 30_000;

// Recarga para traer la versión nueva (la sesión está en sessionStorage y la
// sección en la URL, así que se vuelve al mismo lugar). Devuelve false si ya
// se recargó recién: ahí el problema es otro (ej: sin internet) y no hay que
// quedar recargando en bucle.
function recargarPorVersionNueva(): boolean {
  try {
    const ultima = Number(sessionStorage.getItem(RECARGA_KEY) ?? 0);
    if (!navigator.onLine || Date.now() - ultima < ESPERA_ENTRE_RECARGAS_MS) return false;
    sessionStorage.setItem(RECARGA_KEY, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

// Igual que React.lazy, pero si el archivo de la sección ya no existe recarga
// la app en vez de romperse.
export function lazySeccion<P extends object>(importar: () => Promise<{ default: ComponentType<P> }>) {
  return lazy(() =>
    importar().catch((err) => {
      console.error("No se pudo descargar la sección:", err);
      // Mientras la página se recarga, la promesa queda pendiente: sigue el loader.
      if (recargarPorVersionNueva()) return new Promise<never>(() => {});
      throw err;
    })
  );
}

interface LimiteErrorProps {
  children: ReactNode;
  /** Se llama al fallar (ej: para ocultar el loader, que si no taparía el aviso). */
  onError?: () => void;
}

// Si una sección falla, muestra un aviso en su lugar y el resto de la app
// (barra lateral incluida) sigue funcionando. Usar con key={vista} para que
// el error se limpie al cambiar de sección.
export class LimiteError extends Component<LimiteErrorProps, { fallo: boolean }> {
  state = { fallo: false };

  static getDerivedStateFromError() {
    return { fallo: true };
  }

  componentDidCatch(err: unknown) {
    console.error("Error en la sección:", err);
    this.props.onError?.();
  }

  render() {
    if (!this.state.fallo) return this.props.children;
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-bg px-6 text-center text-fg">
        <div className="aparecer max-w-sm rounded-3xl border border-line bg-surface p-8 shadow-lift">
          <h1 className="font-display text-[32px] leading-none tracking-tight">No se pudo abrir</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Esta sección no cargó. Revisá la conexión a internet y recargá la app.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-6 rounded-full bg-fg px-5 py-2.5 text-sm font-medium text-bg transition-opacity hover:opacity-90"
          >
            Recargar
          </button>
        </div>
      </main>
    );
  }
}
