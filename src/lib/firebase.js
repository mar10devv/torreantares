import { initializeApp } from "firebase/app";
import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  doc,
  updateDoc,
  deleteDoc,
  arrayUnion,
  serverTimestamp,
  query,
  where,
  deleteField,
  orderBy,
  runTransaction,
} from "firebase/firestore";
import { obtenerFinDeUso } from "../components/DayGrillModal"; // ajustá el path si tu carpeta es distinta

const firebaseConfig = {
  apiKey: "AIzaSyAOc4U1rdwCc-tYZBq0rmNFAp3kXEYvev0",
  authDomain: "torreantares-492e5.firebaseapp.com",
  projectId: "torreantares-492e5",
  storageBucket: "torreantares-492e5.firebasestorage.app",
  messagingSenderId: "1096355883758",
  appId: "1:1096355883758:web:e460ae7264c140210e21ff",
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

// Firestore rechaza (con error) cualquier campo con valor "undefined" dentro
// de un objeto. Como varios formularios tienen campos opcionales que quedan
// undefined si no se completan (auto, matrícula, apartamento, lecturas de
// UTE, etc.), esta función los saca antes de mandar el objeto a Firestore.
function limpiarUndefined(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

// Crea un usuario nuevo en la colección "usuarios"
export async function crearUsuarioEnDB({ nombre, cargo, gmail, telefono, contrasena, avatar }) {
  const docRef = await addDoc(collection(db, "usuarios"), limpiarUndefined({
    nombre,
    cargo,
    gmail,
    telefono,
    contrasena,
    avatar,
    accesoAdministracion: false,
    fechaCreacion: serverTimestamp(),
  }));
  return docRef.id;
}

// Actualiza los datos de un usuario existente (lo usa "Editar usuario"
// en la pantalla de selección de usuario, después de verificar su PIN).
export async function actualizarUsuarioEnDB(usuarioId, cambios) {
  await updateDoc(doc(db, "usuarios", usuarioId), limpiarUndefined(cambios));
}

// Trae todos los usuarios de la colección "usuarios"
export async function obtenerUsuariosDeDB() {
  const snapshot = await getDocs(collection(db, "usuarios"));
  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
}

/* ---------------------------------------------------------- */
/* Notas                                                        */
/* ---------------------------------------------------------- */
// Las notas se consultan de dos formas: por mes (navegador de fechas de
// Notas.tsx) y por palabra clave (buscador). Ninguna de las dos trae la
// colección entera — ambas dejan que Firestore filtre del lado del
// servidor, usando el campo "fecha" (rango) y "palabrasClave" (array-
// contains-any) respectivamente. Ver comentarios en cada función.

// Palabras que no sirven para buscar (artículos, preposiciones, etc.) — se
// excluyen del índice de palabrasClave para no inflarlo con ruido.
const STOPWORDS = new Set([
  "de", "del", "la", "el", "los", "las", "en", "un", "una", "unos", "unas",
  "y", "o", "u", "que", "por", "con", "se", "su", "sus", "lo", "le", "les",
  "a", "al", "es", "son", "fue", "ha", "han", "este", "esta", "estos",
  "estas", "para", "sin", "sobre", "como", "mas", "pero", "porque",
  "cuando", "donde", "muy", "ya", "no", "si", "tu", "mi", "nos", "les",
]);

// Normaliza una palabra: minúsculas y sin tildes/diacríticos, para que
// "recepción" y "recepcion" indexen y busquen igual.
function normalizarPalabra(texto) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

// Calcula el array de palabras clave que se guarda junto a cada nota. Saca
// signos de puntuación, tildes, mayúsculas, stopwords y palabras muy cortas
// — excepto los números (así "710" queda indexado igual que "recepcion").
export function extraerPalabrasClave(contenido) {
  const palabras = normalizarPalabra(contenido).match(/[a-z0-9]+/g) || [];
  const claves = new Set();
  for (const palabra of palabras) {
    if (STOPWORDS.has(palabra)) continue;
    if (palabra.length < 3 && !/^\d+$/.test(palabra)) continue;
    claves.add(palabra);
  }
  return Array.from(claves);
}

// Normaliza el término tipeado en el buscador a una lista de palabras para
// usar con "array-contains-any" (máximo 10 valores permite Firestore).
export function palabrasParaBuscar(termino) {
  const palabras = normalizarPalabra(termino).match(/[a-z0-9]+/g) || [];
  return Array.from(new Set(palabras)).slice(0, 10);
}

// Crea una nota nueva en la colección "notas"
export async function crearNotaEnDB({ contenido, autor }) {
  const docRef = await addDoc(collection(db, "notas"), {
    contenido,
    autor,
    fecha: new Date().toISOString(),
    comentarios: [],
    palabrasClave: extraerPalabrasClave(contenido),
  });
  return docRef.id;
}

// Trae SOLO las notas de un mes puntual (rango [inicioISO, finISO)). Esto
// es lo que usa Notas.tsx al abrir la pantalla o al cambiar de mes con las
// flechas — nunca trae la colección completa.
export async function obtenerNotasPorMesDeDB(inicioISO, finISO) {
  const q = query(
    collection(db, "notas"),
    where("fecha", ">=", inicioISO),
    where("fecha", "<", finISO),
    orderBy("fecha", "desc")
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
}

// Busca notas por palabra clave, en cualquier mes, sin traer nada de más.
// Usa "array-contains-any": trae las notas cuyo array palabrasClave
// contenga AL MENOS UNA de las palabras pasadas. La primera vez que corra
// esta consulta, Firestore probablemente tire un error en la consola con
// un link para crear el índice compuesto que necesita (fecha + palabrasClave)
// — hay que entrar a ese link, crear el índice y esperar ~1 minuto.
export async function buscarNotasPorPalabrasClaveDeDB(palabras) {
  if (!palabras || palabras.length === 0) return [];
  const q = query(
    collection(db, "notas"),
    where("palabrasClave", "array-contains-any", palabras),
    orderBy("fecha", "desc")
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
}

// Trae TODAS las notas sin filtrar. Ya no la usa Notas.tsx (por eso existía
// el problema de performance) — se deja solo como utilidad para scripts
// puntuales, como la migración de abajo.
export async function obtenerNotasDeDB() {
  const snapshot = await getDocs(collection(db, "notas"));
  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
}

// Utilidad de UNA SOLA VEZ: les agrega palabrasClave a las notas que ya
// existían antes de este cambio (esas no la tienen y por lo tanto no van a
// aparecer nunca en una búsqueda hasta correr esto). Se puede llamar una
// vez desde la consola del navegador, ej: importándola temporalmente y
// ejecutando `await migrarPalabrasClaveDeNotasExistentes()`. Devuelve
// cuántas notas actualizó.
export async function migrarPalabrasClaveDeNotasExistentes() {
  const snapshot = await getDocs(collection(db, "notas"));
  const pendientes = snapshot.docs.filter((d) => !Array.isArray(d.data().palabrasClave));

  for (const d of pendientes) {
    await updateDoc(doc(db, "notas", d.id), {
      palabrasClave: extraerPalabrasClave(d.data().contenido || ""),
    });
  }

  return pendientes.length;
}

// Agrega un comentario dentro del array "comentarios" de una nota puntual.
// Las palabras del comentario se suman a "palabrasClave" de la nota, así
// el buscador de Notas también encuentra la nota por lo que dicen sus
// comentarios (antes solo buscaba en el texto de la nota).
export async function agregarComentarioEnDB(notaId, { contenido, autor }) {
  const notaRef = doc(db, "notas", notaId);
  const palabrasDelComentario = extraerPalabrasClave(contenido);
  await updateDoc(notaRef, {
    comentarios: arrayUnion({
      contenido,
      autor,
      fecha: new Date().toISOString(),
    }),
    ...(palabrasDelComentario.length > 0 ? { palabrasClave: arrayUnion(...palabrasDelComentario) } : {}),
  });
}

// Palabras clave completas de una nota: las de su texto + las de todos sus comentarios.
export function palabrasClaveDeNota(nota) {
  const textos = [nota.contenido || "", ...(nota.comentarios || []).map((c) => c.contenido || "")];
  return extraerPalabrasClave(textos.join(" "));
}

// Utilidad de UNA SOLA VEZ: completa "palabrasClave" en las notas que ya
// tenían comentarios antes de este cambio (sus palabras no estaban
// indexadas). Solo toca las notas a las que les falta alguna palabra, así
// que se puede correr de nuevo sin efectos. Devuelve cuántas actualizó.
export async function indexarComentariosDeNotasExistentes() {
  const snapshot = await getDocs(collection(db, "notas"));
  const pendientes = snapshot.docs.filter((d) => {
    const nota = d.data();
    const actuales = new Set(nota.palabrasClave || []);
    return palabrasClaveDeNota(nota).some((p) => !actuales.has(p));
  });

  for (const d of pendientes) {
    await updateDoc(doc(db, "notas", d.id), { palabrasClave: palabrasClaveDeNota(d.data()) });
  }
  return pendientes.length;
}
// Elimina una nota (solo debería llamarse desde la UI si el usuario tiene accesoAdministracion)
export async function eliminarNotaEnDB(notaId) {
  await deleteDoc(doc(db, "notas", notaId));
}

// Crea una reserva de parrillero nueva en la colección "parrilleros"
export async function crearReservaParrilleroEnDB(reserva) {
  const docRef = await addDoc(collection(db, "parrilleros"), limpiarUndefined(reserva));
  return docRef.id;
}

// Trae todas las reservas de la colección "parrilleros"
export async function obtenerReservasParrilleroDeDB() {
  const snapshot = await getDocs(collection(db, "parrilleros"));
  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
}

// Actualiza campos puntuales de una reserva existente (togglear pagado,
// marcarla como cancelada, etc.)
export async function actualizarReservaParrilleroEnDB(reservaId, cambios) {
  const reservaRef = doc(db, "parrilleros", reservaId);
  await updateDoc(reservaRef, limpiarUndefined(cambios));
}

// Crea un vehículo nuevo en la colección "vehiculos"
export async function crearVehiculoEnDB(vehiculo) {
  const docRef = await addDoc(collection(db, "vehiculos"), limpiarUndefined(vehiculo));
  return docRef.id;
}

// Trae todos los vehículos de la colección "vehiculos"
export async function obtenerVehiculosDeDB() {
  const snapshot = await getDocs(collection(db, "vehiculos"));
  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
}

// Busca un vehículo por matrícula ya normalizada (mayúsculas, sin espacios
// ni guiones). La matrícula identifica al vehículo: se usa para no crear
// duplicados desde Ingresos o Propietarios. Devuelve el primero o null.
export async function buscarVehiculoPorMatriculaEnDB(matriculaNormalizada) {
  if (!matriculaNormalizada) return null;
  const snapshot = await getDocs(query(collection(db, "vehiculos"), where("matricula", "==", matriculaNormalizada)));
  const d = snapshot.docs[0];
  return d ? { id: d.id, ...d.data() } : null;
}

// Actualiza campos puntuales de un vehículo existente (ej: editar datos)
export async function actualizarVehiculoEnDB(vehiculoId, cambios) {
  const vehiculoRef = doc(db, "vehiculos", vehiculoId);
  await updateDoc(vehiculoRef, limpiarUndefined(cambios));
}

// Elimina un vehículo (lo usa Ingresos al finalizar/cancelar una estadía)
export async function eliminarVehiculoEnDB(vehiculoId) {
  await deleteDoc(doc(db, "vehiculos", vehiculoId));
}

// Elimina TODOS los vehículos asociados a un residente que se está dando de
// baja (propietario/inquilino eliminado). Matchea primero por residenteId
// (forma confiable, para vehículos cargados de ahora en más); como respaldo,
// para vehículos viejos que se crearon antes de guardar ese vínculo, matchea
// por apartamento + nombre + apellido. Devuelve cuántos vehículos borró.
export async function eliminarVehiculosDeResidenteEnDB({ residenteId, apartamento, nombre, apellido }) {
  const snapshot = await getDocs(collection(db, "vehiculos"));
  const aEliminar = snapshot.docs.filter((d) => {
    const v = d.data();
    if (residenteId && v.residenteId === residenteId) return true;
    if (!v.residenteId && v.apartamento === apartamento && v.nombre === nombre && v.apellido === apellido) {
      return true;
    }
    return false;
  });

  await Promise.all(aEliminar.map((d) => deleteDoc(doc(db, "vehiculos", d.id))));
  return aEliminar.length;
}

// Crea un ingreso nuevo en la colección "ingresos"
export async function crearIngresoEnDB(ingreso) {
  const docRef = await addDoc(collection(db, "ingresos"), limpiarUndefined(ingreso));
  return docRef.id;
}

// Trae todos los ingresos de la colección "ingresos"
export async function obtenerIngresosDeDB() {
  const snapshot = await getDocs(collection(db, "ingresos"));
  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
}

// Actualiza campos puntuales de un ingreso existente (completar lectura UTE,
// finalizar la estadía, cancelarla, etc.)
export async function actualizarIngresoEnDB(ingresoId, cambios) {
  const ingresoRef = doc(db, "ingresos", ingresoId);
  await updateDoc(ingresoRef, limpiarUndefined(cambios));
}

// Guarda la edición completa de un ingreso. A diferencia de
// actualizarIngresoEnDB, un campo en undefined se BORRA del documento (ej:
// se destildó "Tiene auto"); si no, quedaría guardado el valor viejo.
export async function editarIngresoEnDB(ingresoId, datos) {
  const cambios = Object.fromEntries(
    Object.entries(datos).map(([campo, valor]) => [campo, valor === undefined ? deleteField() : valor])
  );
  await updateDoc(doc(db, "ingresos", ingresoId), cambios);
}

// Crea un contacto nuevo en la colección "contactos"
export async function crearContactoEnDB(contacto) {
  const docRef = await addDoc(collection(db, "contactos"), limpiarUndefined(contacto));
  return docRef.id;
}

// Trae todos los contactos de la colección "contactos"
export async function obtenerContactosDeDB() {
  const snapshot = await getDocs(collection(db, "contactos"));
  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
}

// Actualiza campos puntuales de un contacto existente
export async function actualizarContactoEnDB(contactoId, cambios) {
  const contactoRef = doc(db, "contactos", contactoId);
  await updateDoc(contactoRef, limpiarUndefined(cambios));
}

// Elimina un contacto (manual, o automático al finalizar/cancelar un ingreso)
export async function eliminarContactoEnDB(contactoId) {
  await deleteDoc(doc(db, "contactos", contactoId));
}

// Crea un servicio de terceros nuevo en la colección "servicios"
export async function crearServicioEnDB(servicio) {
  const docRef = await addDoc(collection(db, "servicios"), limpiarUndefined(servicio));
  return docRef.id;
}

// Trae todos los servicios de terceros de la colección "servicios"
export async function obtenerServiciosDeDB() {
  const snapshot = await getDocs(collection(db, "servicios"));
  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
}

// Actualiza campos puntuales de un servicio existente
export async function actualizarServicioEnDB(servicioId, cambios) {
  const servicioRef = doc(db, "servicios", servicioId);
  await updateDoc(servicioRef, limpiarUndefined(cambios));
}

// Elimina un servicio de terceros
export async function eliminarServicioEnDB(servicioId) {
  await deleteDoc(doc(db, "servicios", servicioId));
}

/* ---------------------------------------------------------- */
/* Residentes (propietarios / inquilinos anuales)               */
/* ---------------------------------------------------------- */
// Antes esto vivía en localStorage (PropietariosInquilinos.tsx), lo que
// significaba que cada PC tenía su propia lista, sin compartir nada entre
// instalaciones — el mismo problema que ya vimos con las notificaciones del
// Dashboard. Migrado a Firestore para que Ingresos pueda buscar/actualizar
// estos datos y que todas las PCs vean lo mismo.

// Crea un residente nuevo (propietario o inquilino anual) en la colección "residentes"
export async function crearResidenteEnDB(residente) {
  const docRef = await addDoc(collection(db, "residentes"), limpiarUndefined(residente));
  return docRef.id;
}

// Trae todos los residentes de la colección "residentes"
export async function obtenerResidentesDeDB() {
  const snapshot = await getDocs(collection(db, "residentes"));
  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
}

// Actualiza campos puntuales de un residente existente
export async function actualizarResidenteEnDB(residenteId, cambios) {
  const residenteRef = doc(db, "residentes", residenteId);
  await updateDoc(residenteRef, limpiarUndefined(cambios));
}

// Elimina un residente
export async function eliminarResidenteEnDB(residenteId) {
  await deleteDoc(doc(db, "residentes", residenteId));
}

/* ---------------------------------------------------------- */
/* Controles / Tags                                             */
/* ---------------------------------------------------------- */
// Registro de controles y tags vendidos por depto (ControlTag.tsx). Mismo
// patrón que "residentes": antes vivía en memoria (useState), ahora en
// Firestore para que todas las PCs vean lo mismo.

// Crea un registro de control/tag nuevo en la colección "controlesTags"
export async function crearControlTagEnDB(registro) {
  const docRef = await addDoc(collection(db, "controlesTags"), limpiarUndefined(registro));
  return docRef.id;
}

// Trae todos los registros de la colección "controlesTags"
export async function obtenerControlesTagsDeDB() {
  const snapshot = await getDocs(collection(db, "controlesTags"));
  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
}

// Actualiza campos puntuales de un registro existente (editar datos,
// togglear estado de pago, etc.)
export async function actualizarControlTagEnDB(registroId, cambios) {
  const registroRef = doc(db, "controlesTags", registroId);
  await updateDoc(registroRef, limpiarUndefined(cambios));
}

// Elimina un registro de control/tag
export async function eliminarControlTagEnDB(registroId) {
  await deleteDoc(doc(db, "controlesTags", registroId));
}

/* ---------------------------------------------------------- */
/* Facturas (generales — Parrilleros y, a futuro, Controles/Tags) */
/* ---------------------------------------------------------- */
// Cada factura queda vinculada a la reserva de parrillero que la generó
// (reservaId). La numeración (ej. "A0001") se genera con una transacción
// atómica sobre un documento contador aparte, para que dos reservas
// creadas casi al mismo tiempo nunca terminen con el mismo número.
//
// Esta colección ("facturas") es completamente independiente de
// "facturasIngresos" (ver más abajo) — distinto contador, distinto
// prefijo, nunca se mezclan.

// Genera el próximo número de factura de forma atómica (evita duplicados
// con alta concurrencia). Devuelve solo el entero — el formato "A0001" se
// arma en Facturas.tsx combinándolo con CONFIG_FACTURA.prefijoSerie.
export async function generarProximoNumeroFacturaEnDB() {
  const contadorRef = doc(db, "contadores", "facturas");
  return runTransaction(db, async (transaction) => {
    const snap = await transaction.get(contadorRef);
    const actual = snap.exists() ? snap.data().ultimoNumero : 0;
    const siguiente = actual + 1;
    transaction.set(contadorRef, { ultimoNumero: siguiente }, { merge: true });
    return siguiente;
  });
}

// Crea una factura nueva en la colección "facturas"
export async function crearFacturaEnDB(factura) {
  const docRef = await addDoc(collection(db, "facturas"), limpiarUndefined(factura));
  return docRef.id;
}

// Trae todas las facturas, ordenadas de más nueva a más vieja
export async function obtenerFacturasDeDB() {
  const q = query(collection(db, "facturas"), orderBy("fechaCreacion", "desc"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
}

// Actualiza campos puntuales de una factura existente (marcarla como
// "vista" al abrirla, completar numeroCAE cuando llegue de DGI, etc.)
export async function actualizarFacturaEnDB(facturaId, cambios) {
  const facturaRef = doc(db, "facturas", facturaId);
  await updateDoc(facturaRef, limpiarUndefined(cambios));
}

// Crea UNA factura a partir de un documento origen (reserva o ingreso) de
// forma atómica: en la misma transacción se verifica que el origen todavía
// no esté facturado, se toma el próximo número del contador, se crea la
// factura y se marca el origen como facturado. Si dos PCs abren Facturas al
// mismo tiempo, Firestore reintenta la transacción de la segunda, ésta ve
// "facturada: true" y no hace nada — así no puede haber facturas duplicadas
// para la misma reserva/ingreso (antes eran 3 pasos sueltos y se podían
// cruzar; de ahí salieron las facturas repetidas de agosto).
// Devuelve true si creó la factura.
async function facturarOrigenAtomico({ coleccionOrigen, origenId, contadorId, coleccionFacturas, armarFactura }) {
  const origenRef = doc(db, coleccionOrigen, origenId);
  const contadorRef = doc(db, "contadores", contadorId);
  const facturaRef = doc(collection(db, coleccionFacturas)); // id nuevo, se escribe dentro de la transacción

  return runTransaction(db, async (transaction) => {
    const [origenSnap, contadorSnap] = await Promise.all([transaction.get(origenRef), transaction.get(contadorRef)]);
    if (!origenSnap.exists() || origenSnap.data().facturada) return false;

    const siguiente = (contadorSnap.exists() ? contadorSnap.data().ultimoNumero : 0) + 1;
    transaction.set(contadorRef, { ultimoNumero: siguiente }, { merge: true });
    transaction.set(facturaRef, limpiarUndefined(armarFactura(origenSnap.data(), siguiente)));
    transaction.update(origenRef, { facturada: true });
    return true;
  });
}

// Revisa las reservas de parrillero PAGADAS y NO CANCELADAS que todavía no
// generaron su factura ("facturada" != true), y crea la factura de las que
// ya pasaron su fin de uso + 1 hora de margen (ver obtenerFinDeUso en
// DayGrillModal.tsx). Se llama al abrir Facturas.tsx (en segundo plano,
// sin bloquear la lista). Devuelve cuántas facturas creó.
export async function generarFacturasPendientes() {
  // Solo las pagadas (antes se descargaba la colección entera).
  const snapshot = await getDocs(query(collection(db, "parrilleros"), where("pagado", "==", true)));
  const ahora = new Date();

  const listas = snapshot.docs.filter((d) => {
    const r = d.data();
    if (r.cancelada || r.facturada) return false;
    const limite = new Date(obtenerFinDeUso(r.fecha, r.turno).getTime() + 60 * 60 * 1000); // +1hr de margen
    return ahora >= limite;
  });

  let creadas = 0;
  // Una por una: la numeración tiene que quedar en orden.
  for (const d of listas) {
    const creada = await facturarOrigenAtomico({
      coleccionOrigen: "parrilleros",
      origenId: d.id,
      contadorId: "facturas",
      coleccionFacturas: "facturas",
      armarFactura: (r, numero) => ({
        numero: `A${String(numero).padStart(4, "0")}`,
        titulo: `Fac. Parrillero (${r.fecha})`,
        fecha: r.fecha,
        unidad: r.unidad,
        nombreCliente: r.nombreCliente,
        emailCliente: r.emailCliente,
        concepto: `Uso de parrillero ${r.parrillero} - ${r.turno === "noche" ? "Noche" : "Día"}`,
        importe: r.importe,
        reservaId: d.id,
        estado: "nueva",
        pagado: true,
        autor: r.autor,
        fechaCreacion: new Date().toISOString(),
      }),
    });
    if (creada) creadas++;
  }
  return creadas;
}

/* ---------------------------------------------------------- */
/* Facturas de Ingresos (colección y numeración SEPARADAS de     */
/* "facturas", que es solo para parrilleros/otros)                */
/* ---------------------------------------------------------- */

// Contador atómico propio, independiente del de "facturas". Los números
// de ingresos usan prefijo "I" (armado en Facturas.tsx), así nunca se
// confunden a simple vista con los de parrilleros ("A").
export async function generarProximoNumeroFacturaIngresoEnDB() {
  const contadorRef = doc(db, "contadores", "facturasIngresos");
  return runTransaction(db, async (transaction) => {
    const snap = await transaction.get(contadorRef);
    const actual = snap.exists() ? snap.data().ultimoNumero : 0;
    const siguiente = actual + 1;
    transaction.set(contadorRef, { ultimoNumero: siguiente }, { merge: true });
    return siguiente;
  });
}

// Crea una factura de ingreso en su propia colección "facturasIngresos"
export async function crearFacturaIngresoEnDB(factura) {
  const docRef = await addDoc(collection(db, "facturasIngresos"), limpiarUndefined(factura));
  return docRef.id;
}

// Trae todas las facturas de ingreso, ordenadas de más nueva a más vieja
export async function obtenerFacturasIngresosDeDB() {
  const q = query(collection(db, "facturasIngresos"), orderBy("fechaCreacion", "desc"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));
}

// Actualiza campos puntuales de una factura de ingreso (marcarla "vista", etc.)
export async function actualizarFacturaIngresoEnDB(facturaId, cambios) {
  const facturaRef = doc(db, "facturasIngresos", facturaId);
  await updateDoc(facturaRef, limpiarUndefined(cambios));
}

// Revisa los ingresos FINALIZADOS y NO CANCELADOS que todavía no generaron
// su factura ("facturada" != true), y la crea de inmediato — sin margen de
// espera: el caso de "vino, no le gustó el depto y se fue" ya se cubre con
// Cancelar (que queda afuera del filtro), no con Finalizar. Guarda todos
// los datos del inquilino/ocupante, no solo nombre y depto, y siempre
// deja preparado el bloque de UTE (con o sin lecturas, según
// tomaConsumoUte) para que Facturas.tsx lo imprima. Va a la colección
// separada "facturasIngresos", con su propia numeración ("I0001...").
export async function generarFacturasPendientesDeIngresos() {
  // Solo los finalizados (antes se descargaba la colección entera).
  const snapshot = await getDocs(query(collection(db, "ingresos"), where("finalizado", "==", true)));

  const candidatos = snapshot.docs.filter((d) => {
    const i = d.data();
    return !i.cancelado && !i.facturada;
  });

  let creadas = 0;
  for (const d of candidatos) {
    const creada = await facturarOrigenAtomico({
      coleccionOrigen: "ingresos",
      origenId: d.id,
      contadorId: "facturasIngresos",
      coleccionFacturas: "facturasIngresos",
      armarFactura: (i, numero) => ({
        numero: `I${String(numero).padStart(4, "0")}`,
        titulo: `Fac. Ingreso (${i.fechaIngreso})`,
        fecha: i.fechaIngreso,
        fechaSalida: i.fechaSalida,
        unidad: i.apartamento,
        nombreCliente: i.nombre,
        emailCliente: i.email,
        documento: i.documento,
        telefono: i.telefono,
        ciudad: i.ciudad,
        ocupacion: i.ocupacion,
        auto: i.auto,
        matricula: i.matricula,
        tomaConsumoUte: i.tomaConsumoUte,
        lecturaUteEntrada: i.tomaConsumoUte ? i.lecturaUteEntrada : undefined,
        lecturaUteSalida: i.tomaConsumoUte ? i.lecturaUteSalida : undefined,
        concepto: "Consumo de UTE",
        importe: i.tomaConsumoUte ? (i.importeUte ?? 0) : 0,
        ingresoId: d.id,
        estado: "nueva",
        pagado: false,
        autor: i.autor,
        fechaCreacion: new Date().toISOString(),
      }),
    });
    if (creada) creadas++;
  }
  return creadas;
}
