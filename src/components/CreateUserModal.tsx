import { useState, useEffect } from "react";
import { X, Lock } from "../lib/iconos";
import { crearUsuarioEnDB, obtenerUsuariosDeDB } from "../lib/firebase";
import AvatarUsuario, { AVATARES } from "./AvatarUsuario";

interface Usuario {
  id?: string;
  nombre: string;
  cargo: string;
  gmail: string;
  telefono: string;
  contrasena: string;
  /** Nombre del archivo en src/assets/avatares, o "" = su inicial. */
  avatar?: string;
}

interface CreateUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUserCreated: (usuario: Usuario) => void;
  onUserUpdated: (usuario: Usuario) => void | Promise<void>;
  usuarioEditando: Usuario | null;
  /** Edita su propio perfil con la sesión iniciada: no se pide el PIN para entrar,
   *  pero sí el actual si quiere cambiarlo (la sesión pudo quedar abierta). */
  perfilPropio?: boolean;
  /** Avatares que ya usa otra persona: { avatar: nombre de quien lo usa }. */
  avataresOcupados?: Record<string, string>;
}

// Clave que hay que ingresar para poder crear un usuario nuevo.
// Ojo: vive en el código de la app (igual que la clave de borrado de
// ConfirmarBorradoUsuarioModal), así que frena el uso casual pero no es
// una protección fuerte contra alguien que sepa revisar el código.
const CLAVE_CREAR_USUARIO = "33310";

export default function CreateUserModal({
  isOpen,
  onClose,
  onUserCreated,
  onUserUpdated,
  usuarioEditando,
  perfilPropio = false,
  avataresOcupados = {},
}: CreateUserModalProps) {
  const [nombre, setNombre] = useState("");
  const [cargo, setCargo] = useState("Recepcionista");
  const [gmail, setGmail] = useState("");
  const [telefono, setTelefono] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [avatar, setAvatar] = useState("");
  // PIN actual, solo para cambiar el PIN desde "Editar mi perfil".
  const [pinActual, setPinActual] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  // Avatares que se ocuparon desde otra PC con este modal ya abierto.
  const [ocupadosRecien, setOcupadosRecien] = useState<Record<string, string>>({});

  // --- Verificación previa: clave de creación (crear) o PIN actual (editar) ---
  const [pinVerificado, setPinVerificado] = useState(false);
  const [pinVerificacion, setPinVerificacion] = useState("");
  const [errorVerificacion, setErrorVerificacion] = useState("");

  const esEdicion = usuarioEditando !== null;

  // Cuando se abre el modal en modo edición, precarga los datos (menos el PIN,
  // que ahora se define desde cero una vez verificado el actual).
  // Cuando se abre en modo creación, arranca todo vacío.
  useEffect(() => {
    if (!isOpen) return;

    if (usuarioEditando) {
      setNombre(usuarioEditando.nombre);
      setCargo(usuarioEditando.cargo);
      setGmail(usuarioEditando.gmail);
      setTelefono(usuarioEditando.telefono);
      setAvatar(usuarioEditando.avatar ?? "");
      setContrasena("");
    } else {
      setNombre("");
      setCargo("Recepcionista");
      setGmail("");
      setTelefono("");
      setAvatar("");
      setContrasena("");
    }

    // En modo edición siempre arranca sin verificar, así nadie puede
    // tocar el formulario sin antes confirmar el PIN actual.
    setPinVerificado(false);
    setOcupadosRecien({});
    setPinActual("");
    setPinVerificacion("");
    setErrorVerificacion("");
    setError("");
  }, [isOpen, usuarioEditando]);

  if (!isOpen) return null;

  const mostrarVerificacion = !pinVerificado && !(esEdicion && perfilPropio);
  const pidePinActual = esEdicion && !pinVerificado && contrasena !== "";

  const resetForm = () => {
    setPinActual("");
    setAvatar("");
    setNombre("");
    setCargo("Recepcionista");
    setGmail("");
    setTelefono("");
    setContrasena("");
    setError("");
    setPinVerificado(false);
    setPinVerificacion("");
    setErrorVerificacion("");
  };

  const handleClose = () => {
    if (guardando) return; // evita cerrar mientras se está guardando
    resetForm();
    onClose();
  };

  // El PIN solo acepta dígitos y se corta a 4 caracteres.
  const soloDigitos4 = (valor: string) => valor.replace(/\D/g, "").slice(0, 4);

  // La clave de creación tiene 5 dígitos; el PIN de un usuario, hasta 4.
  const largoVerificacion = esEdicion ? 4 : CLAVE_CREAR_USUARIO.length;

  const handlePinVerificacionChange = (valor: string) => {
    setPinVerificacion(valor.replace(/\D/g, "").slice(0, largoVerificacion));
    if (errorVerificacion) setErrorVerificacion("");
  };

  const handlePinChange = (valor: string) => {
    setContrasena(soloDigitos4(valor));
  };

  const handleVerificarPin = () => {
    if (!pinVerificacion) {
      setErrorVerificacion(esEdicion ? "Ingresá el PIN actual." : "Ingresá la clave.");
      return;
    }

    const esperado = esEdicion ? usuarioEditando?.contrasena : CLAVE_CREAR_USUARIO;
    if (pinVerificacion !== esperado) {
      setErrorVerificacion(esEdicion ? "El PIN es incorrecto." : "La clave es incorrecta.");
      setPinVerificacion("");
      return;
    }

    setErrorVerificacion("");
    setPinVerificado(true);
  };

  const handleGuardar = async () => {
    // Nadie debería llegar acá sin haber verificado el PIN actual en modo
    // edición, pero lo bloqueamos igual por las dudas.
    if (mostrarVerificacion) {
      setError(esEdicion ? "Primero tenés que verificar el PIN actual." : "Primero tenés que ingresar la clave.");
      return;
    }

    if (!nombre.trim() || (!esEdicion && !cargo.trim()) || !gmail.trim() || !telefono.trim()) {
      setError("Todos los campos son obligatorios.");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(gmail)) {
      setError("Ingresá un correo válido.");
      return;
    }

    // En creación el PIN es obligatorio. En edición es opcional: si se deja
    // vacío, se mantiene el PIN que ya tenía el usuario.
    if (!esEdicion && !contrasena.trim()) {
      setError("Todos los campos son obligatorios.");
      return;
    }

    if (contrasena.trim() && !/^\d{1,4}$/.test(contrasena)) {
      setError("El PIN debe tener solo números, máximo 4 dígitos.");
      return;
    }

    if (pidePinActual && pinActual !== usuarioEditando?.contrasena) {
      setError(pinActual ? "El PIN actual es incorrecto." : "Para cambiar el PIN, ingresá el actual.");
      setPinActual("");
      return;
    }

    setError("");

    // La galería ya bloquea los ocupados, pero la lista puede estar vieja si
    // otra persona eligió recién desde otra PC: se confirma contra la base.
    if (avatar && avatar !== usuarioEditando?.avatar) {
      setGuardando(true);
      try {
        const actuales = (await obtenerUsuariosDeDB()) as unknown as Usuario[];
        const dueno = actuales.find((u) => u.avatar === avatar && u.id !== usuarioEditando?.id);
        if (dueno) {
          setOcupadosRecien((prev) => ({ ...prev, [avatar]: dueno.nombre }));
          setAvatar(usuarioEditando?.avatar ?? "");
          setError(`Ese avatar lo acaba de elegir ${dueno.nombre}. Elegí otro.`);
          return;
        }
      } catch (err) {
        console.error("Error al verificar el avatar:", err);
        setError("No se pudo verificar el avatar. Intentá de nuevo.");
        return;
      } finally {
        setGuardando(false);
      }
    }

    const datosUsuario: Usuario = {
      nombre: nombre.trim(),
      cargo,
      gmail: gmail.trim(),
      telefono: telefono.trim(),
      avatar,
      contrasena: contrasena.trim()
        ? contrasena
        : (usuarioEditando as Usuario).contrasena,
    };

    if (esEdicion) {
      try {
        setGuardando(true);
        await onUserUpdated(datosUsuario);
        resetForm();
        onClose();
      } catch (err) {
        console.error("Error al editar usuario en Firestore:", err);
        setError("No se pudieron guardar los cambios. Intentá de nuevo.");
      } finally {
        setGuardando(false);
      }
      return;
    }

    try {
      setGuardando(true);
      await crearUsuarioEnDB(datosUsuario);
      onUserCreated(datosUsuario);
      resetForm();
      onClose();
    } catch (err) {
      console.error("Error al crear usuario en Firestore:", err);
      setError("No se pudo crear el usuario. Intentá de nuevo.");
    } finally {
      setGuardando(false);
    }
  };

  // Modo edición, pero todavía no se verificó el PIN actual: mostramos
  // solo la pantalla de verificación, sin exponer ni permitir tocar nada más.

  const claseCampo =
    "w-full rounded-xl border border-line bg-bg px-4 py-3 text-sm text-fg outline-none transition placeholder:text-subtle focus:border-line-strong";
  const claseEtiqueta = "mb-2 block text-[11px] font-medium uppercase tracking-[0.12em] text-subtle";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4" onClick={handleClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="aparecer max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-line bg-surface p-8 text-fg shadow-lift"
      >
        {/* Encabezado */}
        <div className="mb-7 flex items-start justify-between">
          <div>
            <h2 className="font-display text-[34px] leading-none tracking-tight">
              {mostrarVerificacion
                ? esEdicion
                  ? "Verificar PIN"
                  : "Clave requerida"
                : esEdicion
                ? perfilPropio
                  ? "Editar mi perfil"
                  : "Editar usuario"
                : "Nuevo usuario"}
            </h2>
            {esEdicion && <p className="mt-2 text-[13px] text-muted">{usuarioEditando?.nombre}</p>}
          </div>
          <button
            onClick={handleClose}
            aria-label="Cerrar"
            className="rounded-full p-1.5 text-subtle transition hover:bg-bg hover:text-fg"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        {mostrarVerificacion ? (
          /* --- Paso 1: clave para crear / PIN actual para editar --- */
          <div className="space-y-5">
            <div className="flex items-center gap-3 rounded-2xl bg-bg p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-muted shadow-soft">
                <Lock size={16} strokeWidth={1.75} />
              </div>
              <p className="text-sm leading-relaxed text-muted">
                {esEdicion ? (
                  <>
                    Por seguridad, ingresá el PIN actual de{" "}
                    <span className="font-medium text-fg">{usuarioEditando?.nombre}</span> antes de poder modificar sus
                    datos.
                  </>
                ) : (
                  <>Para crear un usuario nuevo tenés que ingresar la clave de administración.</>
                )}
              </p>
            </div>

            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              value={pinVerificacion}
              onChange={(e) => handlePinVerificacionChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleVerificarPin();
              }}
              maxLength={largoVerificacion}
              placeholder={"•".repeat(largoVerificacion)}
              autoFocus
              aria-label={esEdicion ? "PIN actual" : "Clave para crear usuario"}
              className={`w-full rounded-2xl border bg-bg px-4 py-4 text-center text-2xl tracking-[0.6em] text-fg outline-none transition placeholder:text-subtle ${
                errorVerificacion ? "border-err-line" : "border-line focus:border-line-strong"
              }`}
            />

            {errorVerificacion && <p className="text-center text-sm text-err">{errorVerificacion}</p>}

            <div className="flex gap-3 pt-2">
              <button
                onClick={handleClose}
                className="flex-1 rounded-xl border border-line px-5 py-3 text-sm transition hover:bg-bg"
              >
                Cancelar
              </button>
              <button
                onClick={handleVerificarPin}
                disabled={!pinVerificacion}
                className="flex-1 rounded-xl bg-fg px-5 py-3 text-sm font-medium text-bg transition-opacity enabled:hover:opacity-90 disabled:opacity-30"
              >
                {esEdicion ? "Verificar" : "Continuar"}
              </button>
            </div>
          </div>
        ) : (
          /* --- Paso 2: formulario completo --- */
          <div className="aparecer">
            <div className="space-y-4">
              <div>
                <div className="mb-3 flex items-center gap-4">
                  <AvatarUsuario nombre={nombre} avatar={avatar} tamano={64} />
                  <div>
                    <p className="text-[15px] font-medium tracking-tight">
                      {avatar ? `Avatar ${avatar.replace("avatar-", "")}` : "Avatar"}
                    </p>
                    {avatar ? (
                      <button
                        type="button"
                        onClick={() => setAvatar("")}
                        className="mt-0.5 text-[13px] text-muted underline underline-offset-2 transition hover:text-fg"
                      >
                        Quitar y usar la inicial
                      </button>
                    ) : (
                      <p className="mt-0.5 text-[13px] text-muted">Elegí uno para que te reconozcan.</p>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-8 gap-2 rounded-2xl bg-bg p-3">
                  {AVATARES.map(({ id, url }, i) => {
                    const ocupadoPor = avataresOcupados[id] ?? ocupadosRecien[id];
                    const elegido = avatar === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setAvatar(id)}
                        disabled={!!ocupadoPor && !elegido}
                        aria-pressed={elegido}
                        aria-label={`Avatar ${i + 1}`}
                        title={ocupadoPor ? `Lo usa ${ocupadoPor}` : undefined}
                        className="aspect-square overflow-hidden rounded-full bg-line transition-transform duration-150 enabled:hover:scale-110 disabled:cursor-not-allowed disabled:opacity-25"
                        style={elegido ? { boxShadow: "0 0 0 2px var(--surface), 0 0 0 4px var(--fg)" } : undefined}
                      >
                        <img src={url} alt="" draggable={false} className="block h-full w-full" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className={claseEtiqueta}>Nombre del empleado</label>
                <input
                  type="text"
                  autoFocus
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  className={claseCampo}
                />
              </div>

              <div>
                <label className={claseEtiqueta}>Cargo</label>
                {esEdicion ? (
                  // El cargo se elige solo al crear el usuario. Después se
                  // cambia únicamente desde la base de datos.
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3 text-sm text-muted">
                    {cargo}
                    <span className="flex items-center gap-1.5 text-xs text-subtle">
                      <Lock size={13} strokeWidth={1.75} /> No se puede cambiar
                    </span>
                  </div>
                ) : (
                  <select value={cargo} onChange={(e) => setCargo(e.target.value)} className={claseCampo}>
                    <option value="Recepcionista">Recepcionista</option>
                    <option value="Administración">Administración</option>
                    <option value="Limpieza">Limpieza</option>
                    <option value="Mantenimiento">Mantenimiento</option>
                  </select>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={claseEtiqueta}>Gmail</label>
                  <input type="email" value={gmail} onChange={(e) => setGmail(e.target.value)} className={claseCampo} />
                </div>
                <div>
                  <label className={claseEtiqueta}>Teléfono</label>
                  <input
                    type="tel"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    className={claseCampo}
                  />
                </div>
              </div>

              <div>
                <label className={claseEtiqueta}>{esEdicion ? "Nuevo PIN (opcional)" : "PIN (hasta 4 dígitos)"}</label>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  value={contrasena}
                  onChange={(e) => handlePinChange(e.target.value)}
                  maxLength={4}
                  placeholder="••••"
                  className={`${claseCampo} text-center text-lg tracking-[0.5em]`}
                />
                {esEdicion && <p className="mt-2 text-xs text-subtle">Dejalo vacío para mantener el PIN actual.</p>}
              </div>

              {pidePinActual && (
                <div className="aparecer">
                  <label className={claseEtiqueta}>PIN actual</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    value={pinActual}
                    onChange={(e) => setPinActual(soloDigitos4(e.target.value))}
                    maxLength={4}
                    placeholder="••••"
                    aria-label="PIN actual"
                    className={`${claseCampo} text-center text-lg tracking-[0.5em]`}
                  />
                  <p className="mt-2 text-xs text-subtle">Por seguridad, confirmá el PIN que usás hoy.</p>
                </div>
              )}

              {error && <p className="text-sm text-err">{error}</p>}
            </div>

            <div className="mt-7 flex gap-3">
              <button
                onClick={handleClose}
                disabled={guardando}
                className="flex-1 rounded-xl border border-line px-5 py-3 text-sm transition hover:bg-bg disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={handleGuardar}
                disabled={guardando}
                className="flex-1 rounded-xl bg-fg px-5 py-3 text-sm font-medium text-bg transition-opacity enabled:hover:opacity-90 disabled:opacity-50"
              >
                {guardando ? "Guardando…" : esEdicion ? "Guardar cambios" : "Crear usuario"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
