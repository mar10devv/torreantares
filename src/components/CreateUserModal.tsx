import { useState, useEffect } from "react";
import { X, Lock } from "../lib/iconos";
import { crearUsuarioEnDB } from "../lib/firebase";

interface Usuario {
  nombre: string;
  cargo: string;
  gmail: string;
  telefono: string;
  contrasena: string;
}

interface CreateUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUserCreated: (usuario: Usuario) => void;
  onUserUpdated: (usuario: Usuario) => void | Promise<void>;
  usuarioEditando: Usuario | null;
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
}: CreateUserModalProps) {
  const [nombre, setNombre] = useState("");
  const [cargo, setCargo] = useState("Recepcionista");
  const [gmail, setGmail] = useState("");
  const [telefono, setTelefono] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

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
      setContrasena("");
    } else {
      setNombre("");
      setCargo("Recepcionista");
      setGmail("");
      setTelefono("");
      setContrasena("");
    }

    // En modo edición siempre arranca sin verificar, así nadie puede
    // tocar el formulario sin antes confirmar el PIN actual.
    setPinVerificado(false);
    setPinVerificacion("");
    setErrorVerificacion("");
    setError("");
  }, [isOpen, usuarioEditando]);

  if (!isOpen) return null;

  const resetForm = () => {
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
    if (!pinVerificado) {
      setError(esEdicion ? "Primero tenés que verificar el PIN actual." : "Primero tenés que ingresar la clave.");
      return;
    }

    if (!nombre.trim() || !cargo.trim() || !gmail.trim() || !telefono.trim()) {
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

    setError("");

    const datosUsuario: Usuario = {
      nombre: nombre.trim(),
      cargo,
      gmail: gmail.trim(),
      telefono: telefono.trim(),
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
  const mostrarVerificacion = !pinVerificado;

  const claseCampo =
    "w-full rounded-xl border border-line bg-bg px-4 py-3 text-sm text-fg outline-none transition placeholder:text-subtle focus:border-line-strong";
  const claseEtiqueta = "mb-2 block text-[11px] font-medium uppercase tracking-[0.12em] text-subtle";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4" onClick={handleClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="aparecer w-full max-w-lg rounded-3xl border border-line bg-surface p-8 text-fg shadow-lift"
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
                ? "Editar usuario"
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
                <select value={cargo} onChange={(e) => setCargo(e.target.value)} className={claseCampo}>
                  <option value="Recepcionista">Recepcionista</option>
                  <option value="Administración">Administración</option>
                  <option value="Limpieza">Limpieza</option>
                  <option value="Mantenimiento">Mantenimiento</option>
                </select>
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
