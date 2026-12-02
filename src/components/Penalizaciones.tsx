import { useState, useEffect } from "react";
import { ArrowLeft, Plus, X, Check, AlertTriangle, History, ShieldAlert, Search } from "../lib/iconos";

interface Usuario {
  nombre: string;
  cargo: string;
  gmail: string;
  telefono: string;
  contrasena: string;
}

interface PenalizacionesProps {
  usuario: Usuario;
  onVolver: () => void;
}

interface Penalizacion {
  id: string;
  apartamento: string;
  motivo: string;
  fecha: string; // ISO
  autor: string;
  cicloCerrado: boolean; // true = ya se pagó la multa que incluía esta penalización
  multaId?: string; // agrupa las penalizaciones que formaron parte de la misma multa pagada
  fechaPago?: string; // ISO, cuándo se registró el pago de esa multa
  autorPago?: string; // quién registró el pago
}

const STORAGE_KEY = "torreantares_penalizaciones";

function generarId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function formatearFecha(iso: string) {
  return new Date(iso).toLocaleString("es-UY", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface GrupoDepto {
  apartamento: string;
  activas: Penalizacion[];
  historial: Penalizacion[]; // todas (activas + cerradas), más recientes primero
}

interface MultaPagada {
  multaId: string;
  apartamento: string;
  fecha: string; // fecha de pago
  autor: string; // quien registró el pago
  penalizaciones: Penalizacion[]; // las que formaron parte de esta multa
}

export default function Penalizaciones({ usuario, onVolver }: PenalizacionesProps) {
  const [penalizaciones, setPenalizaciones] = useState<Penalizacion[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const guardado = localStorage.getItem(STORAGE_KEY);
      return guardado ? JSON.parse(guardado) : [];
    } catch {
      return [];
    }
  });

  const [modalNuevaAbierto, setModalNuevaAbierto] = useState(false);
  const [penalizacionSeleccionada, setPenalizacionSeleccionada] = useState<Penalizacion | null>(null);
  const [historialesAbiertos, setHistorialesAbiertos] = useState<Set<string>>(new Set());
  const [busqueda, setBusqueda] = useState("");
  const [deptoAConfirmarPago, setDeptoAConfirmarPago] = useState<string | null>(null);
  const [tab, setTab] = useState<"activas" | "multas">("activas");

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(penalizaciones));
  }, [penalizaciones]);

  // Agrupa por depto: activas (cuentan para los 3 círculos) e historial completo.
  const grupos: GrupoDepto[] = (() => {
    const mapa = new Map<string, Penalizacion[]>();
    penalizaciones.forEach((p) => {
      const lista = mapa.get(p.apartamento) ?? [];
      lista.push(p);
      mapa.set(p.apartamento, lista);
    });

    const resultado: GrupoDepto[] = [];
    mapa.forEach((lista, apartamento) => {
      const historial = [...lista].sort(
        (a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime()
      );
      const activas = lista
        .filter((p) => !p.cicloCerrado)
        .sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());
      resultado.push({ apartamento, activas, historial });
    });

    // Los que deben multa (o están más cerca) primero, y dentro de eso, actividad más reciente
    const ordenados = resultado.sort((a, b) => {
      if (b.activas.length !== a.activas.length) return b.activas.length - a.activas.length;
      return new Date(b.historial[0].fecha).getTime() - new Date(a.historial[0].fecha).getTime();
    });

    // Pestaña "Activas": solo deptos con al menos 1 penalización activa ahora mismo.
    const activos = ordenados.filter((g) => g.activas.length > 0);

    if (!busqueda.trim()) return activos;
    return activos.filter((g) => g.apartamento.includes(busqueda.trim()));
  })();

  // Pestaña "Multas realizadas": una card por CADA pago de multa (agrupado por multaId),
  // no por depto. Si un depto pagó dos veces, aparecen dos cards separadas, cada una
  // con las 3 penalizaciones (y motivos) que la originaron.
  const multas: MultaPagada[] = (() => {
    const mapa = new Map<string, Penalizacion[]>();
    penalizaciones.forEach((p) => {
      if (!p.multaId) return;
      const lista = mapa.get(p.multaId) ?? [];
      lista.push(p);
      mapa.set(p.multaId, lista);
    });

    const resultado: MultaPagada[] = [];
    mapa.forEach((lista, multaId) => {
      const primero = lista[0];
      resultado.push({
        multaId,
        apartamento: primero.apartamento,
        fecha: primero.fechaPago ?? primero.fecha,
        autor: primero.autorPago ?? primero.autor,
        penalizaciones: [...lista].sort(
          (a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime()
        ),
      });
    });

    const ordenado = resultado.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

    if (!busqueda.trim()) return ordenado;
    return ordenado.filter((m) => m.apartamento.includes(busqueda.trim()));
  })();

  const handleCrearPenalizacion = (apartamento: string, motivo: string) => {
    const activasActuales = penalizaciones.filter(
      (p) => p.apartamento === apartamento && !p.cicloCerrado
    );

    if (activasActuales.length >= 3) {
      window.alert(
        `El depto ${apartamento} ya tiene 3 penalizaciones activas y debe multa. Tenés que registrar el pago de la multa antes de agregar una nueva.`
      );
      return;
    }

    const nueva: Penalizacion = {
      id: generarId(),
      apartamento,
      motivo,
      fecha: new Date().toISOString(),
      autor: usuario.nombre,
      cicloCerrado: false,
    };
    setPenalizaciones((prev) => [...prev, nueva]);
    setModalNuevaAbierto(false);
  };

  const handlePagarMulta = (apartamento: string) => {
    setDeptoAConfirmarPago(apartamento);
  };

  const confirmarPagoMulta = () => {
    if (!deptoAConfirmarPago) return;
    const apartamento = deptoAConfirmarPago;
    const multaId = generarId();
    const ahora = new Date().toISOString();

    setPenalizaciones((prev) =>
      prev.map((p) =>
        p.apartamento === apartamento && !p.cicloCerrado
          ? { ...p, cicloCerrado: true, multaId, fechaPago: ahora, autorPago: usuario.nombre }
          : p
      )
    );
    setDeptoAConfirmarPago(null);
  };

  const toggleHistorial = (apartamento: string) => {
    setHistorialesAbiertos((prev) => {
      const nuevo = new Set(prev);
      if (nuevo.has(apartamento)) {
        nuevo.delete(apartamento);
      } else {
        nuevo.add(apartamento);
      }
      return nuevo;
    });
  };

  return (
    <main className="flex min-h-screen flex-col items-center bg-bg px-6 pb-24 pt-12 text-fg">
      <header className="aparecer mb-8 flex w-full max-w-3xl items-end justify-between gap-4">
        <div>
          <button
            onClick={onVolver}
            className="mb-3 flex items-center gap-1.5 text-[13px] text-muted transition hover:text-fg"
          >
            <ArrowLeft size={14} strokeWidth={1.75} />
            Administración
          </button>
          <h1 className="font-display text-5xl leading-none tracking-tight">Penalizaciones</h1>
          <p className="mt-2 text-sm text-muted">Multas por depto y su estado de pago.</p>
        </div>
        <button
          onClick={() => setModalNuevaAbierto(true)}
          className="flex items-center gap-2 rounded-full bg-fg py-2.5 pl-4 pr-5 text-sm font-medium text-bg shadow-soft transition-[opacity,transform] hover:-translate-y-px hover:opacity-90"
        >
          <Plus size={16} strokeWidth={2} />
          Nueva
        </button>
      </header>

      {/* Buscador */}
      <div className="mb-6 w-full max-w-3xl">
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-subtle" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por número de depto…"
            className="w-full rounded-full border border-line bg-surface py-3 pl-12 pr-4 shadow-soft text-sm text-fg outline-none transition placeholder:text-subtle focus:border-line-strong"
          />
        </div>
      </div>

      {/* Pestañas */}
      <div className="aparecer mb-6 flex rounded-full border border-line bg-surface p-1 shadow-soft">
        <button
          onClick={() => setTab("activas")}
          className={`rounded-full px-5 py-2 text-sm transition ${
            tab === "activas" ? "bg-fg font-medium text-bg" : "text-muted hover:text-fg"
          }`}
        >
          Penalizaciones activas
        </button>
        <button
          onClick={() => setTab("multas")}
          className={`rounded-full px-5 py-2 text-sm transition ${
            tab === "multas" ? "bg-fg font-medium text-bg" : "text-muted hover:text-fg"
          }`}
        >
          Multas realizadas
        </button>
      </div>

      <div className="flex w-full max-w-3xl flex-col gap-4">
        {tab === "activas" ? (
          grupos.length === 0 ? (
            <p className="text-center text-muted">
              {busqueda.trim()
                ? `No hay deptos con penalizaciones activas para "${busqueda.trim()}".`
                : "No hay deptos con penalizaciones activas por ahora."}
            </p>
          ) : (
            grupos.map((grupo) => {
              const debeMulta = grupo.activas.length >= 3;
              const historialAbierto = historialesAbiertos.has(grupo.apartamento);
              const estado = debeMulta
                ? { icon: "text-err", iconBg: "bg-err-soft", border: "border-err-line", cardBg: "bg-err-soft" }
                : { icon: "text-warn", iconBg: "bg-warn-soft", border: "border-line", cardBg: "bg-bg" };

              return (
                <div
                  key={grupo.apartamento}
                  className={`rounded-2xl border p-5 transition-colors ${estado.border} ${estado.cardBg}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${estado.iconBg} ${estado.icon}`}
                      >
                        <ShieldAlert size={22} />
                      </div>
                      <div>
                        <p className="text-lg font-bold text-fg">Depto {grupo.apartamento}</p>
                        <p className="text-xs text-muted">
                          {grupo.activas.length} de 3 penalizaciones activas
                        </p>
                      </div>
                    </div>

                    {debeMulta && (
                      <span className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-err-soft px-3 py-1 text-xs font-medium text-err">
                        <AlertTriangle size={13} />
                        Debe multa
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex gap-2.5">
                    {[0, 1, 2].map((i) => {
                      const p = grupo.activas[i];
                      return (
                        <button
                          key={i}
                          disabled={!p}
                          onClick={() => p && setPenalizacionSeleccionada(p)}
                          className={`h-10 w-10 rounded-full border-2 transition ${
                            p
                              ? "border-err-line bg-err-solid shadow-[0_0_14px_rgba(239,68,68,0.55)] hover:scale-110"
                              : "border-line bg-bg cursor-default"
                          }`}
                          title={p ? "Ver motivo" : undefined}
                        />
                      );
                    })}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {debeMulta && (
                      <button
                        onClick={() => handlePagarMulta(grupo.apartamento)}
                        className="flex items-center gap-1.5 rounded-lg bg-fg px-3 py-2 text-xs font-semibold text-bg transition hover:opacity-90"
                      >
                        <Check size={14} />
                        Registrar pago de multa
                      </button>
                    )}
                    <button
                      onClick={() => toggleHistorial(grupo.apartamento)}
                      className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs text-fg transition hover:bg-bg"
                    >
                      <History size={14} />
                      {historialAbierto ? "Ocultar" : "Ver"} historial ({grupo.historial.length})
                    </button>
                  </div>

                  {historialAbierto && (
                    <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4">
                      {grupo.historial.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-start justify-between gap-3 rounded-lg border border-line bg-bg px-3 py-2 text-xs"
                        >
                          <div>
                            <p className="text-fg">{p.motivo}</p>
                            <p className="mt-1 text-subtle">
                              {p.autor} · {formatearFecha(p.fecha)}
                            </p>
                          </div>
                          {p.cicloCerrado && (
                            <span className="whitespace-nowrap rounded-full bg-line px-2 py-0.5 text-[10px] text-muted">
                              Multa pagada
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )
        ) : multas.length === 0 ? (
          <p className="text-center text-muted">
            {busqueda.trim()
              ? `No hay multas registradas para "${busqueda.trim()}".`
              : "Todavía no se registró el pago de ninguna multa."}
          </p>
        ) : (
          multas.map((multa) => (
            <div
              key={multa.multaId}
              className="rounded-2xl border border-line bg-surface shadow-soft p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ok-soft text-ok">
                    <Check size={22} />
                  </div>
                  <div>
                    <p className="text-lg font-bold text-fg">Depto {multa.apartamento}</p>
                    <p className="text-xs text-muted">
                      Multa pagada · {formatearFecha(multa.fecha)}
                    </p>
                  </div>
                </div>
                <span className="whitespace-nowrap rounded-full bg-ok-soft px-3 py-1 text-xs font-medium text-ok">
                  Saldada
                </span>
              </div>

              <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4">
                {multa.penalizaciones.map((p, i) => (
                  <div
                    key={p.id}
                    className="flex items-start gap-3 rounded-lg border border-line bg-bg px-3 py-2 text-xs"
                  >
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-err-soft text-[10px] font-semibold text-err">
                      {i + 1}
                    </span>
                    <div>
                      <p className="text-fg">{p.motivo}</p>
                      <p className="mt-1 text-subtle">
                        {p.autor} · {formatearFecha(p.fecha)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <p className="mt-3 text-[11px] text-subtle">
                Pago registrado por <span className="text-fg">{multa.autor}</span>
              </p>
            </div>
          ))
        )}
      </div>

      {modalNuevaAbierto && (
        <NuevaPenalizacionModal
          onClose={() => setModalNuevaAbierto(false)}
          onCrear={handleCrearPenalizacion}
        />
      )}

      {penalizacionSeleccionada && (
        <DetallePenalizacionModal
          penalizacion={penalizacionSeleccionada}
          onClose={() => setPenalizacionSeleccionada(null)}
        />
      )}

      {deptoAConfirmarPago && (
        <ConfirmarPagoMultaModal
          apartamento={deptoAConfirmarPago}
          onConfirmar={confirmarPagoMulta}
          onCancelar={() => setDeptoAConfirmarPago(null)}
        />
      )}
    </main>
  );
}

/* ---------------------------------------------------------- */
/* Modal: nueva penalización                                    */
/* ---------------------------------------------------------- */

function NuevaPenalizacionModal({
  onClose,
  onCrear,
}: {
  onClose: () => void;
  onCrear: (apartamento: string, motivo: string) => void;
}) {
  const [apartamento, setApartamento] = useState("");
  const [motivo, setMotivo] = useState("");

  const handleConfirmar = () => {
    if (!apartamento.trim() || !motivo.trim()) {
      window.alert("Completá el depto y el motivo de la penalización.");
      return;
    }
    onCrear(apartamento.trim(), motivo.trim());
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 "
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-lift sm:p-8"
      >
        <div className="mb-6 flex items-start justify-between">
          <h2 className="font-display text-[32px] leading-none tracking-tight text-fg">Nueva penalización</h2>
          <button onClick={onClose} className="rounded-full p-2 transition hover:bg-bg">
            <X className="text-fg" size={20} />
          </button>
        </div>

        <div className="flex flex-col gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">Apartamento</label>
            <input
              autoFocus
              type="text"
              value={apartamento}
              onChange={(e) => setApartamento(e.target.value)}
              placeholder="Ej: 914"
              className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none transition placeholder:text-subtle focus:border-line-strong"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted">
              Motivo <span className="text-err">· obligatorio</span>
            </label>
            <textarea
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ej: Ruidos molestos después de las 23hs"
              rows={3}
              className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none transition placeholder:text-subtle focus:border-line-strong"
            />
          </div>

          <div className="mt-2 flex gap-2">
            <button
              onClick={onClose}
              className="flex-1 rounded-lg border border-line px-3 py-2.5 text-sm text-fg transition hover:bg-bg"
            >
              Cancelar
            </button>
            <button
              onClick={handleConfirmar}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-err-solid px-3 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
            >
              <Check size={16} />
              Registrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- */
/* Modal: detalle de una penalización                           */
/* ---------------------------------------------------------- */

function DetallePenalizacionModal({
  penalizacion,
  onClose,
}: {
  penalizacion: Penalizacion;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 "
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-lift sm:p-8"
      >
        <div className="mb-5 flex items-start justify-between">
          <h2 className="font-display text-[32px] leading-none tracking-tight text-fg">Depto {penalizacion.apartamento}</h2>
          <button onClick={onClose} className="rounded-full p-2 transition hover:bg-bg">
            <X className="text-fg" size={20} />
          </button>
        </div>

        <div className="rounded-xl border border-err-line bg-err-soft p-4">
          <p className="text-sm text-fg">{penalizacion.motivo}</p>
          <p className="mt-2 text-xs text-subtle">
            Registrado por <span className="text-fg">{penalizacion.autor}</span> ·{" "}
            {formatearFecha(penalizacion.fecha)}
          </p>
        </div>

        <button
          onClick={onClose}
          className="mt-5 w-full rounded-lg border border-line px-3 py-2.5 text-sm text-fg transition hover:bg-bg"
        >
          Cerrar
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- */
/* Modal: confirmar pago de multa                                */
/* ---------------------------------------------------------- */

function ConfirmarPagoMultaModal({
  apartamento,
  onConfirmar,
  onCancelar,
}: {
  apartamento: string;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 "
      onClick={onCancelar}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl border border-line bg-surface p-6 shadow-lift "
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-bg text-[#4f6bed]">
          <Check size={22} />
        </div>

        <h2 className="mt-4 text-base font-medium tracking-tight text-fg">Registrar pago de multa</h2>
        <p className="mt-2 text-sm text-muted">
          ¿Confirmás que el depto <span className="font-medium text-fg">{apartamento}</span> pagó la
          multa? Los círculos se van a reiniciar, pero las 3 penalizaciones quedan en el historial.
        </p>

        <div className="mt-6 flex gap-2">
          <button
            onClick={onCancelar}
            className="flex-1 rounded-lg border border-line px-3 py-2.5 text-sm text-fg transition hover:bg-bg"
          >
            Cancelar
          </button>
          <button
            onClick={onConfirmar}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-fg px-3 py-2.5 text-sm font-medium text-bg transition hover:opacity-90"
          >
            <Check size={16} />
            Confirmar
          </button>
        </div>
      </div>
    </div>
  );
}