import { useState, useEffect, useRef, useMemo, Suspense } from "react";
import AddUserCard from "./AddUserCard";
import CreateUserModal from "./CreateUserModal";
import UserCard from "./UserCard";
import IngresarPinModal from "./IngresarPinModal";
import ConfirmarBorradoUsuarioModal from "./ConfirmarBorradoUsuarioModal";
import Loader from "./Loader";
import { AvataresContext, precargarAvatares } from "./AvatarUsuario";
import ThemeToggle from "./ThemeToggle";
import logo from "../assets/logo.png";
import { obtenerUsuariosDeDB, actualizarUsuarioEnDB } from "../lib/firebase";

// Dashboard se carga siempre (es la primera pantalla tras el login),
// así que lo dejamos como import normal. El resto de las vistas se
// cargan de forma perezosa: el navegador recién parsea/compila ese
// código cuando el usuario realmente navega ahí. En hardware limitado
// (CPU vieja, o simplemente para no tirar de más JS de una), esto baja
// mucho el trabajo que hay que hacer en el primer render.
import Dashboard, { SinAccesoAdministracionModal } from "./Dashboard";
import Sidebar from "./Sidebar";
import Soporte from "./Soporte";
import { lazySeccion, LimiteError } from "../lib/cargaModulos";
import { cargarResumen, alertasPorModulo, RESUMEN_VACIO, type Resumen } from "../lib/resumen";
const Notas = lazySeccion(() => import("./Notas"));
const Parrilleros = lazySeccion(() => import("./Parrilleros"));
const Ingresos = lazySeccion(() => import("./Ingresos"));
const Cocheras = lazySeccion(() => import("./Cocheras"));
const Ute = lazySeccion(() => import("./Ute"));
const Administracion = lazySeccion(() => import("./Administracion"));
const Contactos = lazySeccion(() => import("./Contactos"));
const PropietariosInquilinos = lazySeccion(() => import("./PropietariosInquilinos"));
const ControlTag = lazySeccion(() => import("./ControlTag"));

interface Usuario {
  /** id del documento en Firestore (colección "usuarios"). */
  id?: string;
  nombre: string;
  cargo: string;
  gmail: string;
  telefono: string;
  contrasena: string;
  // Opcional: los usuarios viejos de Firestore no lo tienen (= sin acceso).
  accesoAdministracion?: boolean;
  /** Avatar elegido (archivo de src/assets/avatares). Sin valor = inicial. */
  avatar?: string;
}

type Vista =
  | "dashboard"
  | "notas"
  | "parrilleros"
  | "ingresos"
  | "cocheras"
  | "ute"
  | "administracion"
  | "contactos"
  | "residentes" // Propietarios/Inquilinos — acá se van sumando el resto
  | "controlTag" // Controles/Tag
  | "soporte";

const SESION_KEY = "torreantares_sesion";

// Mapeo entre cada vista y su ruta en la URL, para que el navegador
// muestre algo como /notas, /parrilleros, etc. en vez de quedarse
// siempre en "/". No usamos un router real (Astro sirve una sola
// página con client:load): esto solo sincroniza la barra de direcciones
// con el estado interno, usando el History API directamente.
const VISTA_A_PATH: Record<Vista, string> = {
  dashboard: "/dashboard",
  notas: "/notas",
  parrilleros: "/parrilleros",
  ingresos: "/ingresos",
  cocheras: "/cocheras",
  ute: "/ute",
  administracion: "/administracion",
  contactos: "/contactos",
  residentes: "/propietarios-inquilinos",
  controlTag: "/controles-tag",
  soporte: "/soporte",
};

// Nombre del módulo (como aparece en el Dashboard / menú lateral) ->
// vista interna + mensaje del loader. Soporte no tiene fetch propio
// (no llama a onListo), así que va sin loader.
const MODULO_A_VISTA: Record<string, { vista: Vista; mensaje?: string }> = {
  Notas: { vista: "notas", mensaje: "Cargando notas…" },
  Parrilleros: { vista: "parrilleros", mensaje: "Cargando parrilleros…" },
  Ingresos: { vista: "ingresos", mensaje: "Cargando ingresos…" },
  "Propietarios/Inquilinos": { vista: "residentes", mensaje: "Cargando propietarios/inquilinos…" },
  Cocheras: { vista: "cocheras", mensaje: "Cargando cocheras…" },
  UTE: { vista: "ute", mensaje: "Cargando UTE…" },
  Administración: { vista: "administracion", mensaje: "Cargando administración…" },
  Contactos: { vista: "contactos", mensaje: "Cargando contactos…" },
  "Controles/Tag": { vista: "controlTag", mensaje: "Cargando controles/tags…" },
  Soporte: { vista: "soporte" },
};

const VISTA_A_MODULO: Partial<Record<Vista, string>> = Object.fromEntries(
  Object.entries(MODULO_A_VISTA).map(([nombre, { vista }]) => [vista, nombre])
);

const PATH_A_VISTA: Partial<Record<string, Vista>> = Object.fromEntries(
  Object.entries(VISTA_A_PATH).map(([vista, path]) => [path, vista as Vista])
);

// tiempo mínimo (ms) que el loader se mantiene visible, para que la
// animación llegue a verse aunque la carga real sea instantánea.
const LOADER_MIN_MS = 700;

export default function Home() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [usuarioIntentandoLogin, setUsuarioIntentandoLogin] = useState<Usuario | null>(null);

  // Índice del usuario que se está por borrar, mientras se espera la
  // confirmación de contraseña en ConfirmarBorradoUsuarioModal. null =
  // no hay ningún borrado pendiente. El borrado real (handleDeleteUser)
  // solo se ejecuta si la contraseña ingresada es correcta.
  const [usuarioABorrarIndex, setUsuarioABorrarIndex] = useState<number | null>(null);

  // Se restaura al cargar la página: el usuario desde sessionStorage
  // (sobrevive a un F5, se borra si cerrás la pestaña/navegador), y la
  // vista inicial directo desde la URL actual — así un refresh en
  // /parrilleros te mantiene ahí en vez de mandarte al login.
  const [usuarioActivo, setUsuarioActivo] = useState<Usuario | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const guardado = sessionStorage.getItem(SESION_KEY);
      return guardado ? JSON.parse(guardado) : null;
    } catch {
      return null;
    }
  });

  const [vistaPedida, setVista] = useState<Vista>(() => {
    if (typeof window === "undefined") return "dashboard";
    return PATH_A_VISTA[window.location.pathname] ?? "dashboard";
  });

  // Única puerta a Administración: sin permiso se muestra el Dashboard, aunque
  // se haya llegado escribiendo /administracion o con el botón "atrás".
  const vista: Vista =
    vistaPedida === "administracion" && !usuarioActivo?.accesoAdministracion ? "dashboard" : vistaPedida;

  // --- estado del loader, controlado acá y pasado por props ---
  const [cargando, setCargando] = useState(false);
  const [mensajeCarga, setMensajeCarga] = useState("Cargando…");
  const loaderInicioRef = useRef<number | null>(null);
  const loaderTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Datos del día (resumen + avisos) que comparten el Dashboard y el
  // menú lateral. Se cargan al iniciar sesión y al volver al Dashboard.
  const [resumen, setResumen] = useState<Resumen>(RESUMEN_VACIO);
  const [cargandoResumen, setCargandoResumen] = useState(true);
  const [mostrarSinAcceso, setMostrarSinAcceso] = useState(false);

  // Los usuarios ahora viven en Firestore, no en localStorage.
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [cargandoUsuarios, setCargandoUsuarios] = useState(true);
  const [errorUsuarios, setErrorUsuarios] = useState("");

  // Trae la lista de usuarios desde Firestore. Se usa tanto al montar
  // el componente como después de crear un usuario nuevo.
  const cargarUsuarios = async () => {
    try {
      setErrorUsuarios("");
      const datos = await obtenerUsuariosDeDB();
      setUsuarios(datos as unknown as Usuario[]);
    } catch (err) {
      console.error("Error al cargar usuarios desde Firestore:", err);
      setErrorUsuarios("No se pudieron cargar los usuarios. Revisá tu conexión.");
    } finally {
      setCargandoUsuarios(false);
    }
  };

  // Los avatares se descargan recién cuando ya están los usuarios, para no
  // competir con la carga inicial.
  useEffect(() => {
    cargarUsuarios().then(precargarAvatares);
  }, []);

  useEffect(() => {
    if (!usuarioActivo || vista !== "dashboard") return;
    let cancelado = false;
    cargarResumen().then((r) => {
      if (cancelado) return;
      setResumen(r);
      setCargandoResumen(false);
    });
    return () => {
      cancelado = true;
    };
  }, [usuarioActivo, vista]);

  // El cargo y el permiso de Administración se cambian en la base de datos:
  // al recargar la app, la sesión abierta toma los valores actuales.
  useEffect(() => {
    setUsuarioActivo((prev) => {
      const actual = prev?.id ? usuarios.find((u) => u.id === prev.id) : undefined;
      if (!prev || !actual) return prev;
      if (actual.cargo === prev.cargo && actual.accesoAdministracion === prev.accesoAdministracion) return prev;
      return { ...prev, cargo: actual.cargo, accesoAdministracion: actual.accesoAdministracion };
    });
  }, [usuarios]);

  // Si de verdad no hay sesión (no había nada en sessionStorage) y la URL
  // apunta a un módulo protegido, no hay forma de mostrar esa pantalla —
  // volvemos a "/" para que la URL quede prolija.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!usuarioActivo && window.location.pathname !== "/") {
      window.history.replaceState({}, "", "/");
    }
  }, []);

  // Mantiene sessionStorage sincronizado con la sesión actual: se guarda
  // al iniciar sesión, se borra al cerrarla (handleVolver).
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (usuarioActivo) {
      sessionStorage.setItem(SESION_KEY, JSON.stringify(usuarioActivo));
    } else {
      sessionStorage.removeItem(SESION_KEY);
    }
  }, [usuarioActivo]);

  // Cada vez que cambia la vista (o se inicia/cierra sesión), reflejamos
  // la ruta correspondiente en la barra de direcciones.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const path = usuarioActivo ? VISTA_A_PATH[vista] : "/";
    if (window.location.pathname !== path) {
      window.history.pushState({}, "", path);
    }
  }, [vista, usuarioActivo]);

  // Soporte para los botones atrás/adelante del navegador.
  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname;
      const vistaDestino = PATH_A_VISTA[path];

      if (!vistaDestino) {
        // "/" o cualquier ruta desconocida: volvemos a la selección de usuario.
        setUsuarioActivo(null);
        setVista("dashboard");
        return;
      }

      setVista(vistaDestino);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // El usuario ya fue guardado en Firestore por CreateUserModal.
  // Acá simplemente recargamos la lista para traer el id generado
  // por Firebase y mantener todo sincronizado con la base.
  const handleUserCreated = () => {
    cargarUsuarios();
  };

  // Antes la edición solo cambiaba la lista en pantalla y se perdía al
  // recargar: ahora se guarda en Firestore. Si falla, el error sube al
  // modal (que lo muestra y no se cierra).
  const handleUserUpdated = async (usuarioActualizado: Usuario) => {
    if (editingIndex === null) return;
    const original = usuarios[editingIndex];
    if (!original?.id) throw new Error("El usuario no tiene id de Firestore");

    // El cargo no se toca: solo se cambia desde la base de datos.
    const { nombre, gmail, telefono, contrasena, avatar } = usuarioActualizado;
    await actualizarUsuarioEnDB(original.id, { nombre, gmail, telefono, contrasena, avatar });

    setUsuarios((prev) =>
      prev.map((u, i) => (i === editingIndex ? { ...u, nombre, gmail, telefono, contrasena, avatar } : u))
    );
    // Si editó su propio perfil, la sesión abierta también se actualiza.
    if (editingIndex === indiceUsuarioActivo) {
      setUsuarioActivo((prev) => prev && { ...prev, nombre, gmail, telefono, contrasena, avatar });
    }
    setEditingIndex(null);
  };

  // Borrado real del usuario. Solo se llama después de confirmar la
  // contraseña en ConfirmarBorradoUsuarioModal (ver handleSolicitarBorrado
  // y handleConfirmarBorrado más abajo) — nunca directo desde la UserCard.
  const handleDeleteUser = (index: number) => {
    setUsuarios((prev) => prev.filter((_, i) => i !== index));
  };

  // Se llama al tocar "Borrar" en una UserCard: en vez de borrar directo,
  // guarda qué usuario se quiere borrar y abre el modal que pide la
  // contraseña. El borrado efectivo (handleDeleteUser) recién ocurre si
  // la contraseña ingresada es correcta (ver handleConfirmarBorrado).
  const handleSolicitarBorrado = (index: number) => {
    setUsuarioABorrarIndex(index);
  };

  const handleConfirmarBorrado = () => {
    if (usuarioABorrarIndex === null) return;
    handleDeleteUser(usuarioABorrarIndex);
    setUsuarioABorrarIndex(null);
  };

  // Posición del usuario logueado en la lista (-1 si no hay sesión).
  const indiceUsuarioActivo = usuarioActivo
    ? usuarios.findIndex((u) => (usuarioActivo.id ? u.id === usuarioActivo.id : u.nombre === usuarioActivo.nombre))
    : -1;

  const handleEditarPerfil = () => {
    if (indiceUsuarioActivo >= 0) handleEditUser(indiceUsuarioActivo);
  };

  const handleEditUser = (index: number) => {
    setEditingIndex(index);
    setIsModalOpen(true);
  };

  const handleOpenCreateModal = () => {
    setEditingIndex(null);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingIndex(null);
  };

  // arranca el loader y marca el momento en que se mostró, para
  // poder respetar el tiempo mínimo de reproducción en handleListo
  const iniciarCarga = (mensaje: string) => {
    if (loaderTimeoutRef.current) clearTimeout(loaderTimeoutRef.current);
    setMensajeCarga(mensaje);
    loaderInicioRef.current = Date.now();
    setCargando(true);
  };

  const handleLogin = (usuario: Usuario) => {
    // A diferencia de navegar a otro módulo, el Dashboard no tiene fetch
    // propio — se monta al instante y llama a onListo() de una. Mostrar
    // el loader acá solo agregaba una espera artificial de 700ms
    // (LOADER_MIN_MS) sin necesidad real, así que entramos directo.
    setUsuarioActivo(usuario);
    setVista("dashboard");
  };

  // Se llama al tocar una UserCard: en vez de entrar directo, primero
  // pide el PIN. Solo si coincide (ver IngresarPinModal) se llama a handleLogin.
  const handleIntentarLogin = (usuario: Usuario) => {
    setUsuarioIntentandoLogin(usuario);
  };

  const handlePinCoincide = (usuario: Usuario) => {
    setUsuarioIntentandoLogin(null);
    handleLogin(usuario);
  };

  const handleVolver = () => {
    setUsuarioActivo(null);
  };

  const handleNavigate = (modulo: string) => {
    if (modulo === "Administración" && !usuarioActivo?.accesoAdministracion) {
      setMostrarSinAcceso(true);
      return;
    }

    const destino = MODULO_A_VISTA[modulo];
    if (!destino) {
      console.log(`Módulo "${modulo}" todavía no implementado`);
      return;
    }
    // Si ya estamos ahí (ej. clic en el menú lateral sobre la sección
    // actual) no hacemos nada: el módulo no se vuelve a montar, así que
    // nunca llamaría a onListo y el loader quedaría colgado.
    if (destino.vista === vista) return;

    if (destino.mensaje) iniciarCarga(destino.mensaje);
    setVista(destino.vista);
  };

  const handleVolverAlDashboard = () => {
    setVista("dashboard");
  };

  // Mismo array de usuarios, pero con "Martin" siempre primero dentro
  // de la lista — como AddUserCard ya va primero en el grid, esto lo
  // deja fijo en la segunda posición sin importar el orden en que
  // vengan desde Firestore. El resto conserva su orden original.
  const usuariosOrdenados = useMemo(() => {
    const martinIndex = usuarios.findIndex((u) => u.nombre === "Martin");
    if (martinIndex === -1) return usuarios;
    const copia = [...usuarios];
    const [martin] = copia.splice(martinIndex, 1);
    copia.unshift(martin);
    return copia;
  }, [usuarios]);

  // Avatar de cada usuario por nombre. Arranca con el de la sesión, así el
  // propio no parpadea mientras se descarga la lista.
  const avatares = useMemo(() => {
    const mapa: Record<string, string> = {};
    if (usuarioActivo?.avatar) mapa[usuarioActivo.nombre] = usuarioActivo.avatar;
    for (const u of usuarios) mapa[u.nombre] = u.avatar ?? "";
    return mapa;
  }, [usuarios, usuarioActivo]);

  // Avatares que no se pueden elegir porque ya los usa otra persona.
  const avataresOcupados = useMemo(() => {
    const mapa: Record<string, string> = {};
    usuarios.forEach((u, i) => {
      if (u.avatar && i !== editingIndex) mapa[u.avatar] = u.nombre;
    });
    return mapa;
  }, [usuarios, editingIndex]);

  // cada pantalla llama a esto cuando ya terminó de cargar sus datos.
  // Si todavía no pasó el tiempo mínimo de reproducción, esperamos
  // lo que falte antes de ocultar el loader.
  const handleListo = () => {
    const inicio = loaderInicioRef.current ?? Date.now();
    const transcurrido = Date.now() - inicio;
    const faltante = Math.max(0, LOADER_MIN_MS - transcurrido);

    if (loaderTimeoutRef.current) clearTimeout(loaderTimeoutRef.current);

    if (faltante === 0) {
      setCargando(false);
    } else {
      loaderTimeoutRef.current = setTimeout(() => setCargando(false), faltante);
    }
  };

  return (
    <AvataresContext.Provider value={avatares}>
      {/* Se monta una sola vez acá, a nivel raíz de la isla de React */}
      <Loader visible={cargando} mensaje={mensajeCarga} />

      {/* Mismo Loader, reutilizado para la carga inicial de usuarios desde
          Firestore. Antes esto era un <p>Cargando usuarios…</p> suelto en
          el medio de la pantalla — ahora usa el loader real de la app,
          centrado, con su animación ya probada. */}
      <Loader visible={cargandoUsuarios} mensaje="Cargando base de datos…" />

      {usuarioActivo ? (
        // Suspense cubre el momento en que un módulo lazy todavía se está
        // descargando/compilando. El propio Loader ya cubre visualmente
        // ese lapso porque iniciarCarga() se llama antes de cambiar de
        // vista, así que acá el fallback casi nunca llega a verse.
        //
        // El menú lateral es fixed y flota por encima: no empuja el
        // contenido, así cada pantalla queda centrada en todo el ancho.
        <div>
          <Sidebar
            usuario={usuarioActivo}
            activo={VISTA_A_MODULO[vista] ?? null}
            onInicio={handleVolverAlDashboard}
            onNavigate={handleNavigate}
            onCerrarSesion={handleVolver}
            alertas={alertasPorModulo(resumen)}
          />
        <LimiteError key={vista} onError={() => setCargando(false)}>
        <Suspense fallback={null}>
          {vista === "notas" ? (
            <Notas usuario={usuarioActivo} onVolver={handleVolverAlDashboard} onListo={handleListo} />
          ) : vista === "parrilleros" ? (
            <Parrilleros usuario={usuarioActivo} onVolver={handleVolverAlDashboard} onListo={handleListo} />
          ) : vista === "ingresos" ? (
            <Ingresos usuario={usuarioActivo} onVolver={handleVolverAlDashboard} onListo={handleListo} />
          ) : vista === "residentes" ? (
            <PropietariosInquilinos usuario={usuarioActivo} onVolver={handleVolverAlDashboard} onListo={handleListo} />
          ) : vista === "cocheras" ? (
            <Cocheras usuario={usuarioActivo} onVolver={handleVolverAlDashboard} onListo={handleListo} />
          ) : vista === "ute" ? (
            <Ute usuario={usuarioActivo} onVolver={handleVolverAlDashboard} onListo={handleListo} />
          ) : vista === "administracion" ? (
            <Administracion usuario={usuarioActivo} onVolver={handleVolverAlDashboard} onListo={handleListo} />
          ) : vista === "contactos" ? (
            <Contactos usuario={usuarioActivo} usuarios={usuarios} onVolver={handleVolverAlDashboard} onListo={handleListo} />
          ) : vista === "controlTag" ? (
            <ControlTag usuario={usuarioActivo} onVolver={handleVolverAlDashboard} onListo={handleListo} />
          ) : vista === "soporte" ? (
            <Soporte onVolver={handleVolverAlDashboard} />
          ) : (
            <Dashboard
              usuario={usuarioActivo}
              onVolver={handleVolver}
              onEditarPerfil={handleEditarPerfil}
              onNavigate={handleNavigate}
              onListo={handleListo}
              resumen={resumen}
              cargandoResumen={cargandoResumen}
            />
          )}
        </Suspense>
        </LimiteError>
        </div>
      ) : (
        <>
          <main className="relative flex min-h-screen flex-col bg-bg text-fg">
            <ThemeToggle className="absolute right-8 top-6 z-10" />

            <div className="flex w-full flex-1 flex-col items-center justify-center px-6 py-16">
              {/* Logo grande: el PNG es blanco, así que en modo claro lo
                  invertimos a negro con un filter (sin imágenes extra). */}
              <div className="aparecer mb-14 flex flex-col items-center">
                <img
                  src={logo.src}
                  alt="Torre Antares"
                  className="h-36 w-36 object-contain logo-tema transition-[filter] duration-300"
                />
                <h1 className="mt-6 font-display text-5xl leading-none tracking-tight">
                  Torre Antares
                </h1>
                <div className="mt-5 h-px w-12 bg-line-strong" />
              </div>

              {cargandoUsuarios ? (
                // El Loader de arriba (visible=cargandoUsuarios) ya cubre
                // toda la pantalla mientras esto carga.
                null
              ) : errorUsuarios ? (
                <p className="text-sm text-danger">{errorUsuarios}</p>
              ) : (
                // Grid de 4 columnas fijas: "Agregar usuario" siempre ocupa
                // la primera celda y los usuarios se acomodan después. Grid
                // (y no flex-wrap) para que la última fila incompleta quede
                // alineada a la izquierda y no centrada.
                <div className="grid grid-cols-4 gap-6">
                  <div className="aparecer" style={{ "--delay": "120ms" } as React.CSSProperties}>
                    <AddUserCard onClick={handleOpenCreateModal} />
                  </div>

                  {usuariosOrdenados.map((usuario, i) => {
                    // Los handlers de editar/borrar trabajan con el índice
                    // dentro del array original "usuarios", así que lo
                    // recalculamos acá aunque el orden visual sea distinto.
                    const indexReal = usuarios.indexOf(usuario);
                    return (
                      // Cada card entra un poquito después que la anterior.
                      <div
                        key={indexReal}
                        className="aparecer"
                        style={{ "--delay": `${160 + i * 40}ms` } as React.CSSProperties}
                      >
                        <UserCard
                          usuario={usuario}
                          onEdit={() => handleEditUser(indexReal)}
                          onDelete={() => handleSolicitarBorrado(indexReal)}
                          onLogin={() => handleIntentarLogin(usuario)}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </main>

          <IngresarPinModal
            usuario={usuarioIntentandoLogin}
            onClose={() => setUsuarioIntentandoLogin(null)}
            onCoincide={handlePinCoincide}
          />
        </>
      )}

      {/* Sirve para crear/editar desde la selección de usuario (pide clave o
          PIN) y para "Editar mi perfil" desde el Dashboard (no lo pide). */}
      <CreateUserModal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        onUserCreated={handleUserCreated}
        onUserUpdated={handleUserUpdated}
        usuarioEditando={editingIndex !== null ? usuarios[editingIndex] : null}
        perfilPropio={editingIndex !== null && editingIndex === indiceUsuarioActivo}
        avataresOcupados={avataresOcupados}
      />

      {mostrarSinAcceso && (
        <SinAccesoAdministracionModal onClose={() => setMostrarSinAcceso(false)} />
      )}

      <ConfirmarBorradoUsuarioModal
        usuario={usuarioABorrarIndex !== null ? usuarios[usuarioABorrarIndex] : null}
        onClose={() => setUsuarioABorrarIndex(null)}
        onConfirmar={handleConfirmarBorrado}
      />
    </AvataresContext.Provider>
  );
}