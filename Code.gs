/**
 * APP DE LIMPIEZA · Jardines de Vicuña Mackenna (JDVM) — v1.0
 * Backend en Apps Script, con planilla propia (separada de la app de Mantención).
 *
 * Perfiles: Limpieza y Supervisora (código de 4 dígitos, 0001–0060) y Administración (clave de la hoja Config).
 *
 * INSTALACIÓN (una sola vez):
 *  1. Crea una Google Sheet NUEVA y vacía (por ejemplo "Limpieza JDVM").
 *  2. Extensiones > Apps Script. Borra lo que haya en Code.gs y pega TODO este archivo.
 *  3. Configuración del proyecto (engranaje) > marca "Mostrar el archivo de manifiesto appsscript.json"
 *     y pega el appsscript.json que viene con esta app (deja la zona horaria en America/Santiago).
 *  4. Elige la función "setupInicial" arriba y presiona Ejecutar. Autoriza los permisos (hojas y Drive, para las fotos).
 *     Se crean todas las hojas. En la hoja Config cambia "Passcode_Admin" por la clave de Administración.
 *  5. Implementar > Nueva implementación > tipo "Aplicación web".
 *       Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario.
 *  6. Copia la URL que termina en /exec y pégala en index.html (constante API_URL).
 *
 * Cada vez que cambies este código: Implementar > Administrar implementaciones > editar > Versión: Nueva versión.
 *
 * REGISTRO: la hoja "Eventos" solo recibe filas nuevas (nadie edita ni borra). Las hojas "Reportes" y "Tareas"
 * guardan el estado actual de cada reporte o tarea para leerlo rápido; la historia completa está en Eventos.
 */

/* ===================== CONSTANTES ===================== */

const APP = { nombre: 'limpieza', version: '2.6', comunidad: 'JDVM' };
const SCHEMA_VERSION = '10';

const SH_CONFIG = 'Config';
const SH_PERSONAL = 'Personal';
const SH_ESPACIOS = 'Espacios';
const SH_PLANTILLAS = 'Plantillas';
const SH_ASIGNACIONES = 'Asignaciones';
const SH_TAREAS = 'Tareas';
const SH_CUMPLIMIENTO = 'Cumplimiento';
const SH_REPORTES = 'Reportes';
const SH_EVENTOS = 'Eventos';
const SH_LOTES = 'Lotes';
const SH_AUDITORIA = 'Auditoria';
const SH_RESPALDOS = 'Respaldos';
const SH_AUSENCIAS = 'Ausencias';
const SH_CALIDAD = 'Calidad';
const SH_HORARIOS = 'Horarios';
const SH_INSUMOS = 'Insumos';
const SH_SOLICITUDES = 'Solicitudes_Insumos';
const SH_PEDIDOS = 'Pedidos_Insumos';
const RESPALDO_DIAS_DEF = 15;
const RESPALDO_MAX_B64 = 3000000; // ~2,2 MB por foto (la app ya la achica a ~150 KB)

const MAX_CODIGO = 60;
const PERFILES = ['Limpieza', 'Supervisora'];
const TORRES_OK = ['Torre A', 'Torre B', 'Torre C', 'Torre D', 'Común'];
// Categorías de Mantención (contrato jdvm-reportes v1). Lo desconocido va como OTROS.
const CATEGORIAS_OK = ['LUCES', 'FILTRACIONES', 'PUERTAS', 'VENTANAS/VIDRIOS', 'ASCENSOR', 'BASUREROS', 'PISO ROTO',
  'ELÉCTRICA', 'PLAGAS/MAL OLOR', 'CARTEL S. EMERGENCIA', 'PINTURA', 'OTROS'];
const FRECUENCIAS = ['Todos los días', 'Lunes a viernes', 'Fin de semana'];

// Plantillas sugeridas (lotes de tareas). Se cargan una sola vez al instalar; después se editan en la app.
// [Nombre, Tipo de lugar, Frecuencia, Tareas]
const PLANTILLAS_SUGERIDAS = [
  ['Pasillo de piso', 'Piso de torre', 'Lunes a viernes', ['Barrer y trapear el pasillo', 'Limpiar puertas de acceso a escalera y shaft', 'Limpiar manillas e interruptores', 'Limpiar la tapa del ducto de basura', 'Revisar luces y reportar si hay alguna mala']],
  ['Hall de acceso', 'Primer piso de torre', 'Todos los días', ['Barrer y trapear el hall', 'Limpiar vidrios de la puerta de acceso', 'Limpiar buzones y mesón', 'Desinfectar manillas, citófono y botoneras', 'Vaciar papeleros']],
  ['Ascensores', 'Torre', 'Todos los días', ['Limpiar espejos y paredes de las cabinas', 'Trapear el piso de las cabinas', 'Desinfectar botoneras por dentro y por fuera', 'Limpiar rieles de las puertas']],
  ['Escalera de emergencia', 'Torre', 'Días: 1,3,5', ['Barrer peldaños y descansos', 'Trapear peldaños', 'Limpiar pasamanos', 'Revisar que no haya objetos que bloqueen el paso (reportar)']],
  ['Sala de basura', 'Torre', 'Todos los días', ['Retirar bolsas y llevarlas a los contenedores', 'Lavar contenedores', 'Limpiar y desinfectar el piso', 'Aplicar desodorizante']],
  ['Estacionamiento subterráneo', 'Subterráneo', 'Días: 2,5', ['Barrer zonas de tránsito peatonal', 'Retirar basura y hojas', 'Limpiar accesos a ascensores y escaleras', 'Revisar manchas de aceite o derrames (reportar)']],
  ['Piscina', 'Área común', 'Todos los días', ['Limpiar y desinfectar camarines y baños', 'Barrer y lavar el borde de la piscina', 'Ordenar y limpiar reposeras', 'Vaciar papeleros', 'Retirar hojas del entorno']],
  ['Gimnasio', 'Área común', 'Todos los días', ['Desinfectar máquinas y manillas', 'Limpiar espejos', 'Trapear el piso', 'Vaciar papeleros', 'Reponer alcohol gel y toallas de papel']],
  ['Quincho', 'Área común', 'Todos los días', ['Limpiar parrillas y mesones', 'Barrer y trapear', 'Limpiar el baño', 'Retirar basura', 'Dejar listo para la siguiente reserva']],
  ['Salón de eventos', 'Área común', 'Todos los días', ['Barrer y trapear', 'Limpiar mesas y sillas', 'Limpiar baños', 'Retirar basura', 'Dejar listo para la siguiente reserva']],
  ['Jardines y exteriores', 'Área común', 'Días: 1,4', ['Barrer senderos y accesos', 'Retirar basura y hojas', 'Vaciar papeleros exteriores', 'Limpiar bancas y juegos infantiles']],
  ['Conserjería y accesos', 'Área común', 'Todos los días', ['Limpiar mesón y vidrios de conserjería', 'Trapear el piso', 'Limpiar puertas y manillas de acceso peatonal']]
];

// Estado de un reporte: Nuevo → Recibido → Derivado | Resuelto | Descartado
const R_ESTADOS = ['Nuevo', 'Recibido', 'Derivado', 'Resuelto', 'Descartado'];
// Estado de una tarea puntual: Por asignar (urgente esperando a la Supervisora) → Asignada → Vista → Hecha | Anulada
const T_ESTADOS = ['Por asignar', 'Asignada', 'Vista', 'Hecha', 'Anulada'];

const COLS = {
  Config: ['Clave', 'Valor', 'Nota'],
  Personal: ['Codigo', 'Nombre', 'Activo', 'Perfil', 'Telefono'],
  Espacios: ['Id', 'Nombre', 'Etiqueta', 'Torre', 'Piso', 'Zona', 'Frecuencia', 'Activo', 'Tareas', 'Plantilla_Id'],
  Plantillas: ['Id', 'Nombre', 'Tipo', 'Frecuencia', 'Tareas', 'Orden'],
  Asignaciones: ['Espacio_Id', 'Codigo'],
  Tareas: ['Id', 'Grupo', 'Creada_At', 'Fecha', 'Hora', 'Codigo', 'Texto', 'Espacio_Id', 'Creado_Por', 'Creado_Perfil',
    'Urgente', 'Estado', 'Recibida_At', 'Asignada_At', 'Asignada_Por', 'Vista_At', 'Hecha_At', 'Aviso_Tel', 'Aviso_Tel_Hora'],
  Cumplimiento: ['Fecha', 'Codigo', 'Nombre', 'Ref', 'Texto', 'Hora'],
  Reportes: ['Id', 'Cid', 'Reportado_At', 'Codigo', 'Nombre', 'Torre', 'Piso', 'Zona', 'Espacio_Id', 'Categoria', 'Categoria_Origen',
    'Detalle', 'Urgente', 'Foto_Id', 'Foto_Url', 'Estado', 'Recibido_At', 'Recibido_Por', 'Cierre_At', 'Cierre_Por', 'Motivo',
    'Aviso_Tel', 'Aviso_Tel_Hora', 'Lote_Id', 'Exportado_At'],
  Eventos: ['At', 'Tipo', 'Ref_Tipo', 'Ref_Id', 'Por_Codigo', 'Por_Nombre', 'Por_Perfil', 'Detalle', 'Extra'],
  Lotes: ['Lote_Id', 'Generado_At', 'Exportado_Por', 'N', 'Bytes', 'Ids', 'Archivo'],
  Auditoria: ['Fecha_Hora', 'Quien', 'Perfil', 'Accion', 'Detalle', 'Dispositivo'],
  Respaldos: ['Id', 'At', 'Fecha', 'Codigo', 'Nombre', 'Ref', 'Lugar', 'Foto_Id', 'Foto_Url'],
  Ausencias: ['Fecha', 'Codigo', 'Nombre', 'Reparto', 'Marcada_Por', 'At'],
  Calidad: ['Id', 'At', 'Fecha', 'Espacio_Id', 'Lugar', 'Torre', 'Piso', 'Nota', 'Comentario', 'Foto_Id', 'Foto_Url', 'Por_Codigo', 'Por_Nombre'],
  Horarios: ['Espacio_Id', 'Hora_Limite'],
  Insumos: ['Id', 'Nombre', 'Unidad', 'Activo', 'Orden'],
  Solicitudes_Insumos: ['Id', 'At', 'Fecha', 'Codigo', 'Nombre', 'Insumo_Id', 'Insumo', 'Unidad', 'Cantidad', 'Torre', 'Lugar', 'Nota', 'Estado', 'Pedido_Id', 'Cerrada_At', 'Cerrada_Por', 'Motivo'],
  Pedidos_Insumos: ['Id', 'At', 'Por', 'Perfil', 'Items', 'Solicitudes', 'Nota', 'Estado'],
  Ingresos: ['At', 'Fecha', 'Hora', 'Codigo', 'Nombre', 'Motivo', 'Lat', 'Lng', 'Precision_m', 'Distancia_m', 'Estado'],
  Avisos: ['Id', 'Grupo', 'At', 'Fecha', 'De', 'De_Perfil', 'Codigo', 'Nombre', 'Texto', 'Leido_At', 'Respuesta', 'Respuesta_At'],
  Ayuda: ['Id', 'At', 'Fecha', 'Codigo', 'Nombre', 'Tipo', 'Detalle', 'Torre', 'Estado', 'Atendida_At', 'Atendida_Por', 'Cerrada_At'],
  Permisos: ['Id', 'Codigo', 'Nombre', 'Tipo', 'Desde', 'Hasta', 'Nota', 'Por', 'At'],
  Estrellas: ['Id', 'At', 'Fecha', 'Codigo', 'Nombre', 'Motivo', 'Por', 'Visto_At'],
  Suscripciones: ['Codigo', 'Perfil', 'Endpoint', 'Datos', 'At', 'Dispositivo']
};

const CONFIG_DEFAULT = [
  ['Passcode_Admin', 'CAMBIAR-ADMIN', 'Clave de Administración. Cámbiala antes de usar la app: con este valor nadie puede entrar como Administración.'],
  ['Contador_Reporte', '0', 'Número del último reporte (LIM-000001…). No lo edites.'],
  ['Drive_Folder_ID', '', 'Carpeta de Drive para las fotos (se crea sola).'],
  ['Drive_Folder_Name', 'Fotos Limpieza JDVM', ''],
  ['Dias_Sin_Derivar', '2', 'Desde cuántos días un reporte abierto se marca como atrasado en el panel.'],
  ['Intentos_Max', '5', 'Intentos fallidos de código antes de bloquear ese celular.'],
  ['Bloqueo_Min', '15', 'Minutos que queda bloqueado un celular tras los intentos fallidos.'],
  ['Fecha_Inicio', '', 'Día en que se instaló la app (el análisis de pautas parte desde aquí).'],
  ['Respaldo_Dias', String(RESPALDO_DIAS_DEF), 'Días que se guardan las fotos de respaldo del personal. Después se borran solas. Las fotos de los reportes NO se borran.'],
  ['Drive_Respaldo_ID', '', 'Carpeta de Drive para las fotos de respaldo (se crea sola).'],
  ['Calidad_Meta_Dia', '8', 'Cuántos lugares debe revisar la Supervisora cada día en sus rondas de calidad.'],
  ['Aviso_Avance_Hora', '12:00', 'A esta hora se avisa a la Supervisora quién va atrasado con su pauta.'],
  ['Aviso_Avance_Pct', '50', 'Porcentaje mínimo de avance esperado a la hora del aviso.'],
  ['Insumos_WhatsApp', '', 'Número de WhatsApp de Administración para enviar los pedidos de insumos (ej: 56912345678). Vacío = elegir contacto.'],
  ['Insumos_Correo', '', 'Correo de Administración para enviar los pedidos de insumos.'],
  ['Contador_Pedido', '0', 'Número del último pedido de insumos (PED-0001…). No lo edites.'],
  ['Ubicacion_Lat', '', 'Latitud de la comunidad (se fija desde Equipo → “Fijar ubicación de la comunidad”).'],
  ['Ubicacion_Lng', '', 'Longitud de la comunidad.'],
  ['Servidor_Activo', 'google', 'Dónde funciona la app: google o supabase. Al pasar a Supabase se pone “supabase” y este Apps Script deja de aceptar cambios (evita datos repartidos).'],
  ['Telefono_Ayuda', '', 'Teléfono que aparece en el botón “Necesito ayuda” del personal para llamar a Administración (ej: +56 2 2345 6789).'],
  ['Ubicacion_Radio_m', '300', 'Metros alrededor de la comunidad que cuentan como “En la comunidad” al registrar el ingreso.']
];

/* ===================== ENTRADA ===================== */

function doGet(e) {
  return json({ success: true, app: APP.nombre, version: APP.version, esquema: SCHEMA_VERSION, mensaje: 'App de Limpieza JDVM en línea' });
}

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json({ success: false, error: 'JSON inválido recibido' }); }
  try {
    ensureSchema();
    if (!enSupabase() && getConfig('Servidor_Activo') === 'supabase')
      return json({ success: false, tipo: 'movido', error: 'La app se cambió a un servidor nuevo. Ciérrala y vuelve a abrirla para seguir.' });
    return json(route(String(body.action || ''), body));
  } catch (err) {
    return json({ success: false, error: String(err && err.message ? err.message : err) });
  }
}

function json(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

const ROUTES = {
  // Personal de limpieza
  aseoLogin: aseoLogin, aseoHome: aseoHome, aseoUbicacion: aseoUbicacion, ubicacionFijar: ubicacionFijar, aseoAvisoLeido: aseoAvisoLeido, aseoAyuda: aseoAyuda, pushSuscribir: pushSuscribir, pushQuitar: pushQuitar, pushPrueba: pushPrueba, aseoEstrellaVista: aseoEstrellaVista,
  avisoEnviar: avisoEnviar, ayudaAtender: ayudaAtender, permisoGuardar: permisoGuardar, permisoQuitar: permisoQuitar, estrellaDar: estrellaDar, equipoComunicacion: equipoComunicacion, personalTelefonos: personalTelefonos, aseoReport: aseoReport, aseoSpace: aseoSpace, aseoCheck: aseoCheck, aseoVisto: aseoVisto, aseoRespaldo: aseoRespaldo,
  ausenciaPropuesta: ausenciaPropuesta, ausenciaGuardar: ausenciaGuardar, ausenciaQuitar: ausenciaQuitar,
  calidadSugeridos: calidadSugeridos, calidadGuardar: calidadGuardar,
  insumosPersonal: insumosPersonal, insumoSolicitar: insumoSolicitar, insumosGestion: insumosGestion,
  insumoCerrar: insumoCerrar, insumoPedidoCrear: insumoPedidoCrear, insumoPedidoEstado: insumoPedidoEstado, insumoCatalogoSave: insumoCatalogoSave,
  // Supervisora
  supList: supList, supSendTask: supSendTask, supAsignar: supAsignar, supSaveEspacio: supSaveEspacio, supBulkAsignar: supBulkAsignar,
  // Administración
  adminLogin: adminLogin, adminPoll: adminPoll, adminReportes: adminReportes, adminRecibir: adminRecibir, adminCerrar: adminCerrar,
  adminAvisoTel: adminAvisoTel, adminExportar: adminExportar, adminLote: adminLote, adminLotes: adminLotes,
  adminTareas: adminTareas, adminTareaCrear: adminTareaCrear, adminTareaAsignar: adminTareaAsignar, adminTareaAnular: adminTareaAnular,
  adminAnalisis: adminAnalisis,
  aseoAdminList: aseoAdminList, aseoAdminSavePersonal: aseoAdminSavePersonal, aseoAdminSaveEspacio: aseoAdminSaveEspacio, aseoAdminBulk: aseoAdminBulk,
  plantillaSave: plantillaSave, plantillaDelete: plantillaDelete, plantillaSugeridas: plantillaSugeridas, pautaImportar: pautaImportar, pautaMasivo: pautaMasivo,
  torresEstado: torresEstado
};

function route(action, body) {
  const fn = ROUTES[action];
  if (!fn) return { success: false, error: 'Acción no reconocida: ' + action };
  const lk = lockCheck(body.device);
  if (lk) return { success: false, tipo: 'bloqueado', error: lk };
  return fn(body);
}

/* ===================== ESQUEMA ===================== */

function setupInicial() {
  PropertiesService.getScriptProperties().deleteProperty('schema_v');
  ensureSchema();
  getPhotoFolder();
  return 'Listo: hojas creadas. Cambia Passcode_Admin en la hoja Config.';
}

function ensureSchema() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('schema_v') === SCHEMA_VERSION && SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH_EVENTOS)) return;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(COLS).forEach(name => {
    let s = ss.getSheetByName(name);
    const head = COLS[name];
    if (!s) {
      s = ss.insertSheet(name);
      s.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
      s.setFrozenRows(1);
      s.getRange(2, 1, Math.max(s.getMaxRows() - 1, 1), head.length).setNumberFormat('@');
      if (name === SH_EVENTOS) { try { s.protect().setDescription('Registro inalterable: solo la app agrega filas').setWarningOnly(true); } catch (e) {} }
    } else {
      // agrega columnas que falten, al final, sin mover datos existentes
      const cur = s.getRange(1, 1, 1, Math.max(s.getLastColumn(), 1)).getValues()[0].map(String);
      head.forEach(h => { if (cur.indexOf(h) === -1) { const c = s.getLastColumn() + 1; s.getRange(1, c).setValue(h).setFontWeight('bold'); s.getRange(2, c, Math.max(s.getMaxRows() - 1, 1), 1).setNumberFormat('@'); cur.push(h); } });
    }
  });
  const cfg = ss.getSheetByName(SH_CONFIG);
  const keys = cfg.getLastRow() > 1 ? cfg.getRange(2, 1, cfg.getLastRow() - 1, 1).getValues().map(r => String(r[0])) : [];
  CONFIG_DEFAULT.forEach(r => { if (keys.indexOf(r[0]) === -1) cfg.appendRow(r[0] === 'Fecha_Inicio' ? [r[0], hoyStr(), r[2]] : r); });
  const per = ss.getSheetByName(SH_PERSONAL);
  if (per.getLastRow() < 2) {
    const rows = [];
    for (let i = 1; i <= MAX_CODIGO; i++) rows.push([pad4(i), '', 'Sí', 'Limpieza']);
    per.getRange(2, 1, rows.length, 4).setNumberFormat('@').setValues(rows);
  }
  const pl = ss.getSheetByName(SH_PLANTILLAS);
  if (pl.getLastRow() < 2 && !props.getProperty('seed_pl')) {
    const rows = PLANTILLAS_SUGERIDAS.map((x, i) => ['p' + (i + 1), x[0], x[1], x[2], x[3].join('\n'), String(i + 1)]);
    pl.getRange(2, 1, rows.length, 6).setNumberFormat('@').setValues(rows);
    props.setProperty('seed_pl', '1');
  }
  const def = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1') || ss.getSheetByName('Hoja1');
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) { try { ss.deleteSheet(def); } catch (e) {} }
  props.setProperty('schema_v', SCHEMA_VERSION);
}

/* ===================== AYUDAS ===================== */

function sh(name) {
  const s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!s) throw new Error('No se encontró la hoja "' + name + '". Ejecuta setupInicial.');
  return s;
}
function tz() { return Session.getScriptTimeZone(); }
// Dirección pública de una foto. En Apps Script es Drive; en Supabase, el bucket de fotos (FOTO_URL_BASE lo define el servidor).
// Notificaciones al celular (solo en Supabase: el servidor las envía después de guardar).
// para: { codigos:[...] } y/o { perfiles:['Supervisora','Administración'] }
function notificar(para, titulo, cuerpo, etiqueta, retraso) {
  if (typeof PUSH === 'undefined' || !PUSH) return;
  PUSH.push({ codigos: (para.codigos || []).map(String), perfiles: para.perfiles || [], titulo: String(titulo).slice(0, 80), cuerpo: String(cuerpo || '').slice(0, 180), etiqueta: etiqueta || '', retraso: Number(retraso) || 0 });
}
function enSupabase() { return typeof FOTO_URL_BASE !== 'undefined' && !!FOTO_URL_BASE; }
function urlFoto(id) { return (typeof FOTO_URL_BASE !== 'undefined' && FOTO_URL_BASE) ? FOTO_URL_BASE + id : 'https://drive.google.com/thumbnail?id=' + id + '&sz=w800'; }
function fmt(d, p) { return Utilities.formatDate(d, tz(), p); }
// ISO 8601 con zona horaria, ej. 2026-12-05T09:12:00-03:00
function isoNow(d) { const s = fmt(d || new Date(), "yyyy-MM-dd'T'HH:mm:ssZ"); return s.slice(0, -2) + ':' + s.slice(-2); }
function hoyStr() { return fmt(new Date(), 'yyyy-MM-dd'); }
// 'HH:mm' de hoy → ISO con zona horaria; cualquier otra cosa → ahora
function horaAIso(h) { return /^\d{2}:\d{2}$/.test(String(h || '')) ? hoyStr() + 'T' + h + ':00' + isoNow().slice(-6) : isoNow(); }
function horaStr() { return fmt(new Date(), 'HH:mm'); }
function pad4(v) { const s = String(v == null ? '' : v).replace(/\D/g, ''); return s ? ('0000' + s).slice(-4) : ''; }
function cs(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return fmt(v, 'yyyy-MM-dd HH:mm');
  return String(v == null ? '' : v).trim();
}
function cleanTxt(v, max) { return String(v == null ? '' : v).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max); }
function si(v) { return v ? 'Sí' : ''; }
function esSi(v) { return cs(v) === 'Sí'; }
function normPerfil(v) { const t = cs(v).toLowerCase(); return (t === 'supervisora' || t === 'supervisor') ? 'Supervisora' : 'Limpieza'; }

function headerOf(s) { return s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0].map(String); }
// Lee una hoja como objetos. Cada objeto trae _r (número de fila).
function readObjs(name) {
  const s = sh(name), n = s.getLastRow();
  if (n < 2) return [];
  const head = headerOf(s);
  return s.getRange(2, 1, n - 1, head.length).getValues().map((r, i) => {
    const o = { _r: i + 2 };
    head.forEach((h, j) => { o[h] = cs(r[j]); });
    return o;
  }).filter(o => o[head[0]] !== '');
}
function appendObj(name, obj) {
  const s = sh(name), head = headerOf(s);
  const row = head.map(h => obj[h] == null ? '' : String(obj[h]));
  s.getRange(s.getLastRow() + 1, 1, 1, row.length).setNumberFormat('@').setValues([row]);
}
function updateObj(name, rowNum, changes) {
  const s = sh(name), head = headerOf(s);
  Object.keys(changes).forEach(k => {
    const c = head.indexOf(k);
    if (c > -1) s.getRange(rowNum, c + 1).setNumberFormat('@').setValue(changes[k] == null ? '' : String(changes[k]));
  });
}
function rawRows(name) {
  const s = sh(name), n = s.getLastRow();
  if (n < 2) return [];
  return s.getRange(2, 1, n - 1, s.getLastColumn()).getValues();
}
function deleteRowsWhere(name, pred) {
  const s = sh(name), data = rawRows(name);
  let del = 0;
  for (let i = data.length - 1; i >= 0; i--) { if (pred(data[i])) { s.deleteRow(i + 2); del++; } }
  return del;
}
function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function getConfig(key) {
  const rows = rawRows(SH_CONFIG);
  for (let i = 0; i < rows.length; i++) if (cs(rows[i][0]) === key) return cs(rows[i][1]);
  return '';
}
function setConfig(key, val) {
  const rows = rawRows(SH_CONFIG);
  for (let i = 0; i < rows.length; i++) if (cs(rows[i][0]) === key) { sh(SH_CONFIG).getRange(i + 2, 2).setNumberFormat('@').setValue(String(val)); return; }
  sh(SH_CONFIG).appendRow([key, String(val), '']);
}
function cfgNum(key, def) { const n = parseInt(getConfig(key), 10); return isNaN(n) ? def : n; }

function auditoria(quien, perfil, accion, detalle, dispositivo) {
  appendObj(SH_AUDITORIA, { Fecha_Hora: fmt(new Date(), 'yyyy-MM-dd HH:mm:ss'), Quien: quien || '', Perfil: perfil || '', Accion: accion || '', Detalle: detalle || '', Dispositivo: String(dispositivo || '').slice(0, 180) });
}

// Registro inalterable: solo agrega filas.
function evento(tipo, refTipo, refId, actor, detalle, extra) {
  appendObj(SH_EVENTOS, {
    At: isoNow(), Tipo: tipo, Ref_Tipo: refTipo, Ref_Id: refId,
    Por_Codigo: actor.codigo || '', Por_Nombre: actor.nombre || '', Por_Perfil: actor.perfil || '',
    Detalle: detalle || '', Extra: extra ? JSON.stringify(extra) : ''
  });
}

/* ===================== BLOQUEO POR INTENTOS FALLIDOS ===================== */
// Cada celular manda un identificador propio (device). Tras N intentos fallidos ese celular queda bloqueado unos minutos.
// Si en 15 minutos hay muchos intentos fallidos en total (alguien probando códigos desde varios celulares),
// solo pueden entrar los celulares que ya entraron bien alguna vez.

function devKey(dev) { const d = String(dev || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 40); return d || 'anon'; }
function lockCheck(dev) {
  const c = CacheService.getScriptCache(), k = devKey(dev);
  const v = JSON.parse(c.get('lk_' + k) || '{}');
  if (v.until && Date.now() < v.until) {
    const min = Math.max(1, Math.ceil((v.until - Date.now()) / 60000));
    return 'Demasiados intentos con códigos equivocados. Espera ' + min + ' minuto' + (min === 1 ? '' : 's') + ' y vuelve a intentar.';
  }
  return '';
}
function globalAlarm() { return parseInt(CacheService.getScriptCache().get('lk_global') || '0', 10) >= 25; }
function knownDevices() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('devs') || '[]'); } catch (e) { return []; } }
function deviceBlockedByAlarm(dev) { return globalAlarm() && knownDevices().indexOf(devKey(dev)) === -1; }
function lockFail(dev, quien) {
  const c = CacheService.getScriptCache(), k = devKey(dev);
  const v = JSON.parse(c.get('lk_' + k) || '{}');
  v.n = (v.n || 0) + 1;
  const max = cfgNum('Intentos_Max', 5);
  if (v.n >= max) { v.until = Date.now() + cfgNum('Bloqueo_Min', 15) * 60000; v.n = 0; auditoria(quien || '?', '', 'Bloqueo por intentos', 'Celular bloqueado tras ' + max + ' intentos fallidos', k); }
  c.put('lk_' + k, JSON.stringify(v), 3600);
  const g = parseInt(c.get('lk_global') || '0', 10) + 1;
  c.put('lk_global', String(g), 900);
  if (g === 25) auditoria('Sistema', '', 'Alerta de seguridad', 'Muchos intentos fallidos de código en 15 minutos. Solo entran celulares conocidos.', '');
}
function lockOk(dev) {
  const k = devKey(dev);
  CacheService.getScriptCache().remove('lk_' + k);
  if (k === 'anon') return;
  const p = PropertiesService.getScriptProperties();
  const list = knownDevices();
  if (list.indexOf(k) === -1) { list.push(k); while (list.length > 400) list.shift(); p.setProperty('devs', JSON.stringify(list)); }
}

/* ===================== PERSONAL Y AUTORIZACIÓN ===================== */

function personas() {
  const out = {};
  rawRows(SH_PERSONAL).forEach(r => {
    const c = pad4(r[0]);
    if (c) out[c] = { codigo: c, nombre: cs(r[1]), activo: cs(r[2]) !== 'No', perfil: normPerfil(r[3]) };
  });
  return out;
}

// permitidos: perfiles que pueden usar la acción (por defecto Limpieza). null = cualquiera.
// Un código que no existe, sin nombre o apagado cuenta como intento fallido.
function auth(body, permitidos) {
  const raw = String(body.codigo == null ? '' : body.codigo).trim();
  const n = parseInt(raw, 10);
  let res;
  if (!/^\d{4}$/.test(raw) || n < 1 || n > MAX_CODIGO) res = { ok: false, tipo: 'no_existe', error: 'Ese código no existe. Revisa que sean 4 dígitos, del 0001 al 00' + MAX_CODIGO + '.' };
  else {
    const p = personas()[raw];
    if (!p || !p.nombre) res = { ok: false, tipo: 'sin_asignar', error: 'Ese código todavía no está asignado a nadie. Pídele el tuyo a Administración.' };
    else if (!p.activo) res = { ok: false, tipo: 'apagado', error: 'Ese código está apagado. Habla con Administración.' };
    else {
      const ok = permitidos === null ? PERFILES : (permitidos || ['Limpieza']);
      if (ok.indexOf(p.perfil) === -1) return { ok: false, tipo: 'perfil', error: 'Ese código es de otro perfil. Vuelve a entrar con tu código.' };
      if (deviceBlockedByAlarm(body.device)) return { ok: false, tipo: 'bloqueado', error: 'Por seguridad, este celular no puede entrar ahora. Intenta en 15 minutos o avisa a Administración.' };
      return { ok: true, codigo: raw, nombre: p.nombre, perfil: p.perfil };
    }
  }
  lockFail(body.device, 'Código ' + raw);
  return res;
}
function actorDe(a) { return { codigo: a.codigo, nombre: a.nombre, perfil: a.perfil }; }

function adminOk(body) {
  const adm = getConfig('Passcode_Admin');
  if (!adm || adm === 'CAMBIAR-ADMIN') return false;
  if (!body.admin_codigo) return false; // sin clave: no es un intento, solo no tiene permiso
  const ok = String(body.admin_codigo) === adm;
  if (!ok) lockFail(body.device, 'Administración');
  return ok;
}
function adminActor(body) { return { codigo: 'ADM', nombre: cleanTxt(body.usuario, 60) || 'Administración', perfil: 'Administración' }; }
// Gestión: Administración (clave) o Supervisora (su código). La Supervisora no ve ni maneja Reportes.
function gestion(body) {
  if (body.admin_codigo) return adminOk(body) ? adminActor(body) : null;
  if (body.codigo) { const a = auth(body, ['Supervisora']); return a.ok ? actorDe(a) : null; }
  return null;
}
function esSup(G) { return G && G.perfil === 'Supervisora'; }
function sinPermiso() { return { success: false, tipo: 'admin', error: 'Clave de Administración incorrecta. Vuelve a entrar.' }; }

/* ===================== ESPACIOS, PAUTAS Y FRECUENCIAS ===================== */

function diasDeFrecuencia(f) {
  const m = /^D[ií]as:\s*([1-7](?:\s*,\s*[1-7])*)\s*$/i.exec(String(f || '').trim());
  if (!m) return null;
  const s = {};
  m[1].split(',').forEach(x => { s[parseInt(x, 10)] = 1; });
  return Object.keys(s).map(Number).sort((a, b) => a - b);
}
function normFrecuencia(f) {
  f = String(f || '').trim();
  if (FRECUENCIAS.indexOf(f) > -1) return f;
  const d = diasDeFrecuencia(f);
  if (d && d.length === 7) return 'Todos los días';
  if (d && d.length) return 'Días: ' + d.join(',');
  return 'Todos los días';
}
function frecuenciaEnDia(f, u) { // u: 1 = lunes … 7 = domingo
  const d = diasDeFrecuencia(f);
  if (d) return d.indexOf(u) > -1;
  if (f === 'Lunes a viernes') return u <= 5;
  if (f === 'Fin de semana') return u >= 6;
  return true;
}
function diaSemana(d) { return parseInt(fmt(d || new Date(), 'u'), 10); }
function frecuenciaHoy(f) { return frecuenciaEnDia(f, diaSemana()); }

function splitTareas(v) { return String(v == null ? '' : v).split('\n').map(x => x.trim()).filter(Boolean); }
function plantillas() {
  return readObjs(SH_PLANTILLAS).map(p => ({ id: p.Id, nombre: p.Nombre, tipo: p.Tipo, frecuencia: normFrecuencia(p.Frecuencia), tareas: splitTareas(p.Tareas), orden: parseInt(p.Orden, 10) || 0, _r: p._r }))
    .sort((a, b) => a.orden - b.orden || (a.nombre < b.nombre ? -1 : 1));
}
const TORRE_ORD = { A: 1, B: 2, C: 3, D: 4, Z: 5 };
function espacioCmp(a, b) {
  const ta = TORRE_ORD[a.torre] || 9, tb = TORRE_ORD[b.torre] || 9;
  if (ta !== tb) return ta - tb;
  const pa = parseInt(a.piso, 10), pb = parseInt(b.piso, 10);
  const xa = isNaN(pa) ? 999 : pa, xb = isNaN(pb) ? 999 : pb;
  if (xa !== xb) return xa - xb;
  return a.nombre < b.nombre ? -1 : a.nombre > b.nombre ? 1 : 0;
}
// Un espacio puede usar una plantilla (sus tareas vienen de ella y cambian cuando cambia la plantilla) o tener tareas propias.
function espacios(plMap) {
  if (!plMap) { plMap = {}; plantillas().forEach(p => { plMap[p.id] = p; }); }
  const asig = {};
  rawRows(SH_ASIGNACIONES).forEach(r => {
    const id = cs(r[0]), c = cs(r[1]) === '*' ? '*' : pad4(r[1]);
    if (id && c) (asig[id] = asig[id] || []).push(c);
  });
  const horas = horariosMap();
  return rawRows(SH_ESPACIOS).filter(r => cs(r[0])).map(r => {
    const pid = cs(r[9]), P = pid ? plMap[pid] : null;
    return {
      id: cs(r[0]), nombre: cs(r[1]), etiqueta: cs(r[2]), torre: cs(r[3]), piso: cs(r[4]), zona: cs(r[5]),
      frecuencia: normFrecuencia(cs(r[6])), activo: cs(r[7]) !== 'No',
      tareas: P ? P.tareas.slice() : splitTareas(r[8]), plantilla: P ? P.id : '', plantillaNombre: P ? P.nombre : '',
      asignados: asig[cs(r[0])] || [], horaLimite: horas[cs(r[0])] || ''
    };
  }).sort(espacioCmp);
}
function normHora(v) {
  const m = /^(\d{1,2})[:.](\d{2})/.exec(String(v == null ? '' : v).trim());
  if (!m || +m[1] > 23 || +m[2] > 59) return '';
  return ('0' + (+m[1])).slice(-2) + ':' + m[2];
}
function horariosMap() {
  const out = {};
  try { rawRows(SH_HORARIOS).forEach(r => { const h = normHora(cs(r[1])); if (cs(r[0]) && h) out[cs(r[0])] = h; }); } catch (e) { /* hoja aún no creada */ }
  return out;
}
function setHoraLimite(id, hora) {
  const h = normHora(hora);
  deleteRowsWhere(SH_HORARIOS, r => cs(r[0]) === id);
  if (h) { const s = sh(SH_HORARIOS); s.getRange(s.getLastRow() + 1, 1, 1, 2).setNumberFormat('@').setValues([[id, h]]); }
}

/* ---------- ausencias: reparto de la pauta del día ---------- */
function ausenciasDe(fecha) {
  if (fecha === hoyStr()) aplicarPermisosHoy();
  let rows = [];
  try { rows = readObjs(SH_AUSENCIAS); } catch (e) { return []; }
  return rows.filter(r => r.Fecha === fecha).map(r => { let rep = {}; try { rep = JSON.parse(r.Reparto || '{}'); } catch (e) {} return { codigo: pad4(r.Codigo), nombre: r.Nombre, reparto: rep, por: r.Marcada_Por, _r: r._r }; });
}
// Copia de los espacios con las asignaciones de ese día: sin las personas ausentes y con quien las cubre.
function conAusencias(esp, fecha, aus) {
  aus = aus || ausenciasDe(fecha);
  if (!aus.length) return esp;
  const fuera = {}, cubre = {};
  aus.forEach(a => { fuera[a.codigo] = a.nombre || a.codigo; Object.keys(a.reparto).forEach(id => { const c = pad4(a.reparto[id]); if (c && c !== '0000') (cubre[id] = cubre[id] || []).push({ c: c, de: a.nombre || a.codigo }); }); });
  return esp.map(e => {
    const quita = e.asignados.some(c => fuera[c]), suma = cubre[e.id];
    if (!quita && !suma) return e;
    const asg = e.asignados.filter(c => !fuera[c]), cubreDe = {};
    (suma || []).forEach(x => { if (!fuera[x.c] && asg.indexOf(x.c) === -1 && asg.indexOf('*') === -1) asg.push(x.c); cubreDe[x.c] = x.de; });
    return Object.assign({}, e, { asignados: asg, cubreDe: cubreDe, ausentes: e.asignados.filter(c => fuera[c]).map(c => fuera[c]) });
  });
}
function cumplDe(fecha) {
  return rawRows(SH_CUMPLIMIENTO).filter(r => cs(r[0]).slice(0, 10) === fecha).map(r => ({ codigo: pad4(r[1]), ref: cs(r[3]), hora: cs(r[5]) }));
}

/* ---------- tareas puntuales ---------- */

function tareaOut(t) {
  return { id: t.Id, grupo: t.Grupo, creada: t.Creada_At, fecha: t.Fecha, hora: t.Hora, codigo: t.Codigo, texto: t.Texto, espacio: t.Espacio_Id,
    por: t.Creado_Por, porPerfil: t.Creado_Perfil, urgente: esSi(t.Urgente), estado: t.Estado, recibida: t.Recibida_At, asignada: t.Asignada_At,
    asignadaPor: t.Asignada_Por, vista: t.Vista_At, hecha: t.Hecha_At, avisoTel: esSi(t.Aviso_Tel), avisoTelHora: t.Aviso_Tel_Hora };
}
// Tareas visibles para el personal: asignadas o vistas de los últimos 7 días + las hechas hoy.
function tareasVisibles(todas) {
  const hoy = hoyStr();
  const corte = fmt(new Date(Date.now() - 7 * 86400000), 'yyyy-MM-dd');
  return todas.filter(t => {
    if (t.Estado === 'Asignada' || t.Estado === 'Vista') return t.Fecha >= corte;
    if (t.Estado === 'Hecha') return t.Hecha_At.slice(0, 10) === hoy;
    return false;
  });
}

function pautaDe(codigo, esp, cumpl, tareas) {
  const hechos = {};
  cumpl.forEach(c => { if (c.codigo === codigo) hechos[c.ref] = true; });
  const e = esp.filter(x => x.activo && x.tareas.length && frecuenciaHoy(x.frecuencia) &&
    (x.asignados.indexOf('*') > -1 || x.asignados.indexOf(codigo) > -1)).map(x => ({
    id: x.id, nombre: x.nombre, etiqueta: x.etiqueta, frecuencia: x.frecuencia, horaLimite: x.horaLimite || '', cubre: (x.cubreDe && x.cubreDe[codigo]) || '',
    tareas: x.tareas.map((t, i) => ({ i: i, t: t, hecho: !!hechos['E:' + x.id + ':' + i] }))
  }));
  e.sort((a, b) => (a.horaLimite ? 0 : 1) - (b.horaLimite ? 0 : 1) || (a.horaLimite < b.horaLimite ? -1 : a.horaLimite > b.horaLimite ? 1 : 0));
  const pun = tareasVisibles(tareas).filter(t => t.Codigo === codigo)
    .sort((a, b) => (esSi(b.Urgente) ? 1 : 0) - (esSi(a.Urgente) ? 1 : 0) || (a.Creada_At < b.Creada_At ? -1 : 1))
    .map(t => ({ id: t.Id, texto: t.Texto, hora: t.Hora, urgente: esSi(t.Urgente), visto: !!t.Vista_At, hecho: t.Estado === 'Hecha', por: t.Creado_Perfil }));
  return { espacios: e, puntuales: pun };
}

/* ===================== PERSONAL DE LIMPIEZA ===================== */

function aseoLogin(body) {
  const a = auth(body, null);
  if (!a.ok) {
    auditoria('Código ' + (body.codigo || '?'), '', 'Ingreso fallido', a.tipo, body.userAgent);
    return { success: false, error: a.error, tipo: a.tipo };
  }
  lockOk(body.device);
  auditoria(a.nombre + ' (' + a.codigo + ')', a.perfil, 'Ingreso', 'Inicio de sesión', body.userAgent);
  return { success: true, codigo: a.codigo, nombre: a.nombre, perfil: a.perfil };
}

/* ===================== UBICACIÓN AL INGRESAR ===================== */
// Se registra solo al entrar con el código y la primera vez que se abre la app cada día. Nunca durante la jornada.
const SH_INGRESOS = 'Ingresos';
function distanciaM(lat1, lng1, lat2, lng2) {
  const R = 6371000, r = Math.PI / 180, dLa = (lat2 - lat1) * r, dLo = (lng2 - lng1) * r;
  const a = Math.sin(dLa / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLo / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}
function ubicacionComunidad() {
  const lat = parseFloat(getConfig('Ubicacion_Lat')), lng = parseFloat(getConfig('Ubicacion_Lng'));
  return isNaN(lat) || isNaN(lng) ? null : { lat: lat, lng: lng, radio: cfgNum('Ubicacion_Radio_m', 300) };
}
function estadoUbicacion(lat, lng, prec) {
  const C = ubicacionComunidad();
  if (!C) return { dist: '', estado: 'Ubicación registrada' };
  const d = distanciaM(C.lat, C.lng, lat, lng);
  if (d <= C.radio + Math.min(prec || 0, 150)) return { dist: d, estado: 'En la comunidad' };
  return { dist: d, estado: 'Fuera de la comunidad' };
}
function aseoUbicacion(body) {
  const a = auth(body);
  if (!a.ok) return { success: false, error: a.error, tipo: a.tipo };
  const hoy = hoyStr(), now = new Date();
  const motivo = body.motivo === 'codigo' ? 'Ingreso con código' : 'Primera apertura del día';
  const previos = readObjs(SH_INGRESOS).filter(r => r.Fecha === hoy && r.Codigo === a.codigo);
  if (previos.length >= 4) return { success: true, omitido: true };
  if (motivo !== 'Ingreso con código' && previos.some(r => r.Lat)) return { success: true, omitido: true };
  const lat = parseFloat(body.lat), lng = parseFloat(body.lng), prec = Math.round(parseFloat(body.precision) || 0);
  let fila;
  if (!isNaN(lat) && !isNaN(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
    const e = estadoUbicacion(lat, lng, prec);
    fila = { Lat: lat.toFixed(6), Lng: lng.toFixed(6), Precision_m: String(prec), Distancia_m: String(e.dist), Estado: e.estado };
  } else {
    fila = { Lat: '', Lng: '', Precision_m: '', Distancia_m: '', Estado: body.estado === 'denegado' ? 'No dio permiso de ubicación' : 'Sin ubicación (GPS apagado o sin señal)' };
  }
  appendObj(SH_INGRESOS, Object.assign({ At: fmt(now, 'yyyy-MM-dd HH:mm:ss'), Fecha: hoy, Hora: fmt(now, 'HH:mm'), Codigo: a.codigo, Nombre: a.nombre, Motivo: motivo }, fila));
  return { success: true, estado: fila.Estado };
}
// El último ingreso de hoy de cada persona (el que tiene ubicación, si hay alguno).
function ingresosHoy() {
  const hoy = hoyStr(), m = {};
  readObjs(SH_INGRESOS).filter(r => r.Fecha === hoy).forEach(r => {
    const x = { hora: r.Hora, estado: r.Estado, lat: r.Lat, lng: r.Lng, precision: r.Precision_m, distancia: r.Distancia_m, motivo: r.Motivo };
    if (!m[r.Codigo] || r.Lat || !m[r.Codigo].lat) m[r.Codigo] = x;
  });
  return m;
}
function ubicacionFijar(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const lat = parseFloat(body.lat), lng = parseFloat(body.lng);
  if (isNaN(lat) || isNaN(lng)) return { success: false, error: 'No llegó una ubicación válida' };
  setConfig('Ubicacion_Lat', lat.toFixed(6)); setConfig('Ubicacion_Lng', lng.toFixed(6));
  auditoria(GA.nombre, GA.perfil, 'Ubicación de la comunidad', lat.toFixed(5) + ', ' + lng.toFixed(5) + ' (±' + Math.round(parseFloat(body.precision) || 0) + ' m)', body.userAgent);
  return { success: true, lat: lat, lng: lng };
}

function estadoParaPersonal(r) {
  if (r.Estado === 'Nuevo') return 'Enviado';
  if (r.Estado === 'Recibido') return 'Recibido';
  if (r.Estado === 'Derivado') return 'Derivado a mantención';
  if (r.Estado === 'Resuelto') return 'Resuelto por Administración';
  if (r.Estado === 'Descartado') return 'Cerrado';
  return r.Estado;
}

function aseoHome(body) {
  const a = auth(body);
  if (!a.ok) return { success: false, error: a.error, tipo: a.tipo };
  const ausHoy = ausenciasDe(hoyStr());
  const pauta = pautaDe(a.codigo, conAusencias(espacios(), hoyStr(), ausHoy), cumplDe(hoyStr()), readObjs(SH_TAREAS));
  pauta.ausente = ausHoy.some(x => x.codigo === a.codigo);
  const reportes = readObjs(SH_REPORTES).filter(r => r.Codigo === a.codigo).slice(-40).reverse().map(r => ({
    id: r.Id, torre: r.Torre, piso: r.Piso, zona: r.Zona, categoria: r.Categoria, fecha: r.Reportado_At, urgente: esSi(r.Urgente), estado: estadoParaPersonal(r)
  }));
  purgaRespaldosDiaria();
  const miAyuda = rowsDe(SH_AYUDA).filter(r => r.Codigo === a.codigo && (r.Estado === 'Nueva' || r.Estado === 'En camino')).map(ayudaOut);
  const lic = permisosRows().filter(p => pad4(p.Codigo) === a.codigo && p.Desde <= hoyStr() && p.Hasta >= hoyStr())[0];
  return { success: true, codigo: a.codigo, nombre: a.nombre, hoy: hoyStr(), pauta: pauta, reportes: reportes, fotos: respaldosDe(hoyStr(), a.codigo), respaldoDias: respaldoDias(),
    avisos: avisosDe(a.codigo), ayuda: miAyuda, telAyuda: getConfig('Telefono_Ayuda'), estrellas: estrellasDe(a.codigo), licencia: lic ? { tipo: lic.Tipo, hasta: lic.Hasta } : null };
}

function nextReporteId() {
  const n = cfgNum('Contador_Reporte', 0) + 1;
  setConfig('Contador_Reporte', n);
  return 'LIM-' + ('000000' + n).slice(-6);
}

function aseoReport(body) {
  const a = auth(body);
  if (!a.ok) return { success: false, error: a.error, tipo: a.tipo };
  if (TORRES_OK.indexOf(body.torre) === -1) return { success: false, error: 'Lugar no válido' };
  const categoria = CATEGORIAS_OK.indexOf(body.categoria) > -1 ? body.categoria : 'OTROS';
  const cid = String(body.cid || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
  return withLock(() => {
    if (cid) {
      const prev = readObjs(SH_REPORTES).filter(r => r.Cid === cid)[0];
      if (prev) return { success: true, id: prev.Id, folio: prev.Id, duplicado: true };
    }
    const id = nextReporteId();
    let fotoId = '', fotoUrl = '';
    if (body.foto_base64) { try { const f = savePhoto(body.foto_base64, body.foto_mime, id); fotoId = f.id; fotoUrl = f.url; } catch (e) { /* sin foto */ } }
    const piso = parseInt(body.piso, 10);
    const urg = !!body.urgente;
    const at = isoNow();
    appendObj(SH_REPORTES, {
      Id: id, Cid: cid, Reportado_At: at, Codigo: a.codigo, Nombre: a.nombre, Torre: body.torre,
      Piso: body.torre === 'Común' || isNaN(piso) ? '' : String(piso), Zona: cleanTxt(body.origen, 80), Espacio_Id: cleanTxt(body.espacio, 20).replace(/[^A-Za-z0-9]/g, ''),
      Categoria: categoria, Categoria_Origen: cleanTxt(body.categoria_origen || body.categoria, 60), Detalle: cleanTxt(body.detalle, 500),
      Urgente: si(urg), Foto_Id: fotoId, Foto_Url: fotoUrl, Estado: 'Nuevo',
      Aviso_Tel: si(body.aviso_tel), Aviso_Tel_Hora: body.aviso_tel ? at : ''
    });
    evento('reportado', 'reporte', id, actorDe(a), (urg ? '[URGENTE] ' : '') + categoria + ' · ' + body.torre, { foto: !!fotoId, cid: cid });
    if (urg) notificar({ perfiles: ['Administración'] }, '🚨 ' + categoria + ' · Torre ' + body.torre, 'Reporte urgente' + (body.detalle ? ' · ' + cleanTxt(body.detalle, 100) : ''), 'rep-' + id);
    if (body.aviso_tel) evento('aviso_telefono', 'reporte', id, actorDe(a), 'Avisó por teléfono a Administración', { hora: at });
    return { success: true, id: id, folio: id };
  });
}

function aseoSpace(body) {
  const a = auth(body);
  if (!a.ok) return { success: false, error: a.error, tipo: a.tipo };
  lockOk(body.device);
  const e = espacios().filter(x => x.id === String(body.espacio))[0];
  if (!e || !e.activo) return { success: false, tipo: 'sin_espacio', error: 'Ese espacio no existe o fue desactivado. Avísale a Administración.' };
  const hechos = {};
  cumplDe(hoyStr()).forEach(c => { if (c.codigo === a.codigo) hechos[c.ref] = true; });
  return {
    success: true, codigo: a.codigo, nombre: a.nombre,
    espacio: { id: e.id, nombre: e.nombre, etiqueta: e.etiqueta, frecuencia: e.frecuencia, horaLimite: e.horaLimite || '', loc: { torre: e.torre, piso: e.piso, zona: e.zona },
      tareas: e.tareas.map((t, i) => ({ i: i, t: t, hecho: !!hechos['E:' + e.id + ':' + i] })) },
    fotos: (respaldosDe(hoyStr(), a.codigo)['E:' + e.id] || []), respaldoDias: respaldoDias()
  };
}

// Marca o desmarca una tarea de pauta (E:espacio:i) o una tarea puntual (T:id).
function aseoCheck(body) {
  const a = auth(body);
  if (!a.ok) return { success: false, error: a.error, tipo: a.tipo };
  const ref = String(body.ref || '');
  if (!/^(E:[A-Za-z0-9]+:\d+|T:[A-Za-z0-9]+)$/.test(ref)) return { success: false, error: 'Tarea no válida' };
  return withLock(() => {
    if (ref.indexOf('T:') === 0) {
      const t = readObjs(SH_TAREAS).filter(x => x.Id === ref.slice(2) && x.Codigo === a.codigo)[0];
      if (!t) return { success: false, error: 'Esa tarea ya no está' };
      if (t.Estado === 'Anulada') return { success: true, anulada: true };
      if (body.hecho) {
        if (t.Estado === 'Hecha') return { success: true };
        if (esSi(t.Urgente) && !t.Vista_At) return { success: false, error: 'Primero toca “La vi, voy”.' };
        const at = isoNow();
        updateObj(SH_TAREAS, t._r, { Estado: 'Hecha', Hecha_At: at });
        evento('tarea_hecha', 'tarea', t.Id, actorDe(a), cleanTxt(t.Texto, 120));
      } else {
        if (t.Estado !== 'Hecha') return { success: true };
        if (esSi(t.Urgente)) return { success: false, error: 'Una tarea urgente hecha no se puede desmarcar.' };
        updateObj(SH_TAREAS, t._r, { Estado: t.Vista_At ? 'Vista' : 'Asignada', Hecha_At: '' });
        evento('tarea_desmarcada', 'tarea', t.Id, actorDe(a), cleanTxt(t.Texto, 120));
      }
      return { success: true };
    }
    const hoy = hoyStr(), rows = rawRows(SH_CUMPLIMIENTO);
    let idx = -1;
    for (let i = 0; i < rows.length; i++) {
      if (cs(rows[i][0]).slice(0, 10) === hoy && pad4(rows[i][1]) === a.codigo && cs(rows[i][3]) === ref) { idx = i; break; }
    }
    if (body.hecho) { if (idx < 0) appendObj(SH_CUMPLIMIENTO, { Fecha: hoy, Codigo: a.codigo, Nombre: a.nombre, Ref: ref, Texto: String(body.texto || '').slice(0, 200), Hora: horaStr() }); }
    else if (idx >= 0) sh(SH_CUMPLIMIENTO).deleteRow(idx + 2);
    return { success: true };
  });
}

// La persona confirma que vio una tarea (obligatorio en las urgentes antes de marcarla hecha).
function aseoVisto(body) {
  const a = auth(body);
  if (!a.ok) return { success: false, error: a.error, tipo: a.tipo };
  return withLock(() => {
    const t = readObjs(SH_TAREAS).filter(x => x.Id === String(body.id || '') && x.Codigo === a.codigo)[0];
    if (!t) return { success: false, error: 'Esa tarea ya no está' };
    if (t.Vista_At || t.Estado === 'Anulada') return { success: true };
    const at = isoNow();
    updateObj(SH_TAREAS, t._r, { Vista_At: at, Estado: t.Estado === 'Hecha' ? 'Hecha' : 'Vista' });
    evento('tarea_vista', 'tarea', t.Id, actorDe(a), cleanTxt(t.Texto, 120));
    return { success: true };
  });
}

/* ===================== FOTOS ===================== */

function getPhotoFolder() {
  const id = getConfig('Drive_Folder_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* recrear */ } }
  const folder = DriveApp.createFolder(getConfig('Drive_Folder_Name') || 'Fotos Limpieza JDVM');
  setConfig('Drive_Folder_ID', folder.getId());
  return folder;
}
function savePhoto(base64, mime, prefix) {
  const bytes = Utilities.base64Decode(base64);
  const blob = Utilities.newBlob(bytes, mime || 'image/jpeg', prefix + '_' + new Date().getTime() + '.jpg');
  const file = getPhotoFolder().createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { id: file.getId(), url: urlFoto(file.getId()) };
}

/* ===================== FOTOS DE RESPALDO (se borran solas) ===================== */

function respaldoDias() { const n = parseInt(getConfig('Respaldo_Dias'), 10); return n > 0 && n <= 365 ? n : RESPALDO_DIAS_DEF; }
function getRespaldoFolder() {
  const id = getConfig('Drive_Respaldo_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* recrear */ } }
  const folder = getPhotoFolder().createFolder('Respaldos del personal (se borran solas)');
  setConfig('Drive_Respaldo_ID', folder.getId());
  return folder;
}
// Fotos de un día, por persona (o de todos si codigo es ''): { ref: [{url, hora, por}] }
function respaldosDe(fecha, codigo) {
  const out = {};
  let rows = [];
  try { rows = readObjs(SH_RESPALDOS); } catch (e) { return out; }
  rows.forEach(r => {
    if (r.Fecha !== fecha || (codigo && r.Codigo !== codigo)) return;
    (out[r.Ref] = out[r.Ref] || []).push({ id: r.Id, url: r.Foto_Url, hora: r.At.slice(11, 16), por: r.Nombre });
  });
  return out;
}
// El personal sube una foto de respaldo al terminar un espacio (E:<id>) o una tarea puntual (T:<id>).
function aseoRespaldo(body) {
  const a = auth(body);
  if (!a.ok) return { success: false, error: a.error, tipo: a.tipo };
  const ref = String(body.ref || '');
  if (!/^(E|T):[A-Za-z0-9]+$/.test(ref)) return { success: false, error: 'Lugar no válido' };
  const b64 = String(body.foto_base64 || '');
  if (!b64) return { success: false, error: 'Falta la foto' };
  if (b64.length > RESPALDO_MAX_B64) return { success: false, error: 'La foto es muy pesada' };
  const cid = cleanTxt(body.cid || '', 40);
  let lugar = '';
  if (ref[0] === 'E') {
    const e = espacios().filter(x => x.id === ref.slice(2))[0];
    if (!e) return { success: false, error: 'Ese espacio ya no está' };
    lugar = e.etiqueta || e.nombre;
  } else {
    const t = readObjs(SH_TAREAS).filter(x => x.Id === ref.slice(2) && x.Codigo === a.codigo)[0];
    if (!t) return { success: false, error: 'Esa tarea ya no está' };
    lugar = cleanTxt(t.Texto, 120);
  }
  if (cid) { const prev = readObjs(SH_RESPALDOS).filter(r => r.Id === cid)[0]; if (prev) return { success: true, id: prev.Id, url: prev.Foto_Url, duplicado: true }; }
  const id = cid || ('f' + new Date().getTime().toString(36) + Math.floor(Math.random() * 1296).toString(36));
  let file;
  try {
    const blob = Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg', a.codigo + '_' + fmt(new Date(), 'yyyyMMdd_HHmmss') + '.jpg');
    file = getRespaldoFolder().createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) { return { success: false, error: 'No se pudo guardar la foto. Intenta de nuevo.' }; }
  const url = urlFoto(file.getId());
  return withLock(() => {
    appendObj(SH_RESPALDOS, { Id: id, At: isoNow(), Fecha: hoyStr(), Codigo: a.codigo, Nombre: a.nombre, Ref: ref, Lugar: lugar, Foto_Id: file.getId(), Foto_Url: url });
    return { success: true, id: id, url: url };
  });
}
// Borra las fotos de respaldo más antiguas que Respaldo_Dias (archivo a la papelera de Drive + fila). Máx. 150 por pasada.
function limpiarRespaldos() {
  const dias = respaldoDias();
  const corte = fmt(new Date(Date.now() - dias * 86400000), 'yyyy-MM-dd');
  let rows;
  try { rows = rawRows(SH_RESPALDOS); } catch (e) { return 0; }
  const ci = COLS.Respaldos;
  const iF = ci.indexOf('Fecha'), iId = ci.indexOf('Foto_Id');
  let n = 0;
  rows.forEach(r => {
    if (n >= 150 || !(cs(r[iF]) && cs(r[iF]) < corte)) return;
    try { DriveApp.getFileById(cs(r[iId])).setTrashed(true); } catch (e) { /* ya no estaba */ }
    n++;
  });
  if (n) withLock(() => { let k = 0; deleteRowsWhere(SH_RESPALDOS, r => { if (k < n && cs(r[iF]) && cs(r[iF]) < corte) { k++; return true; } return false; }); });
  return n;
}
// Una vez al día, aprovechando el uso normal de la app (no requiere activadores).
function purgaRespaldosDiaria() {
  try {
    const props = PropertiesService.getScriptProperties(), hoy = hoyStr();
    if (props.getProperty('respaldo_purga') === hoy) return;
    props.setProperty('respaldo_purga', hoy);
    limpiarRespaldos();
  } catch (e) { /* no bloquea la app */ }
}

/* ===================== TAREAS: CREAR, ASIGNAR ===================== */

function nuevaTareaId(i) { return 't' + new Date().getTime().toString(36) + (i || 0) + Math.floor(Math.random() * 36).toString(36); }

// Crea tareas puntuales. destino: '*' (todo Limpieza), un código, o 'sup' (urgente que la Supervisora debe asignar).
function crearTareas(body, actor, origenPerfil) {
  const texto0 = cleanTxt(body.texto, 200);
  if (!texto0) return { success: false, error: 'Escribe la tarea' };
  let texto = texto0, espId = '';
  if (body.espacio) {
    const e = espacios().filter(x => x.id === String(body.espacio))[0];
    if (e) { texto = (e.nombre + ': ' + texto0).slice(0, 260); espId = e.id; }
  }
  const urg = !!body.urgente;
  const pers = personas();
  const destino = String(body.destino || '');
  let dest = [];
  if (destino === 'sup') {
    if (!urg) return { success: false, error: 'Solo las tareas urgentes pasan por la Supervisora' };
    dest = [''];
  } else if (destino === '*') {
    if (urg) return { success: false, error: 'Una tarea urgente se asigna a una sola persona' };
    dest = Object.keys(pers).filter(c => pers[c].nombre && pers[c].activo && pers[c].perfil === 'Limpieza');
  } else {
    const c = pad4(destino);
    if (!pers[c] || !pers[c].nombre) return { success: false, error: 'Ese código no tiene nombre asignado' };
    if (pers[c].perfil !== 'Limpieza') return { success: false, error: 'Las tareas se envían solo a personal de limpieza' };
    if (!pers[c].activo) return { success: false, error: 'Ese código está apagado' };
    dest = [c];
  }
  if (!dest.length) return { success: false, error: 'No hay personas activas' };
  const at = isoNow(), grupo = dest.length > 1 ? 'g' + new Date().getTime().toString(36) : '';
  const aviso = !!body.aviso_tel;
  const ids = [];
  withLock(() => {
    dest.forEach((c, i) => {
      const id = nuevaTareaId(i);
      ids.push(id);
      appendObj(SH_TAREAS, {
        Id: id, Grupo: grupo, Creada_At: at, Fecha: hoyStr(), Hora: horaStr(), Codigo: c, Texto: texto, Espacio_Id: espId,
        Creado_Por: actor.nombre, Creado_Perfil: origenPerfil, Urgente: si(urg), Estado: c ? 'Asignada' : 'Por asignar',
        Asignada_At: c ? at : '', Asignada_Por: c ? actor.nombre : '', Aviso_Tel: si(aviso), Aviso_Tel_Hora: aviso ? horaAIso(body.aviso_tel_hora) : ''
      });
      evento('tarea_creada', 'tarea', id, actor, (urg ? '[URGENTE] ' : '') + texto.slice(0, 120), { destino: c ? c : 'Supervisora', grupo: grupo });
      if (c) evento('tarea_asignada', 'tarea', id, actor, 'Asignada a ' + c + ' · ' + pers[c].nombre, { a: c });
      if (c && urg) notificar({ codigos: [c] }, '🚨 ' + texto, 'Tarea urgente · Toca para verla', 'tarea-' + id);
      if (!c) notificar({ perfiles: ['Supervisora'] }, '🚨 ' + texto, 'Urgente por asignar · Toca para asignarla', 'tarea-' + id);
      if (aviso) evento('aviso_telefono', 'tarea', id, actor, 'Avisó por teléfono' + (c ? '' : ' a la Supervisora'), { hora: horaAIso(body.aviso_tel_hora) });
    });
  });
  return { success: true, n: dest.length, ids: ids, porAsignar: !dest[0] };
}

function asignarTarea(id, para, actor) {
  const pers = personas(), c = pad4(para);
  if (!pers[c] || !pers[c].nombre || pers[c].perfil !== 'Limpieza' || !pers[c].activo) return { success: false, error: 'Elige una persona de limpieza activa' };
  return withLock(() => {
    const t = readObjs(SH_TAREAS).filter(x => x.Id === String(id || ''))[0];
    if (!t) return { success: false, error: 'No encontré esa tarea' };
    if (t.Estado !== 'Por asignar') return { success: false, error: 'Esa tarea ya fue asignada' + (t.Asignada_Por ? ' por ' + t.Asignada_Por : '') };
    updateObj(SH_TAREAS, t._r, { Codigo: c, Estado: 'Asignada', Asignada_At: isoNow(), Asignada_Por: actor.nombre });
    evento('tarea_asignada', 'tarea', t.Id, actor, 'Asignada a ' + c + ' · ' + pers[c].nombre, { a: c });
    notificar({ codigos: [c] }, (esSi(t.Urgente) ? '🚨 ' : '📋 ') + t.Texto, (esSi(t.Urgente) ? 'Tarea urgente' : 'Tarea nueva') + ' · Toca para verla', 'tarea-' + t.Id);
    return { success: true, id: t.Id, para: pers[c].nombre };
  });
}

/* ===================== SUPERVISORA ===================== */

function supAuth(body) {
  if (body.admin_codigo) {
    if (adminOk(body)) return { ok: true, admin: true, codigo: 'ADM', nombre: cleanTxt(body.usuario, 60) || 'Administración', perfil: 'Administración' };
    return { ok: false, tipo: 'admin', error: 'Clave de Administración incorrecta' };
  }
  return auth(body, ['Supervisora']);
}

function detallePersona(codigo, esp, cumpl, tareas) {
  const hechos = {};
  cumpl.forEach(c => { if (c.codigo === codigo) hechos[c.ref] = c.hora || '—'; });
  const out = [];
  esp.forEach(e => {
    if (!(e.activo && e.tareas.length && frecuenciaHoy(e.frecuencia) && (e.asignados.indexOf('*') > -1 || e.asignados.indexOf(codigo) > -1))) return;
    e.tareas.forEach((t, i) => { const h = hechos['E:' + e.id + ':' + i]; out.push({ esp: e.nombre, t: t, hecho: !!h, hora: h && h !== '—' ? h : '' }); });
  });
  tareasVisibles(tareas).filter(t => t.Codigo === codigo).forEach(t => {
    out.push({ esp: esSi(t.Urgente) ? 'Tarea urgente' : 'Tarea puntual', t: t.Texto, hecho: t.Estado === 'Hecha', hora: t.Estado === 'Hecha' ? t.Hecha_At.slice(11, 16) : '' });
  });
  return out;
}

function supList(body) {
  const a = supAuth(body);
  if (!a.ok) return { success: false, error: a.error, tipo: a.tipo };
  if (!a.admin) lockOk(body.device);
  const pers = personas(), esp = espacios(), cumpl = cumplDe(hoyStr());
  let tareas = readObjs(SH_TAREAS);
  // La Supervisora recibe las urgentes por asignar: queda registrado la primera vez que las ve en su pantalla.
  if (!a.admin) {
    const nuevas = tareas.filter(t => t.Estado === 'Por asignar' && !t.Recibida_At);
    if (nuevas.length) withLock(() => {
      const at = isoNow();
      nuevas.forEach(t => { updateObj(SH_TAREAS, t._r, { Recibida_At: at }); t.Recibida_At = at; evento('tarea_recibida', 'tarea', t.Id, actorDe(a), cleanTxt(t.Texto, 120)); });
    });
  }
  const limpieza = Object.keys(pers).filter(c => pers[c].nombre && pers[c].activo && pers[c].perfil === 'Limpieza').sort();
  const ingH = ingresosHoy();
  const cumplimiento = limpieza.map(c => ({ codigo: c, nombre: pers[c].nombre, tareas: detallePersona(c, esp, cumpl, tareas), ingreso: ingH[c] || null }));
  const hoy = hoyStr();
  const porAsignar = tareas.filter(t => t.Estado === 'Por asignar').map(tareaOut);
  const urgentesHoy = tareas.filter(t => esSi(t.Urgente) && t.Estado !== 'Por asignar' && t.Estado !== 'Anulada' && (t.Fecha === hoy || t.Estado !== 'Hecha'))
    .map(t => Object.assign(tareaOut(t), { para: pers[t.Codigo] ? pers[t.Codigo].nombre : t.Codigo })).reverse();
  // Tareas no urgentes enviadas, agrupadas por envío
  const grupos = {}, orden = [];
  tareasVisibles(tareas).filter(t => !esSi(t.Urgente)).forEach(t => {
    if (!pers[t.Codigo]) return;
    const k = t.Grupo || t.Id;
    if (!grupos[k]) { grupos[k] = { texto: t.Texto, hora: t.Hora, fecha: t.Fecha, codigos: [], total: 0, ok: 0, por: t.Creado_Por }; orden.push(k); }
    grupos[k].codigos.push(t.Codigo); grupos[k].total++; if (t.Estado === 'Hecha') grupos[k].ok++;
  });
  const enviadas = orden.map(k => {
    const g = grupos[k];
    g.para = g.total === 1 ? (pers[g.codigos[0]].nombre || g.codigos[0]) : 'Varias personas (' + g.total + ')';
    delete g.codigos; return g;
  }).reverse();
  return {
    success: true, nombre: a.nombre, hoy: hoy, ahora: isoNow(),
    personal: limpieza.map(c => ({ codigo: c, nombre: pers[c].nombre })),
    cumplimiento: cumplimiento, ubicacion: ubicacionComunidad(), enviadas: enviadas, porAsignar: porAsignar, urgentes: urgentesHoy,
    espacios: esp.map(e => ({ id: e.id, nombre: e.nombre, etiqueta: e.etiqueta, torre: e.torre, piso: e.piso, zona: e.zona, activo: e.activo, frecuencia: e.frecuencia, tareas: e.tareas, asignados: e.asignados, plantilla: e.plantilla, plantillaNombre: e.plantillaNombre, horaLimite: e.horaLimite }))
  };
}

function supSendTask(body) {
  const a = supAuth(body);
  if (!a.ok) return { success: false, error: a.error, tipo: a.tipo };
  const destino = body.para === '*' ? '*' : String(body.para || '');
  return crearTareas(Object.assign({}, body, { destino: destino }), actorDe(a), a.admin ? 'Administración' : 'Supervisora');
}

function supAsignar(body) {
  const a = supAuth(body);
  if (!a.ok) return { success: false, error: a.error, tipo: a.tipo };
  return asignarTarea(body.id, body.para, actorDe(a));
}

// La Supervisora cambia solo tareas, frecuencia y asignaciones de un espacio que ya existe.
function supSaveEspacio(body) {
  const a = supAuth(body);
  if (!a.ok) return { success: false, error: a.error, tipo: a.tipo };
  const e = body.espacio || {};
  const e0 = espacios().filter(x => x.id === String(e.id))[0];
  if (!e0) return { success: false, error: 'Ese espacio no existe' };
  const pers = personas();
  const asignados = (e.asignados || []).map(c => c === '*' ? '*' : pad4(c)).filter(c => c === '*' || (pers[c] && pers[c].nombre && pers[c].perfil === 'Limpieza'));
  const merged = Object.assign({}, e0, { tareas: e.tareas, frecuencia: e.frecuencia, asignados: asignados, horaLimite: e.horaLimite !== undefined ? e.horaLimite : e0.horaLimite });
  return saveEspacioCore(merged, a.nombre + (a.admin ? '' : ' (Supervisora ' + a.codigo + ')'), a.perfil, body);
}

function supBulkAsignar(body) {
  const a = supAuth(body);
  if (!a.ok) return { success: false, error: a.error, tipo: a.tipo };
  return bulkAsignarCore(body, a.nombre + (a.admin ? '' : ' (Supervisora ' + a.codigo + ')'), a.perfil);
}

function saveEspacioCore(e, actorTxt, perfil, body) {
  const nombre = cleanTxt(e.nombre, 80);
  if (!nombre) return { success: false, error: 'Falta el nombre del espacio' };
  let tareas = (e.tareas || []).map(t => cleanTxt(t, 160)).filter(Boolean).slice(0, 40);
  const frecuencia = normFrecuencia(e.frecuencia);
  const id = e.id ? String(e.id).replace(/[^A-Za-z0-9]/g, '') : 'e' + Utilities.getUuid().replace(/-/g, '').slice(0, 6);
  const plMap = {}; plantillas().forEach(p => { plMap[p.id] = p; });
  const P = e.plantilla ? plMap[String(e.plantilla)] : null;
  // Si las tareas son las mismas de la plantilla, sigue vinculado; si las cambiaste, el espacio queda con su propia lista.
  let link = '';
  if (P && (!e.tareas || tareas.join('\n') === P.tareas.join('\n'))) { link = P.id; tareas = P.tareas.slice(); }
  const vals = [id, nombre, cleanTxt(e.etiqueta, 100), ['A', 'B', 'C', 'D', 'Z'].indexOf(String(e.torre)) > -1 ? String(e.torre) : '',
    String(e.piso == null ? '' : e.piso).replace(/[^0-9-]/g, '').slice(0, 3), cleanTxt(e.zona, 60), frecuencia, e.activo === false ? 'No' : 'Sí',
    link ? '' : tareas.join('\n'), link];
  return withLock(() => {
    const prev = espacios(plMap).filter(x => x.id === id)[0];
    const rows = rawRows(SH_ESPACIOS);
    let idx = -1;
    for (let i = 0; i < rows.length; i++) { if (cs(rows[i][0]) === id) { idx = i; break; } }
    const s = sh(SH_ESPACIOS);
    if (idx >= 0) s.getRange(idx + 2, 1, 1, vals.length).setNumberFormat('@').setValues([vals]);
    else s.getRange(s.getLastRow() + 1, 1, 1, vals.length).setNumberFormat('@').setValues([vals]);
    deleteRowsWhere(SH_ASIGNACIONES, r => cs(r[0]) === id);
    if (e.horaLimite !== undefined) setHoraLimite(id, e.horaLimite);
    const asig = (e.asignados || []).map(c => c === '*' ? '*' : pad4(c)).filter(Boolean);
    if (asig.length) { const a = sh(SH_ASIGNACIONES); a.getRange(a.getLastRow() + 1, 1, asig.length, 2).setNumberFormat('@').setValues(asig.map(c => [id, c])); }
    // Si cambió la lista de tareas, el avance de hoy de ese espacio se reinicia (las tareas se identifican por posición).
    if (prev && prev.tareas.join('\n') !== tareas.join('\n')) reiniciarAvanceHoy([id]);
    auditoria(actorTxt, perfil, 'Pauta', (idx >= 0 ? 'Editó' : 'Creó') + ' el espacio "' + nombre + '" (' + tareas.length + ' tareas' + (link ? ', plantilla ' + P.nombre : '') + ')', body && body.userAgent);
    return { success: true, id: id, vinculado: !!link };
  });
}
function reiniciarAvanceHoy(ids) {
  if (!ids.length) return;
  const hoy = hoyStr(), set = {};
  ids.forEach(i => { set[i] = 1; });
  deleteRowsWhere(SH_CUMPLIMIENTO, r => {
    if (cs(r[0]).slice(0, 10) !== hoy) return false;
    const m = /^E:([A-Za-z0-9]+):/.exec(cs(r[3]));
    return !!(m && set[m[1]]);
  });
}

// Asignación masiva: agrega, reemplaza o quita personas en varios espacios (y opcionalmente cambia la frecuencia).
function bulkAsignarCore(body, actorTxt, perfil) {
  const ids = (body.ids || []).map(x => String(x));
  if (!ids.length) return { success: false, error: 'Elige al menos un espacio' };
  const modo = ['agregar', 'reemplazar', 'quitar'].indexOf(body.modo) > -1 ? body.modo : 'agregar';
  const pers = personas();
  const sel = (body.personas || []).map(c => c === '*' ? '*' : pad4(c)).filter(c => c === '*' || (pers[c] && pers[c].nombre && pers[c].perfil === 'Limpieza'));
  const frec = body.frecuencia ? normFrecuencia(body.frecuencia) : '';
  if (!sel.length && !frec) return { success: false, error: 'Elige a quién asignar o cuándo se hace' };
  if (modo === 'quitar' && sel.indexOf('*') > -1) return { success: false, error: 'Para quitar, elige personas concretas' };
  return withLock(() => {
    const esp = espacios(), elegidos = {};
    esp.forEach(e => { if (ids.indexOf(e.id) > -1) elegidos[e.id] = e; });
    const nSel = Object.keys(elegidos).length;
    if (!nSel) return { success: false, error: 'Esos espacios no existen' };
    const out = [], vistos = {};
    esp.forEach(e => {
      vistos[e.id] = 1;
      let a = e.asignados.slice();
      if (elegidos[e.id] && sel.length) {
        if (modo === 'reemplazar') a = sel.indexOf('*') > -1 ? ['*'] : sel.slice();
        else if (modo === 'agregar') { if (sel.indexOf('*') > -1) a = ['*']; else if (a.indexOf('*') === -1) sel.forEach(c => { if (a.indexOf(c) === -1) a.push(c); }); }
        else if (a.indexOf('*') === -1) a = a.filter(c => sel.indexOf(c) === -1);
      }
      a.forEach(c => out.push([e.id, c]));
    });
    rawRows(SH_ASIGNACIONES).forEach(r => { if (cs(r[0]) && !vistos[cs(r[0])]) out.push([cs(r[0]), cs(r[1])]); });
    const s = sh(SH_ASIGNACIONES), n = s.getLastRow();
    if (n >= 2) s.getRange(2, 1, n - 1, s.getLastColumn()).clearContent();
    if (out.length) s.getRange(2, 1, out.length, 2).setNumberFormat('@').setValues(out);
    if (frec) rawRows(SH_ESPACIOS).forEach((r, i) => { if (elegidos[cs(r[0])]) sh(SH_ESPACIOS).getRange(i + 2, 7).setNumberFormat('@').setValue(frec); });
    auditoria(actorTxt, perfil, 'Asignación masiva', modo + ' ' + (sel.length ? sel.join(',') : '(sin cambio de personas)') + (frec ? ' · ' + frec : '') + ' en ' + nSel + ' espacio(s)', body.userAgent);
    return { success: true, n: nSel };
  });
}

/* ===================== ADMINISTRACIÓN ===================== */

function adminLogin(body) {
  const adm = getConfig('Passcode_Admin');
  if (!adm || adm === 'CAMBIAR-ADMIN') return { success: false, error: 'Falta definir la clave de Administración: cámbiala en la hoja Config (Passcode_Admin).' };
  if (deviceBlockedByAlarm(body.device) && String(body.admin_codigo) !== adm) return { success: false, tipo: 'bloqueado', error: 'Por seguridad, este equipo no puede entrar ahora. Intenta en 15 minutos.' };
  if (!adminOk(body)) { auditoria(cleanTxt(body.usuario, 60) || '?', 'Administración', 'Ingreso fallido', 'Clave incorrecta', body.userAgent); return { success: false, error: 'Clave incorrecta' }; }
  lockOk(body.device);
  auditoria(cleanTxt(body.usuario, 60), 'Administración', 'Ingreso', 'Inicio de sesión', body.userAgent);
  return { success: true, nombre: cleanTxt(body.usuario, 60) || 'Administración' };
}

function reporteOut(r) {
  return { id: r.Id, at: r.Reportado_At, codigo: r.Codigo, nombre: r.Nombre, torre: r.Torre, piso: r.Piso, zona: r.Zona, espacio: r.Espacio_Id,
    categoria: r.Categoria, categoriaOrigen: r.Categoria_Origen, detalle: r.Detalle, urgente: esSi(r.Urgente), foto: r.Foto_Url, estado: r.Estado,
    recibido: r.Recibido_At, recibidoPor: r.Recibido_Por, cierre: r.Cierre_At, cierrePor: r.Cierre_Por, motivo: r.Motivo,
    avisoTel: esSi(r.Aviso_Tel), avisoTelHora: r.Aviso_Tel_Hora, lote: r.Lote_Id, exportado: r.Exportado_At };
}

// Consulta liviana para el aviso sonoro: urgentes sin recibir y contadores.
function adminPoll(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const R = readObjs(SH_REPORTES), T = readObjs(SH_TAREAS);
  return {
    success: true, ahora: isoNow(), version: APP.version,
    nuevos: esSup(GA) ? [] : R.filter(r => r.Estado === 'Nuevo').map(r => ({ id: r.Id, urgente: esSi(r.Urgente), at: r.Reportado_At })),
    porExportar: esSup(GA) ? 0 : R.filter(r => r.Estado === 'Derivado' && !r.Lote_Id).length,
    porAsignar: T.filter(t => t.Estado === 'Por asignar').map(t => ({ id: t.Id, at: t.Creada_At, recibida: t.Recibida_At })),
    alarma: globalAlarm(), insumosPend: solicitudesRows().filter(r => r.Estado === 'Pendiente').length, ayuda: ayudaActivas(), respuestas: respuestasRecientes()
  };
}

function adminReportes(body) {
  if (!adminOk(body)) return sinPermiso();
  const dias = Math.min(Math.max(parseInt(body.dias, 10) || 30, 1), 400);
  const corte = fmt(new Date(Date.now() - dias * 86400000), 'yyyy-MM-dd');
  const R = readObjs(SH_REPORTES);
  const lista = R.filter(r => r.Estado === 'Nuevo' || r.Estado === 'Recibido' || (r.Estado === 'Derivado' && !r.Lote_Id) || r.Reportado_At.slice(0, 10) >= corte)
    .map(reporteOut).reverse();
  return { success: true, ahora: isoNow(), diasAlerta: cfgNum('Dias_Sin_Derivar', 2), reportes: lista, alarma: globalAlarm(),
    lotes: readObjs(SH_LOTES).slice(-10).reverse().map(l => ({ id: l.Lote_Id, at: l.Generado_At, por: l.Exportado_Por, n: parseInt(l.N, 10) || 0, archivo: l.Archivo })) };
}

function adminRecibir(body) {
  if (!adminOk(body)) return sinPermiso();
  const ids = [].concat(body.ids || []).map(String);
  const actor = adminActor(body);
  return withLock(() => {
    let n = 0;
    readObjs(SH_REPORTES).forEach(r => {
      if (ids.indexOf(r.Id) === -1 || r.Estado !== 'Nuevo') return;
      updateObj(SH_REPORTES, r._r, { Estado: 'Recibido', Recibido_At: isoNow(), Recibido_Por: actor.nombre });
      evento('recibido', 'reporte', r.Id, actor, '');
      n++;
    });
    return { success: true, n: n };
  });
}

// accion: derivar | resolver | descartar. Si el reporte sigue Nuevo, primero queda Recibido.
function adminCerrar(body) {
  if (!adminOk(body)) return sinPermiso();
  const MAP = { derivar: ['Derivado', 'derivado_mantencion'], resolver: ['Resuelto', 'resuelto_interno'], descartar: ['Descartado', 'descartado'] };
  const m = MAP[body.accion];
  if (!m) return { success: false, error: 'Acción no válida' };
  const motivo = cleanTxt(body.motivo, 300);
  if (body.accion !== 'derivar' && !motivo) return { success: false, error: 'Escribe el motivo' };
  const actor = adminActor(body);
  const ids = [].concat(body.ids || body.id || []).map(String);
  if (!ids.length) return { success: false, error: 'Elige al menos un reporte' };
  const cat = body.categoria && CATEGORIAS_OK.indexOf(body.categoria) > -1 ? body.categoria : '';
  return withLock(() => {
    let n = 0; const omitidos = [];
    readObjs(SH_REPORTES).forEach(r => {
      if (ids.indexOf(r.Id) === -1) return;
      if (r.Estado !== 'Nuevo' && r.Estado !== 'Recibido') { omitidos.push(r.Id); return; }
      const ch = {};
      if (r.Estado === 'Nuevo') { ch.Recibido_At = isoNow(); ch.Recibido_Por = actor.nombre; evento('recibido', 'reporte', r.Id, actor, 'Al ' + (body.accion === 'derivar' ? 'derivar' : 'cerrar')); }
      if (cat && cat !== r.Categoria && body.accion === 'derivar') { ch.Categoria = cat; evento('recategorizado', 'reporte', r.Id, actor, r.Categoria + ' → ' + cat); }
      ch.Estado = m[0]; ch.Cierre_At = isoNow(); ch.Cierre_Por = actor.nombre; ch.Motivo = motivo;
      updateObj(SH_REPORTES, r._r, ch);
      evento(m[1], 'reporte', r.Id, actor, motivo);
      n++;
    });
    return { success: true, n: n, omitidos: omitidos };
  });
}

// Deja registro de un aviso telefónico (en un reporte o en una tarea).
function adminAvisoTel(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const actor = GA;
  const hora = horaAIso(body.hora);
  const detalle = cleanTxt(body.detalle, 160) || 'Aviso telefónico';
  if (esSup(GA) && body.ref_tipo !== 'tarea') return sinPermiso();
  const hoja = body.ref_tipo === 'tarea' ? SH_TAREAS : SH_REPORTES;
  return withLock(() => {
    const r = readObjs(hoja).filter(x => x.Id === String(body.id || ''))[0];
    if (!r) return { success: false, error: 'No encontré ese registro' };
    updateObj(hoja, r._r, { Aviso_Tel: 'Sí', Aviso_Tel_Hora: hora });
    evento('aviso_telefono', body.ref_tipo === 'tarea' ? 'tarea' : 'reporte', r.Id, actor, detalle, { hora: hora });
    return { success: true };
  });
}

/* ---------- Tareas (Administración) ---------- */

function adminTareas(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const pers = personas();
  const dias = Math.min(Math.max(parseInt(body.dias, 10) || 7, 1), 60);
  const corte = fmt(new Date(Date.now() - dias * 86400000), 'yyyy-MM-dd');
  if (esSup(GA)) {
    const nuevas = readObjs(SH_TAREAS).filter(t => t.Estado === 'Por asignar' && !t.Recibida_At);
    if (nuevas.length) withLock(() => { const at = isoNow(); nuevas.forEach(t => { updateObj(SH_TAREAS, t._r, { Recibida_At: at }); evento('tarea_recibida', 'tarea', t.Id, GA, cleanTxt(t.Texto, 120)); }); });
  }
  const T = readObjs(SH_TAREAS).filter(t => t.Estado === 'Por asignar' || t.Estado === 'Asignada' || t.Estado === 'Vista' || t.Fecha >= corte)
    .map(t => Object.assign(tareaOut(t), { para: pers[t.Codigo] ? pers[t.Codigo].nombre : '' })).reverse();
  const limpieza = Object.keys(pers).filter(c => pers[c].nombre && pers[c].activo && pers[c].perfil === 'Limpieza').sort().map(c => ({ codigo: c, nombre: pers[c].nombre }));
  const sup = Object.keys(pers).filter(c => pers[c].nombre && pers[c].activo && pers[c].perfil === 'Supervisora').map(c => pers[c].nombre);
  return { success: true, ahora: isoNow(), tareas: T, personal: limpieza, supervisoras: sup,
    espacios: espacios().filter(e => e.activo).map(e => ({ id: e.id, nombre: e.nombre })) };
}
function adminTareaCrear(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  return crearTareas(body, GA, GA.perfil);
}
function adminTareaAsignar(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  return asignarTarea(body.id, body.para, GA);
}
function adminTareaAnular(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const motivo = cleanTxt(body.motivo, 200);
  if (!motivo) return { success: false, error: 'Escribe por qué se anula' };
  const actor = GA;
  return withLock(() => {
    const t = readObjs(SH_TAREAS).filter(x => x.Id === String(body.id || ''))[0];
    if (!t) return { success: false, error: 'No encontré esa tarea' };
    if (t.Estado === 'Hecha' || t.Estado === 'Anulada') return { success: false, error: 'Esa tarea ya está ' + t.Estado.toLowerCase() };
    updateObj(SH_TAREAS, t._r, { Estado: 'Anulada' });
    evento('tarea_anulada', 'tarea', t.Id, actor, motivo);
    return { success: true };
  });
}

/* ---------- Exportación (formato jdvm-reportes v1) ---------- */

const EXPORT_MAX_REPORTES = 20;
const EXPORT_MAX_BYTES = 8 * 1024 * 1024;

function pisoNum(p) { const n = parseInt(p, 10); return isNaN(n) ? null : n; }

function reporteExport(r, evs, conFoto) {
  const torreTxt = r.Torre === 'Común' ? 'Áreas comunes' : r.Torre;
  const piso = pisoNum(r.Piso);
  const ub = { torre: r.Torre };
  if (r.Torre !== 'Común' && piso !== null) ub.piso = piso;
  if (r.Zona) ub.zona = r.Zona;
  if (r.Espacio_Id) ub.espacio_id = r.Espacio_Id;
  ub.texto = [torreTxt, r.Torre !== 'Común' && piso !== null ? (piso < 0 ? 'Subterráneo ' + Math.abs(piso) : 'Piso ' + piso) : '', r.Zona].filter(Boolean).join(' · ');
  const o = {
    id_origen: r.Id, reportado_at: r.Reportado_At,
    reportado_por: { codigo: r.Codigo, nombre: r.Nombre, perfil: 'Limpieza' },
    ubicacion: ub, categoria: CATEGORIAS_OK.indexOf(r.Categoria) > -1 ? r.Categoria : 'OTROS',
    detalle: r.Detalle || '(sin detalle)', urgente: esSi(r.Urgente)
  };
  if (r.Recibido_At) o.recibido_at = r.Recibido_At;
  if (r.Cierre_At) o.derivado_at = r.Cierre_At;
  if (r.Categoria_Origen) o.categoria_origen = r.Categoria_Origen;
  if (esSi(r.Aviso_Tel)) o.aviso_telefono = { hecho: true, hora: r.Aviso_Tel_Hora || r.Reportado_At };
  if (r.Motivo) o.nota_administracion = r.Motivo;
  o.fotos = [];
  if (conFoto && r.Foto_Id) {
    try { const b = DriveApp.getFileById(r.Foto_Id).getBlob(); o.fotos.push({ mime: b.getContentType() || 'image/jpeg', base64: Utilities.base64Encode(b.getBytes()) }); } catch (e) { o.foto_no_disponible = true; }
  }
  o.eventos = evs.filter(e => e.Ref_Tipo === 'reporte' && e.Ref_Id === r.Id && e.Tipo !== 'exportado')
    .map(e => { const x = { at: e.At, tipo: e.Tipo, por: e.Por_Perfil === 'Administración' ? e.Por_Nombre : e.Por_Codigo }; if (e.Detalle && e.Tipo !== 'reportado') x.detalle = e.Detalle; return x; });
  return o;
}

function armarLote(loteId, generadoAt, por, reportes) {
  return { formato: 'jdvm-reportes', version: 1, lote_id: loteId, generado_at: generadoAt, exportado_por: por,
    origen: { app: APP.nombre, version: '1.0', comunidad: APP.comunidad }, reportes: reportes };
}
function nombreArchivo(loteId) {
  const m = /^L-(\d{8})-(\d{4})(?:-(\d+))?$/.exec(loteId);
  return m ? 'reportes_limpieza_' + m[1] + '_' + m[2] + (m[3] ? '_' + m[3] : '') + '.json' : 'reportes_limpieza_' + loteId + '.json';
}

// Arma UN lote con los derivados aún no exportados (hasta 20 reportes u 8 MB). El navegador llama de nuevo si quedan más.
function adminExportar(body) {
  if (!adminOk(body)) return sinPermiso();
  const actor = adminActor(body);
  return withLock(() => {
    const pend = readObjs(SH_REPORTES).filter(r => r.Estado === 'Derivado' && !r.Lote_Id);
    if (!pend.length) return { success: true, vacio: true, quedan: 0 };
    const evs = readObjs(SH_EVENTOS);
    const base = 'L-' + fmt(new Date(), 'yyyyMMdd-HHmm');
    const usados = readObjs(SH_LOTES).map(l => l.Lote_Id);
    let loteId = base, k = 2;
    while (usados.indexOf(loteId) > -1) loteId = base + '-' + (k++);
    const gen = isoNow();
    const out = [], incl = [];
    let bytes = 600;
    for (let i = 0; i < pend.length && out.length < EXPORT_MAX_REPORTES; i++) {
      const o = reporteExport(pend[i], evs, true);
      const sz = JSON.stringify(o).length;
      if (out.length && bytes + sz > EXPORT_MAX_BYTES) break;
      if (!out.length && sz > EXPORT_MAX_BYTES) { o.fotos = []; o.foto_no_disponible = true; } // foto demasiado grande: va sin foto
      out.push(o); incl.push(pend[i]); bytes += JSON.stringify(o).length + 2;
    }
    const doc = armarLote(loteId, gen, actor.nombre, out);
    const contenido = JSON.stringify(doc, null, 1);
    const archivo = nombreArchivo(loteId);
    incl.forEach(r => {
      updateObj(SH_REPORTES, r._r, { Lote_Id: loteId, Exportado_At: gen });
      evento('exportado', 'reporte', r.Id, actor, loteId, { archivo: archivo });
    });
    appendObj(SH_LOTES, { Lote_Id: loteId, Generado_At: gen, Exportado_Por: actor.nombre, N: incl.length, Bytes: contenido.length, Ids: incl.map(r => r.Id).join(','), Archivo: archivo });
    return { success: true, lote_id: loteId, archivo: archivo, n: incl.length, contenido: contenido, quedan: pend.length - incl.length };
  });
}

// Vuelve a generar un lote ya exportado (por si se perdió el archivo). Mismos reportes y mismo lote_id.
function adminLote(body) {
  if (!adminOk(body)) return sinPermiso();
  const l = readObjs(SH_LOTES).filter(x => x.Lote_Id === String(body.lote_id || ''))[0];
  if (!l) return { success: false, error: 'No encontré ese lote' };
  const ids = l.Ids.split(',');
  const evs = readObjs(SH_EVENTOS);
  const reps = readObjs(SH_REPORTES).filter(r => ids.indexOf(r.Id) > -1).map(r => reporteExport(r, evs, true));
  const contenido = JSON.stringify(armarLote(l.Lote_Id, l.Generado_At, l.Exportado_Por, reps), null, 1);
  auditoria(adminActor(body).nombre, 'Administración', 'Exportación', 'Volvió a descargar el lote ' + l.Lote_Id, body.userAgent);
  return { success: true, lote_id: l.Lote_Id, archivo: l.Archivo || nombreArchivo(l.Lote_Id), n: reps.length, contenido: contenido };
}
function adminLotes(body) {
  if (!adminOk(body)) return sinPermiso();
  return { success: true, lotes: readObjs(SH_LOTES).reverse().map(l => ({ id: l.Lote_Id, at: l.Generado_At, por: l.Exportado_Por, n: parseInt(l.N, 10) || 0, archivo: l.Archivo, ids: l.Ids })) };
}

/* ---------- Análisis ---------- */

// Devuelve reportes, tareas y eventos del período (máx. 92 días) y el cumplimiento de pautas por día.
// El cumplimiento esperado se calcula con las pautas y asignaciones ACTUALES.
function adminAnalisis(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const hasta = /^\d{4}-\d{2}-\d{2}$/.test(body.hasta || '') ? body.hasta : hoyStr();
  let desde = /^\d{4}-\d{2}-\d{2}$/.test(body.desde || '') ? body.desde : fmt(new Date(Date.now() - 29 * 86400000), 'yyyy-MM-dd');
  if (desde > hasta) desde = hasta;
  const d0 = new Date(desde + 'T12:00:00'), d1 = new Date(hasta + 'T12:00:00');
  if ((d1 - d0) / 86400000 > 92) desde = fmt(new Date(d1.getTime() - 92 * 86400000), 'yyyy-MM-dd');
  const enRango = s => { const f = String(s || '').slice(0, 10); return f >= desde && f <= hasta; };
  const pers = personas();
  const reportes = esSup(GA) ? [] : readObjs(SH_REPORTES).filter(r => enRango(r.Reportado_At)).map(reporteOut);
  const tareas = readObjs(SH_TAREAS).filter(t => enRango(t.Creada_At)).map(t => Object.assign(tareaOut(t), { para: pers[t.Codigo] ? pers[t.Codigo].nombre : '' }));
  const eventos = readObjs(SH_EVENTOS).filter(e => enRango(e.At) && !(esSup(GA) && e.Ref_Tipo === 'reporte')).map(e => ({ at: e.At, tipo: e.Tipo, ref_tipo: e.Ref_Tipo, ref_id: e.Ref_Id, por_codigo: e.Por_Codigo, por_nombre: e.Por_Nombre, por_perfil: e.Por_Perfil, detalle: e.Detalle }));
  // Cumplimiento de pautas por día y persona
  const esp = espacios();
  const hechos = {};
  rawRows(SH_CUMPLIMIENTO).forEach(r => {
    const f = cs(r[0]).slice(0, 10), ref = cs(r[3]);
    if (f < desde || f > hasta || ref.indexOf('E:') !== 0) return;
    const k = f + '|' + pad4(r[1]); hechos[k] = (hechos[k] || 0) + 1;
  });
  const limpieza = Object.keys(pers).filter(c => pers[c].nombre && pers[c].perfil === 'Limpieza');
  const pautas = [];
  const inicio = /^\d{4}-\d{2}-\d{2}$/.test(getConfig('Fecha_Inicio')) ? getConfig('Fecha_Inicio') : desde;
  const ausF = {};
  try { readObjs(SH_AUSENCIAS).forEach(r => { if (r.Fecha >= desde && r.Fecha <= hasta) { let rp = {}; try { rp = JSON.parse(r.Reparto || '{}'); } catch (e) {} (ausF[r.Fecha] = ausF[r.Fecha] || []).push({ codigo: pad4(r.Codigo), nombre: r.Nombre, reparto: rp }); } }); } catch (e) { /* sin hoja */ }
  for (let d = new Date((inicio > desde ? inicio : desde) + 'T12:00:00'); fmt(d, 'yyyy-MM-dd') <= hasta; d = new Date(d.getTime() + 86400000)) {
    const f = fmt(d, 'yyyy-MM-dd'), u = diaSemana(d);
    const espD = ausF[f] ? conAusencias(esp, f, ausF[f]) : esp;
    limpieza.forEach(c => {
      let esperadas = 0;
      espD.forEach(e => { if (e.activo && frecuenciaEnDia(e.frecuencia, u) && (e.asignados.indexOf('*') > -1 || e.asignados.indexOf(c) > -1)) esperadas += e.tareas.length; });
      const h = hechos[f + '|' + c] || 0;
      if (esperadas || h) pautas.push({ fecha: f, codigo: c, nombre: pers[c].nombre, esperadas: esperadas, hechas: Math.min(h, esperadas || h) });
    });
  }
  return { success: true, desde: desde, hasta: hasta, ahora: isoNow(), reportes: reportes, tareas: tareas, eventos: eventos, pautas: pautas };
}

/* ---------- Equipo: personal, espacios ---------- */

function aseoAdminList(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const pers = personas(), esp = espacios(), cumpl = cumplDe(hoyStr()), tareas = readObjs(SH_TAREAS);
  const ausHoy = ausenciasDe(hoyStr()), espHoy = conAusencias(esp, hoyStr(), ausHoy), ausMap = {};
  ausHoy.forEach(x => { ausMap[x.codigo] = x; });
  const personal = [];
  for (let i = 1; i <= MAX_CODIGO; i++) {
    const c = pad4(i), p = pers[c] || { nombre: '', activo: true, perfil: 'Limpieza' };
    personal.push({ codigo: c, nombre: p.nombre, activo: p.activo, perfil: p.perfil || 'Limpieza' });
  }
  const cumplimiento = [];
  personal.forEach(p => {
    if (!p.nombre || !p.activo || p.perfil !== 'Limpieza') return;
    const pa = pautaDe(p.codigo, espHoy, cumpl, tareas);
    let total = 0, hechas = 0;
    pa.espacios.forEach(e => e.tareas.forEach(t => { total++; if (t.hecho) hechas++; }));
    pa.puntuales.forEach(t => { total++; if (t.hecho) hechas++; });
    cumplimiento.push({ codigo: p.codigo, nombre: p.nombre, total: total, hechas: hechas, espacios: pa.espacios.length,
      asignados: esp.filter(e => e.activo && (e.asignados.indexOf('*') > -1 || e.asignados.indexOf(p.codigo) > -1)).length,
      ausente: !!ausMap[p.codigo], cubre: pa.espacios.filter(e => e.cubre).map(e => e.etiqueta || e.nombre),
      detalle: detallePersona(p.codigo, espHoy, cumpl, tareas) });
  });
  const ing = ingresosHoy(); cumplimiento.forEach(c => { c.ingreso = ing[c.codigo] || null; });
  return { success: true, hoy: hoyStr(), personal: personal, espacios: esp, cumplimiento: cumplimiento, calidadMeta: cfgNum('Calidad_Meta_Dia', 8), ubicacion: ubicacionComunidad(),
    plantillas: plantillas().map(p => ({ id: p.id, nombre: p.nombre, tipo: p.tipo, frecuencia: p.frecuencia, tareas: p.tareas, usos: esp.filter(e => e.plantilla === p.id).length })) };
}

function aseoAdminSavePersonal(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const items = {};
  (body.items || []).forEach(it => { const c = pad4(it.codigo); if (c) items[c] = it; });
  return withLock(() => {
    const s = sh(SH_PERSONAL), n = s.getLastRow();
    if (n < 2) return { success: false, error: 'La hoja Personal está vacía' };
    const data = s.getRange(2, 1, n - 1, 4).getValues();
    const out = data.map(r => {
      const it = items[pad4(r[0])];
      if (!it) return [cs(r[1]), cs(r[2]) || 'Sí', normPerfil(r[3])];
      return [cleanTxt(it.nombre, 60), it.activo === false ? 'No' : 'Sí', normPerfil(it.perfil)];
    });
    s.getRange(2, 2, out.length, 3).setNumberFormat('@').setValues(out);
    auditoria(GA.nombre, GA.perfil, 'Personal', 'Actualizó nombres, perfiles y códigos', body.userAgent);
    return { success: true };
  });
}

function aseoAdminSaveEspacio(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  return saveEspacioCore(body.espacio || {}, GA.nombre, GA.perfil, body);
}
function aseoAdminBulk(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  return bulkAsignarCore(body, GA.nombre, GA.perfil);
}

/* ===================== PAUTAS: PLANTILLAS Y CARGA MASIVA ===================== */

function plantillaSave(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const p = body.plantilla || {};
  const nombre = cleanTxt(p.nombre, 60);
  if (!nombre) return { success: false, error: 'Ponle un nombre a la plantilla' };
  const tareas = (p.tareas || []).map(t => cleanTxt(t, 160)).filter(Boolean).slice(0, 40);
  if (!tareas.length) return { success: false, error: 'Agrega al menos una tarea' };
  return withLock(() => {
    const L = plantillas();
    if (L.some(x => x.nombre.toLowerCase() === nombre.toLowerCase() && x.id !== p.id)) return { success: false, error: 'Ya existe una plantilla con ese nombre' };
    const cur = p.id ? L.filter(x => x.id === String(p.id))[0] : null;
    const id = cur ? cur.id : 'p' + new Date().getTime().toString(36);
    const fila = { Id: id, Nombre: nombre, Tipo: cleanTxt(p.tipo, 40), Frecuencia: normFrecuencia(p.frecuencia), Tareas: tareas.join('\n'), Orden: cur ? cur.orden : (L.length ? Math.max.apply(null, L.map(x => x.orden)) + 1 : 1) };
    if (cur) updateObj(SH_PLANTILLAS, cur._r, fila); else appendObj(SH_PLANTILLAS, fila);
    let n = 0;
    if (cur && cur.tareas.join('\n') !== tareas.join('\n')) {
      const ids = espacios().filter(e => e.plantilla === id).map(e => e.id);
      n = ids.length; reiniciarAvanceHoy(ids);
    }
    auditoria(GA.nombre, GA.perfil, 'Plantilla', (cur ? 'Editó' : 'Creó') + ' la plantilla "' + nombre + '" (' + tareas.length + ' tareas)', body.userAgent);
    return { success: true, id: id, espaciosActualizados: n };
  });
}

// Al borrar una plantilla, los espacios que la usaban se quedan con una copia de sus tareas (nada se pierde).
function plantillaDelete(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  return withLock(() => {
    const P = plantillas().filter(x => x.id === String(body.id || ''))[0];
    if (!P) return { success: false, error: 'No encontré esa plantilla' };
    const s = sh(SH_ESPACIOS); let n = 0;
    rawRows(SH_ESPACIOS).forEach((r, i) => { if (cs(r[9]) === P.id) { s.getRange(i + 2, 9, 1, 2).setNumberFormat('@').setValues([[P.tareas.join('\n'), '']]); n++; } });
    sh(SH_PLANTILLAS).deleteRow(P._r);
    auditoria(GA.nombre, GA.perfil, 'Plantilla', 'Borró la plantilla "' + P.nombre + '" (' + n + ' espacios quedaron con copia de sus tareas)', body.userAgent);
    return { success: true, n: n };
  });
}

// Vuelve a agregar las plantillas sugeridas que no existan (por nombre).
function plantillaSugeridas(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  return withLock(() => {
    const L = plantillas(), nombres = L.map(x => x.nombre.toLowerCase());
    let orden = L.length ? Math.max.apply(null, L.map(x => x.orden)) : 0, n = 0;
    PLANTILLAS_SUGERIDAS.forEach((x, i) => {
      if (nombres.indexOf(x[0].toLowerCase()) > -1) return;
      appendObj(SH_PLANTILLAS, { Id: 'p' + new Date().getTime().toString(36) + i, Nombre: x[0], Tipo: x[1], Frecuencia: x[2], Tareas: x[3].join('\n'), Orden: ++orden }); n++;
    });
    return { success: true, n: n };
  });
}

function torreNorm(t) {
  t = String(t || '').trim().toUpperCase().replace(/^TORRE\s*/, '');
  if (['A', 'B', 'C', 'D'].indexOf(t) > -1) return t;
  if (t === 'Z' || /^(COM[UÚ]N|ÁREAS? COMUNES|AREAS? COMUNES)$/.test(t)) return 'Z';
  return '';
}
function nombreAuto(torre, piso, zona) {
  if (torre === 'Z') return zona || 'Área común';
  const n = parseInt(piso, 10);
  const p = isNaN(n) ? '' : (n < 0 ? 'Subterráneo ' + Math.abs(n) : 'Piso ' + n);
  return ['Torre ' + torre, p, zona].filter(Boolean).join(' · ');
}

// Crea o actualiza muchos espacios de una vez (desde el asistente o desde un Excel ya revisado en la pantalla).
// espacios: [{torre, piso, zona, nombre?, tareas[], plantilla?, frecuencia?, asignados?[]}]
// modo: 'agregar' (suma tareas y personas a lo que ya existe) | 'reemplazar' (deja exactamente lo del archivo)
function pautaImportar(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const items = (body.espacios || []).slice(0, 1000);
  if (!items.length) return { success: false, error: 'No hay espacios para cargar' };
  const modo = body.modo === 'reemplazar' ? 'reemplazar' : 'agregar';
  const actor = GA;
  return withLock(() => {
    const plMap = {}; plantillas().forEach(p => { plMap[p.id] = p; });
    const pers = personas();
    const okPers = c => c === '*' || (pers[c] && pers[c].nombre && pers[c].perfil === 'Limpieza');
    const s = sh(SH_ESPACIOS);
    const raw = rawRows(SH_ESPACIOS).filter(r => cs(r[0])).map(r => { const x = []; for (let j = 0; j < 10; j++) x.push(cs(r[j])); x[8] = String(r[8] == null ? '' : r[8]); return x; });
    const asig = {};
    rawRows(SH_ASIGNACIONES).forEach(r => { const id = cs(r[0]), c = cs(r[1]) === '*' ? '*' : pad4(r[1]); if (id && c) (asig[id] = asig[id] || []).push(c); });
    const key = (t, p, z) => { const q = parseInt(p, 10); return t + '|' + (t === 'Z' || isNaN(q) ? '' : String(q)) + '|' + String(z || '').toLowerCase().trim(); };
    const idx = {};
    raw.forEach((r, i) => { idx[key(r[3], r[4], r[5])] = i; });
    const resolved = r => r[9] && plMap[r[9]] ? plMap[r[9]].tareas.slice() : splitTareas(r[8]);
    let creados = 0, actualizados = 0, iguales = 0;
    const errores = [], cambiados = [], nuevosIds = [];
    items.forEach((it, n) => {
      const torre = torreNorm(it.torre);
      if (!torre) { errores.push('Fila ' + (n + 1) + ': torre no válida'); return; }
      const pisoVacio = it.piso === '' || it.piso === null || it.piso === undefined;
      const pisoN = pisoVacio ? NaN : parseInt(it.piso, 10);
      if (torre !== 'Z' && !pisoVacio && (isNaN(pisoN) || pisoN < -5 || pisoN > 40)) { errores.push('Fila ' + (n + 1) + ': piso no válido'); return; }
      const zona = cleanTxt(it.zona, 60);
      if (torre === 'Z' && !zona) { errores.push('Fila ' + (n + 1) + ': falta el lugar del área común'); return; }
      const P = it.plantilla && plMap[it.plantilla] ? plMap[it.plantilla] : null;
      const extra = (it.tareas || []).map(t => cleanTxt(t, 160)).filter(Boolean);
      let tareas = P ? P.tareas.concat(extra.filter(t => P.tareas.indexOf(t) === -1)) : extra;
      if (!tareas.length) { errores.push('Fila ' + (n + 1) + ': sin tareas'); return; }
      const frec = it.frecuencia ? normFrecuencia(it.frecuencia) : (P ? P.frecuencia : '');
      const per = (it.asignados || []).map(c => c === '*' ? '*' : pad4(c)).filter(okPers);
      const k = key(torre, pisoN, zona);
      if (idx[k] === undefined) {
        const id = 'e' + Utilities.getUuid().replace(/-/g, '').slice(0, 7);
        const nombre = cleanTxt(it.nombre, 80) || nombreAuto(torre, pisoN, zona);
        const link = P && !extra.filter(t => P.tareas.indexOf(t) === -1).length ? P.id : '';
        raw.push([id, nombre, nombre, torre, torre === 'Z' || isNaN(pisoN) ? '' : String(pisoN), zona, frec || 'Todos los días', 'Sí', link ? '' : tareas.slice(0, 40).join('\n'), link]);
        idx[k] = raw.length - 1; asig[id] = per.indexOf('*') > -1 ? ['*'] : per; creados++; nuevosIds.push(id);
        return;
      }
      const r = raw[idx[k]], antes = resolved(r), antesAsig = (asig[r[0]] || []).join(','), antesFila = r.join('¦');
      let nuevas;
      if (modo === 'reemplazar') nuevas = tareas;
      else { nuevas = antes.slice(); tareas.forEach(t => { if (nuevas.indexOf(t) === -1) nuevas.push(t); }); }
      nuevas = nuevas.slice(0, 40);
      if (P && nuevas.join('\n') === P.tareas.join('\n')) { r[9] = P.id; r[8] = ''; }
      else if (r[9] && plMap[r[9]] && nuevas.join('\n') === plMap[r[9]].tareas.join('\n')) { r[8] = ''; }
      else { r[9] = ''; r[8] = nuevas.join('\n'); }
      if (frec) r[6] = frec;
      r[7] = 'Sí';
      if (per.length) {
        if (modo === 'reemplazar' || per.indexOf('*') > -1) asig[r[0]] = per.indexOf('*') > -1 ? ['*'] : per;
        else { const a = (asig[r[0]] || []).slice(); if (a.indexOf('*') === -1) per.forEach(c => { if (a.indexOf(c) === -1) a.push(c); }); asig[r[0]] = a; }
      }
      if (antes.join('\n') !== nuevas.join('\n')) cambiados.push(r[0]);
      if (r.join('¦') !== antesFila || (asig[r[0]] || []).join(',') !== antesAsig) actualizados++; else iguales++;
    });
    const n0 = s.getLastRow();
    if (n0 >= 2) s.getRange(2, 1, n0 - 1, 10).clearContent();
    if (raw.length) s.getRange(2, 1, raw.length, 10).setNumberFormat('@').setValues(raw);
    const out = [];
    Object.keys(asig).forEach(id => asig[id].forEach(c => out.push([id, c])));
    const a = sh(SH_ASIGNACIONES), na = a.getLastRow();
    if (na >= 2) a.getRange(2, 1, na - 1, Math.max(a.getLastColumn(), 2)).clearContent();
    if (out.length) a.getRange(2, 1, out.length, 2).setNumberFormat('@').setValues(out);
    reiniciarAvanceHoy(cambiados);
    auditoria(actor.nombre, GA.perfil, 'Pautas: carga masiva', (body.origen || 'carga') + ' · ' + modo + ' · ' + creados + ' creados, ' + actualizados + ' actualizados, ' + errores.length + ' con error', body.userAgent);
    return { success: true, creados: creados, actualizados: actualizados, sinCambio: iguales, errores: errores, ids: nuevosIds };
  });
}

// Acciones sobre varios espacios: aplicar plantilla, apagar, encender o borrar.
function pautaMasivo(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const ids = (body.ids || []).map(String), op = String(body.op || '');
  if (!ids.length) return { success: false, error: 'Elige al menos un espacio' };
  if (['plantilla', 'apagar', 'activar', 'borrar'].indexOf(op) === -1) return { success: false, error: 'Acción no válida' };
  return withLock(() => {
    const plMap = {}; plantillas().forEach(p => { plMap[p.id] = p; });
    let P = null;
    if (op === 'plantilla') { P = plMap[String(body.plantilla_id || '')]; if (!P) return { success: false, error: 'Elige una plantilla' }; }
    const s = sh(SH_ESPACIOS);
    const raw = rawRows(SH_ESPACIOS).filter(r => cs(r[0])).map(r => { const x = []; for (let j = 0; j < 10; j++) x.push(cs(r[j])); x[8] = String(r[8] == null ? '' : r[8]); return x; });
    let n = 0; const cambiados = [];
    let keep = raw;
    if (op === 'borrar') {
      keep = raw.filter(r => ids.indexOf(r[0]) === -1); n = raw.length - keep.length;
      s.getRange(2, 1, raw.length, 10).clearContent();
      if (keep.length) s.getRange(2, 1, keep.length, 10).setNumberFormat('@').setValues(keep);
      deleteRowsWhere(SH_ASIGNACIONES, r => ids.indexOf(cs(r[0])) > -1);
    } else {
      raw.forEach(r => {
        if (ids.indexOf(r[0]) === -1) return;
        n++;
        if (op === 'apagar') r[7] = 'No';
        else if (op === 'activar') r[7] = 'Sí';
        else { const antes = r[9] && plMap[r[9]] ? plMap[r[9]].tareas.join('\n') : splitTareas(r[8]).join('\n'); r[9] = P.id; r[8] = ''; if (body.frecuencia_plantilla) r[6] = P.frecuencia; if (antes !== P.tareas.join('\n')) cambiados.push(r[0]); }
      });
      if (raw.length) s.getRange(2, 1, raw.length, 10).setNumberFormat('@').setValues(raw);
      reiniciarAvanceHoy(cambiados);
    }
    auditoria(GA.nombre, GA.perfil, 'Pautas: acción masiva', op + (P ? ' "' + P.nombre + '"' : '') + ' en ' + n + ' espacio(s)', body.userAgent);
    return { success: true, n: n };
  });
}

/* ===================== TORRES: SEMÁFORO POR PISO Y ALERTAS ===================== */
// Cortes del semáforo y de “reiterado” (se pueden ajustar aquí).
/* ===================== AUSENCIAS ===================== */

// Propone cómo repartir hoy la pauta de quien no viene: prioriza a quien ya trabaja en esa torre y con menos carga.
function ausenciaPropuesta(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  return propuestaAusencia(pad4(body.ausente));
}
function propuestaAusencia(c) {
  const pers = personas(), hoy = hoyStr();
  if (!pers[c] || !pers[c].nombre || pers[c].perfil !== 'Limpieza') return { success: false, error: 'Persona no válida' };
  const aus = ausenciasDe(hoy).filter(a => a.codigo !== c), fuera = {}; aus.forEach(a => { fuera[a.codigo] = 1; });
  const base = espacios(), espHoy = conAusencias(base, hoy, aus);
  const suyos = base.filter(e => e.activo && e.tareas.length && frecuenciaHoy(e.frecuencia) && e.asignados.indexOf(c) > -1 && e.asignados.indexOf('*') === -1);
  const disp = Object.keys(pers).filter(k => k !== c && !fuera[k] && pers[k].nombre && pers[k].activo && pers[k].perfil === 'Limpieza');
  const carga = {}, torres = {};
  disp.forEach(k => { carga[k] = 0; torres[k] = {}; });
  espHoy.forEach(e => { if (!(e.activo && e.tareas.length && frecuenciaHoy(e.frecuencia))) return; e.asignados.forEach(k => { if (carga[k] !== undefined) { carga[k] += e.tareas.length; torres[k][e.torre] = 1; } }); });
  const previo = (ausenciasDe(hoy).filter(a => a.codigo === c)[0] || {}).reparto || {};
  const items = suyos.map(e => {
    const otros = e.asignados.filter(k => k !== c && !fuera[k]);
    let prop = previo[e.id] !== undefined ? pad4(previo[e.id]) : '';
    if (prop === '0000') prop = '';
    if (previo[e.id] === undefined && !otros.length && disp.length) {
      const pt = k => carga[k] - (torres[k][e.torre] ? 6 : 0); // misma torre pesa como 6 tareas menos de carga
      const cand = disp.slice().sort((a, b) => pt(a) - pt(b) || (carga[a] - carga[b]));
      prop = cand[0]; carga[prop] += e.tareas.length; torres[prop][e.torre] = 1;
    }
    return { id: e.id, nombre: e.etiqueta || e.nombre, torre: e.torre, tareas: e.tareas.length, compartido: otros.map(k => pers[k].nombre), propuesto: otros.length ? '' : prop };
  });
  return { success: true, ausente: { codigo: c, nombre: pers[c].nombre }, items: items, yaMarcada: ausenciasDe(hoy).some(a => a.codigo === c),
    personas: disp.map(k => ({ codigo: k, nombre: pers[k].nombre, carga: carga[k] })).sort((a, b) => a.nombre.localeCompare(b.nombre)) };
}
function ausenciaGuardar(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const c = pad4(body.ausente), pers = personas(), hoy = hoyStr();
  if (!pers[c] || !pers[c].nombre || pers[c].perfil !== 'Limpieza') return { success: false, error: 'Persona no válida' };
  const rep = {};
  Object.keys(body.reparto || {}).forEach(id => { const k = pad4(body.reparto[id]); if (/^[A-Za-z0-9]+$/.test(id) && k !== c && pers[k] && pers[k].perfil === 'Limpieza') rep[id] = k; });
  return withLock(() => {
    deleteRowsWhere(SH_AUSENCIAS, r => cs(r[0]) === hoy && pad4(r[1]) === c);
    appendObj(SH_AUSENCIAS, { Fecha: hoy, Codigo: c, Nombre: pers[c].nombre, Reparto: JSON.stringify(rep), Marcada_Por: GA.nombre, At: isoNow() });
    const n = Object.keys(rep).length;
    evento('ausencia', 'persona', c, actorDe(GA), pers[c].nombre + ' no viene hoy · ' + n + ' espacio' + (n === 1 ? '' : 's') + ' cubierto' + (n === 1 ? '' : 's'));
    auditoria(GA.nombre, GA.perfil, 'Ausencia', pers[c].nombre + ' (' + c + ') · ' + n + ' espacios repartidos', body.userAgent);
    return { success: true, cubiertos: n };
  });
}
function ausenciaQuitar(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const c = pad4(body.ausente), hoy = hoyStr(), pers = personas();
  return withLock(() => {
    deleteRowsWhere(SH_AUSENCIAS, r => cs(r[0]) === hoy && pad4(r[1]) === c);
    evento('ausencia_quitada', 'persona', c, actorDe(GA), (pers[c] ? pers[c].nombre : c) + ' sí vino hoy');
    return { success: true };
  });
}

/* ===================== ETAPA 3: AVISOS, AYUDA, LICENCIAS Y ESTRELLAS ===================== */
const SH_AVISOS = 'Avisos', SH_AYUDA = 'Ayuda', SH_PERMISOS = 'Permisos', SH_ESTRELLAS = 'Estrellas', SH_SUSCRIPCIONES = 'Suscripciones';
const AYUDA_TIPOS = ['Me accidenté', 'Situación de riesgo', 'Necesito apoyo', 'Otro'];
const PERMISO_TIPOS = ['Vacaciones', 'Licencia médica', 'Permiso', 'Otro'];
function rowsDe(name) { try { return readObjs(name); } catch (e) { return []; } }
function nuevoId(p) { return p + new Date().getTime().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
function fechaOk(f) { return /^\d{4}-\d{2}-\d{2}$/.test(String(f || '')); }
function telefonos() {
  const out = {};
  rawRows(SH_PERSONAL).forEach(r => { const c = pad4(r[0]); if (c) out[c] = cs(r[4]); });
  return out;
}
function telNorm(t) {
  let d = String(t || '').replace(/[^0-9]/g, '');
  if (!d) return '';
  if (d.length === 9 && d[0] === '9') d = '56' + d;
  if (d.length === 8) d = '569' + d;
  return d.length >= 10 && d.length <= 15 ? d : '';
}
// Torres en que trabaja cada persona según sus espacios asignados.
function torresDePersonas(esp) {
  const m = {};
  esp.filter(e => e.activo).forEach(e => e.asignados.forEach(c => { if (c !== '*') { m[c] = m[c] || {}; m[c][e.torre] = 1; } }));
  const out = {}; Object.keys(m).forEach(c => { out[c] = Object.keys(m[c]).sort(); });
  return out;
}

/* ---------- avisos (mensajes directos al personal) ---------- */
function avisoEnviar(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const texto = cleanTxt(body.texto, 300);
  if (texto.length < 3) return { success: false, error: 'Escribe el mensaje' };
  const pers = personas(), para = body.para || {};
  let cods = [];
  const limpieza = Object.keys(pers).filter(c => pers[c].nombre && pers[c].activo && pers[c].perfil === 'Limpieza');
  if (para.tipo === 'todos') cods = limpieza;
  else if (para.tipo === 'torre') { const tp = torresDePersonas(espacios()); cods = limpieza.filter(c => (tp[c] || []).indexOf(String(para.torre || '').toUpperCase()) > -1); }
  else cods = (para.codigos || []).map(pad4).filter(c => limpieza.indexOf(c) > -1);
  cods = cods.filter((c, i) => cods.indexOf(c) === i);
  if (!cods.length) return { success: false, error: para.tipo === 'torre' ? 'Nadie tiene espacios asignados en esa torre' : 'Elige a quién enviarlo' };
  const grupo = nuevoId('g'), at = isoNow(), hoy = hoyStr();
  return withLock(() => {
    cods.forEach((c, i) => appendObj(SH_AVISOS, { Id: grupo + '-' + i, Grupo: grupo, At: at, Fecha: hoy, De: GA.nombre, De_Perfil: GA.perfil || 'Administración', Codigo: c, Nombre: pers[c].nombre, Texto: texto, Leido_At: '' }));
    evento('aviso', 'grupo', grupo, actorDe(GA), texto.slice(0, 120) + ' · a ' + cods.length + ' persona' + (cods.length === 1 ? '' : 's'));
    notificar({ codigos: cods }, '📣 ' + texto, 'De ' + GA.nombre + ' · Toca para responder', 'aviso-' + grupo);
    return { success: true, n: cods.length, grupo: grupo };
  });
}
function avisosDe(codigo) {
  const corte = fmt(new Date(Date.now() - 7 * 86400000), 'yyyy-MM-dd');
  return rowsDe(SH_AVISOS).filter(r => r.Codigo === codigo && (r.Fecha >= corte || !r.Leido_At)).slice(-20).reverse()
    .map(r => ({ id: r.Id, at: r.At, de: r.De, texto: r.Texto, leido: r.Leido_At, respuesta: r.Respuesta, respuestaAt: r.Respuesta_At }));
}
function respuestasRecientes() {
  const corte = isoNow(new Date(Date.now() - 2 * 3600000));
  return rowsDe(SH_AVISOS).filter(r => r.Respuesta_At && r.Respuesta_At >= corte).slice(-10)
    .map(r => ({ id: r.Id, nombre: r.Nombre, respuesta: r.Respuesta, at: r.Respuesta_At, texto: r.Texto }));
}
function aseoAvisoLeido(body) {
  const a = auth(body); if (!a.ok) return { success: false, error: a.error, tipo: a.tipo };
  const ids = [].concat(body.id || body.ids || []).map(String);
  return withLock(() => {
    let n = 0; const at = isoNow();
    const resp = cleanTxt(body.respuesta, 160);
    rowsDe(SH_AVISOS).forEach(r => {
      if (r.Codigo !== a.codigo || ids.indexOf(r.Id) === -1) return;
      const ch = {};
      if (!r.Leido_At) ch.Leido_At = at;
      if (resp) { ch.Respuesta = resp; ch.Respuesta_At = at; }
      if (Object.keys(ch).length) { updateObj(SH_AVISOS, r._r, ch); n++; if (resp) { evento('aviso_respuesta', 'aviso', r.Id, actorDe(a), resp + ' · a: ' + cleanTxt(r.Texto, 80)); notificar({ perfiles: ['Supervisora', 'Administración'] }, '💬 ' + a.nombre + ': ' + resp, 'Respondió a: ' + cleanTxt(r.Texto, 120), 'resp-' + r.Id); } }
    });
    return { success: true, n: n };
  });
}

/* ---------- botón de ayuda ---------- */
function aseoAyuda(body) {
  const a = auth(body); if (!a.ok) return { success: false, error: a.error, tipo: a.tipo };
  const tipo = AYUDA_TIPOS.indexOf(body.tipo) > -1 ? body.tipo : 'Necesito apoyo';
  const cid = cleanTxt(body.cid, 40);
  return withLock(() => {
    const R = rowsDe(SH_AYUDA);
    if (cid && R.some(r => r.Id === 'A-' + cid)) return { success: true, duplicado: true };
    const id = cid ? 'A-' + cid : nuevoId('A-');
    const torre = torreNorm(body.torre);
    appendObj(SH_AYUDA, { Id: id, At: isoNow(), Fecha: hoyStr(), Codigo: a.codigo, Nombre: a.nombre, Tipo: tipo, Detalle: cleanTxt(body.detalle, 300),
      Torre: torre === 'Z' ? 'Áreas comunes' : torre ? 'Torre ' + torre : '', Estado: 'Nueva', Atendida_At: '', Atendida_Por: '', Cerrada_At: '' });
    evento('ayuda', 'ayuda', id, actorDe(a), tipo + (body.detalle ? ' · ' + cleanTxt(body.detalle, 100) : ''));
    notificar({ perfiles: ['Supervisora', 'Administración'] }, '🆘 ' + a.nombre + ': ' + tipo, 'Pide ayuda' + (torre ? ' · ' + (torre === 'Z' ? 'Áreas comunes' : 'Torre ' + torre) : '') + (body.detalle ? ' · ' + cleanTxt(body.detalle, 100) : ''), 'ayuda-' + id);
    return { success: true, id: id };
  });
}
function ayudaOut(r) { return { id: r.Id, at: r.At, codigo: r.Codigo, nombre: r.Nombre, tipo: r.Tipo, detalle: r.Detalle, torre: r.Torre, estado: r.Estado, atendidaAt: r.Atendida_At, atendidaPor: r.Atendida_Por }; }
function ayudaActivas() { return rowsDe(SH_AYUDA).filter(r => r.Estado === 'Nueva' || r.Estado === 'En camino').map(ayudaOut); }
function ayudaAtender(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const estado = body.estado === 'Cerrada' ? 'Cerrada' : 'En camino';
  return withLock(() => {
    const r = rowsDe(SH_AYUDA).filter(x => x.Id === String(body.id))[0];
    if (!r) return { success: false, error: 'No se encontró el aviso de ayuda' };
    const ch = { Estado: estado };
    if (!r.Atendida_At) { ch.Atendida_At = isoNow(); ch.Atendida_Por = GA.nombre; }
    if (estado === 'Cerrada') ch.Cerrada_At = isoNow();
    updateObj(SH_AYUDA, r._r, ch);
    evento('ayuda_' + (estado === 'Cerrada' ? 'cerrada' : 'atendida'), 'ayuda', r.Id, actorDe(GA), r.Nombre + ' · ' + r.Tipo);
    if (estado === 'En camino') notificar({ codigos: [r.Codigo] }, '🏃 ' + GA.nombre + ' va en camino', 'Tu pedido de ayuda: ' + r.Tipo, 'ayuda-' + r.Id);
    return { success: true };
  });
}

/* ---------- licencias, vacaciones y permisos (ausencias por rango de fechas) ---------- */
let _permEnCurso = false;
function permisosRows() { return rowsDe(SH_PERMISOS); }
// Cada día, la primera vez que se consulta, quien tiene licencia queda marcada como ausente y su pauta se reparte sola.
function aplicarPermisosHoy() {
  if (_permEnCurso) return;
  const hoy = hoyStr(), P = permisosRows().filter(p => p.Desde <= hoy && p.Hasta >= hoy);
  if (!P.length) return;
  const props = PropertiesService.getScriptProperties();
  const pend = P.filter(p => !props.getProperty('perm_' + p.Id + '_' + hoy));
  if (!pend.length) return;
  _permEnCurso = true;
  try {
    pend.forEach(p => {
      const c = pad4(p.Codigo);
      const ya = rowsDe(SH_AUSENCIAS).some(r => r.Fecha === hoy && pad4(r.Codigo) === c);
      if (!ya) {
        const prop = propuestaAusencia(c);
        if (prop.success) {
          const rep = {}; prop.items.forEach(i => { if (i.propuesto) rep[i.id] = i.propuesto; });
          appendObj(SH_AUSENCIAS, { Fecha: hoy, Codigo: c, Nombre: p.Nombre, Reparto: JSON.stringify(rep), Marcada_Por: p.Tipo + ' (automático)', At: isoNow() });
          evento('ausencia', 'persona', c, { codigo: '', nombre: 'Sistema', perfil: '' }, p.Nombre + ' · ' + p.Tipo + ' · ' + Object.keys(rep).length + ' espacios repartidos solos');
        }
      }
      props.setProperty('perm_' + p.Id + '_' + hoy, '1');
    });
  } finally { _permEnCurso = false; }
}
function permisoGuardar(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const c = pad4(body.persona), pers = personas();
  if (!pers[c] || !pers[c].nombre || pers[c].perfil !== 'Limpieza') return { success: false, error: 'Elige a la persona' };
  const desde = String(body.desde || ''), hasta = String(body.hasta || body.desde || '');
  if (!fechaOk(desde) || !fechaOk(hasta)) return { success: false, error: 'Fechas no válidas' };
  if (hasta < desde) return { success: false, error: 'La fecha final es anterior a la inicial' };
  if (hasta < hoyStr()) return { success: false, error: 'Ese período ya pasó' };
  if ((new Date(hasta + 'T12:00:00') - new Date(desde + 'T12:00:00')) / 86400000 > 366) return { success: false, error: 'Máximo un año' };
  const tipo = PERMISO_TIPOS.indexOf(body.tipo) > -1 ? body.tipo : 'Permiso';
  return withLock(() => {
    const cruce = permisosRows().filter(p => pad4(p.Codigo) === c && p.Desde <= hasta && p.Hasta >= desde)[0];
    if (cruce) return { success: false, error: 'Ya tiene ' + cruce.Tipo.toLowerCase() + ' del ' + cruce.Desde + ' al ' + cruce.Hasta };
    const id = nuevoId('P');
    appendObj(SH_PERMISOS, { Id: id, Codigo: c, Nombre: pers[c].nombre, Tipo: tipo, Desde: desde, Hasta: hasta, Nota: cleanTxt(body.nota, 200), Por: GA.nombre, At: isoNow() });
    evento('permiso', 'persona', c, actorDe(GA), pers[c].nombre + ' · ' + tipo + ' del ' + desde + ' al ' + hasta);
    auditoria(GA.nombre, GA.perfil, 'Licencias', pers[c].nombre + ' · ' + tipo + ' ' + desde + ' → ' + hasta, body.userAgent);
    return { success: true, id: id };
  });
}
function permisoQuitar(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  return withLock(() => {
    const p = permisosRows().filter(x => x.Id === String(body.id))[0];
    if (!p) return { success: false, error: 'No se encontró' };
    deleteRowsWhere(SH_PERMISOS, r => cs(r[0]) === p.Id);
    const hoy = hoyStr();
    if (p.Desde <= hoy && p.Hasta >= hoy) deleteRowsWhere(SH_AUSENCIAS, r => cs(r[0]) === hoy && pad4(r[1]) === pad4(p.Codigo) && /automático/.test(cs(r[4])));
    evento('permiso_quitado', 'persona', pad4(p.Codigo), actorDe(GA), p.Nombre + ' · ' + p.Tipo + ' ' + p.Desde + ' → ' + p.Hasta);
    return { success: true };
  });
}

/* ---------- estrellas (reconocimiento) ---------- */
function estrellaDar(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const c = pad4(body.persona), pers = personas();
  if (!pers[c] || !pers[c].nombre || pers[c].perfil !== 'Limpieza') return { success: false, error: 'Elige a la persona' };
  const motivo = cleanTxt(body.motivo, 160) || '¡Excelente trabajo!';
  return withLock(() => {
    const id = nuevoId('S');
    appendObj(SH_ESTRELLAS, { Id: id, At: isoNow(), Fecha: hoyStr(), Codigo: c, Nombre: pers[c].nombre, Motivo: motivo, Por: GA.nombre, Visto_At: '' });
    evento('estrella', 'persona', c, actorDe(GA), pers[c].nombre + ' · ' + motivo);
    notificar({ codigos: [c] }, '⭐ ' + motivo, '¡Ganaste una estrella! Toca para verla', 'estrella-' + id);
    return { success: true, id: id };
  });
}
function estrellasDe(codigo) {
  const mes = hoyStr().slice(0, 7), R = rowsDe(SH_ESTRELLAS).filter(r => r.Codigo === codigo);
  return { mes: R.filter(r => r.Fecha.slice(0, 7) === mes).length, total: R.length,
    nuevas: R.filter(r => !r.Visto_At).map(r => ({ id: r.Id, motivo: r.Motivo, por: r.Por, at: r.At })) };
}
function aseoEstrellaVista(body) {
  const a = auth(body); if (!a.ok) return { success: false, error: a.error, tipo: a.tipo };
  const ids = [].concat(body.ids || body.id || []).map(String);
  return withLock(() => {
    const at = isoNow();
    rowsDe(SH_ESTRELLAS).forEach(r => { if (r.Codigo === a.codigo && ids.indexOf(r.Id) > -1 && !r.Visto_At) updateObj(SH_ESTRELLAS, r._r, { Visto_At: at }); });
    return { success: true };
  });
}

/* ---------- pantalla de gestión: avisos, ayuda, WhatsApp, licencias y estrellas ---------- */
function equipoComunicacion(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const pers = personas(), tel = telefonos(), tp = torresDePersonas(espacios()), hoy = hoyStr(), mes = hoy.slice(0, 7);
  const E = rowsDe(SH_ESTRELLAS);
  const personasL = Object.keys(pers).filter(c => pers[c].nombre && pers[c].activo).sort((a, b) => pers[a].nombre.localeCompare(pers[b].nombre))
    .map(c => ({ codigo: c, nombre: pers[c].nombre, perfil: pers[c].perfil, telefono: tel[c] || '', wsp: telNorm(tel[c]), torres: tp[c] || [],
      estrellasMes: E.filter(r => r.Codigo === c && r.Fecha.slice(0, 7) === mes).length }));
  const corte = fmt(new Date(Date.now() - 30 * 86400000), 'yyyy-MM-dd'), grupos = {}, orden = [];
  rowsDe(SH_AVISOS).filter(r => r.Fecha >= corte).forEach(r => {
    if (!grupos[r.Grupo]) { grupos[r.Grupo] = { grupo: r.Grupo, at: r.At, de: r.De, texto: r.Texto, para: [] }; orden.push(r.Grupo); }
    grupos[r.Grupo].para.push({ codigo: r.Codigo, nombre: r.Nombre, leido: r.Leido_At, respuesta: r.Respuesta, respuestaAt: r.Respuesta_At });
  });
  const avisos = orden.reverse().slice(0, 40).map(g => grupos[g]);
  const ayuda = rowsDe(SH_AYUDA).filter(r => r.Estado !== 'Cerrada' || r.Fecha >= corte).slice(-30).reverse().map(ayudaOut);
  const permisos = permisosRows().filter(p => p.Hasta >= hoy).sort((a, b) => a.Desde < b.Desde ? -1 : 1)
    .map(p => ({ id: p.Id, codigo: pad4(p.Codigo), nombre: p.Nombre, tipo: p.Tipo, desde: p.Desde, hasta: p.Hasta, nota: p.Nota, por: p.Por, hoy: p.Desde <= hoy }));
  const estrellas = E.slice(-20).reverse().map(r => ({ id: r.Id, at: r.At, codigo: r.Codigo, nombre: r.Nombre, motivo: r.Motivo, por: r.Por, visto: r.Visto_At }));
  return { success: true, hoy: hoy, personas: personasL, avisos: avisos, ayuda: ayuda, permisos: permisos, estrellas: estrellas,
    tiposAyuda: AYUDA_TIPOS, tiposPermiso: PERMISO_TIPOS };
}
function personalTelefonos(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const items = {}; (body.items || []).forEach(it => { const c = pad4(it.codigo); if (c) items[c] = String(it.telefono || '').replace(/[^0-9+ ]/g, '').trim().slice(0, 20); });
  return withLock(() => {
    const s = sh(SH_PERSONAL), n = s.getLastRow(); if (n < 2) return { success: false, error: 'Hoja Personal vacía' };
    const cods = s.getRange(2, 1, n - 1, 1).getValues(), cur = s.getRange(2, 5, n - 1, 1).getValues();
    const out = cods.map((r, i) => [items[pad4(r[0])] !== undefined ? items[pad4(r[0])] : cs(cur[i][0])]);
    s.getRange(2, 5, out.length, 1).setNumberFormat('@').setValues(out);
    auditoria(GA.nombre, GA.perfil, 'Personal', 'Actualizó teléfonos para WhatsApp', body.userAgent);
    return { success: true };
  });
}

/* ===================== NOTIFICACIONES PUSH ===================== */
function pushSuscribir(body) {
  let codigo, perfil;
  if (body.admin_codigo) { const GA = gestion(body); if (!GA) return sinPermiso(); codigo = GA.perfil === 'Supervisora' ? GA.codigo : 'ADMIN'; perfil = GA.perfil === 'Supervisora' ? 'Supervisora' : 'Administración'; }
  else { const a = auth(body, null); if (!a.ok) return { success: false, error: a.error, tipo: a.tipo }; codigo = a.codigo; perfil = a.perfil; }
  const sub = body.suscripcion || {}, ep = String(sub.endpoint || '');
  if (!/^https:\/\//.test(ep) || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) return { success: false, error: 'Suscripción no válida' };
  return withLock(() => {
    deleteRowsWhere(SH_SUSCRIPCIONES, r => cs(r[2]) === ep);
    appendObj(SH_SUSCRIPCIONES, { Codigo: codigo, Perfil: perfil, Endpoint: ep, Datos: JSON.stringify({ endpoint: ep, keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) } }), At: isoNow(), Dispositivo: String(body.device || '').slice(0, 60) });
    return { success: true };
  });
}
// Prueba: manda una notificación a este mismo equipo 15 segundos después, para alcanzar a bloquear el celular.
function pushPrueba(body) {
  let codigo;
  if (body.admin_codigo) { const GA = gestion(body); if (!GA) return sinPermiso(); codigo = GA.perfil === 'Supervisora' ? GA.codigo : 'ADMIN'; }
  else { const a = auth(body, null); if (!a.ok) return { success: false, error: a.error, tipo: a.tipo }; codigo = a.codigo; }
  if (!enSupabase()) return { success: false, error: 'Las notificaciones funcionan solo en el servidor nuevo.' };
  const n = readObjs(SH_SUSCRIPCIONES).filter(r => cs(r.Codigo) === codigo).length;
  if (!n) return { success: false, error: 'Este equipo no está registrado. Toca Activar de nuevo.' };
  notificar({ codigos: [codigo] }, '✅ Prueba desde el servidor', 'Si ves esto con el celular bloqueado, las notificaciones funcionan.', 'prueba-srv', 15000);
  return { success: true, equipos: n };
}
function pushQuitar(body) {
  const ep = String((body.suscripcion && body.suscripcion.endpoint) || body.endpoint || '');
  if (!ep) return { success: false, error: 'Falta la suscripción' };
  return withLock(() => { deleteRowsWhere(SH_SUSCRIPCIONES, r => cs(r[2]) === ep); return { success: true }; });
}

/* ===================== TRASPASO A SUPABASE ===================== */
// Se corre UNA vez a mano desde el editor de Apps Script (elegir "migrarASupabase" y Ejecutar).
// Copia todas las hojas y propiedades a la base de Supabase. Se puede repetir: reemplaza lo que haya allá.
const SUPABASE_API = 'https://vcjztbfmheypqxibcees.supabase.co/functions/v1/limpieza-api';
function migrarASupabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), hojas = {};
  ss.getSheets().forEach(s => {
    const n = s.getLastRow(), c = s.getLastColumn();
    hojas[s.getName()] = n && c ? s.getRange(1, 1, n, c).getValues().map(r => r.map(x => x instanceof Date ? Utilities.formatDate(x, tz(), "yyyy-MM-dd'T'HH:mm:ss") : x)) : [];
  });
  const props = PropertiesService.getScriptProperties().getProperties();
  const res = UrlFetchApp.fetch(SUPABASE_API, { method: 'post', contentType: 'text/plain', muteHttpExceptions: true,
    payload: JSON.stringify({ action: '__importarPlanilla', clave: getConfig('Passcode_Admin'), hojas: hojas, props: props }) });
  Logger.log(res.getContentText());
  return res.getContentText();
}

/* ===================== CALIDAD (rondas de la Supervisora) ===================== */

function calidadRows() { try { return readObjs(SH_CALIDAD); } catch (e) { return []; } }
function ultimaCalidad() {
  const out = {};
  calidadRows().forEach(r => { const prev = out[r.Espacio_Id]; if (!prev || r.At > prev.at) out[r.Espacio_Id] = { nota: parseInt(r.Nota, 10) || 0, fecha: r.Fecha, at: r.At, por: r.Por_Nombre, com: r.Comentario, foto: r.Foto_Url }; });
  return out;
}
// Lugares sugeridos para la ronda de hoy: los que llevan más días sin revisar y ya tienen trabajo hecho hoy.
function calidadSugeridos(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const hoy = hoyStr(), esp = conAusencias(espacios(), hoy), cumpl = cumplDe(hoy), ult = ultimaCalidad(), pers = personas();
  const hechos = {}; cumpl.forEach(c => { hechos[c.ref] = 1; });
  const revisadosHoy = calidadRows().filter(r => r.Fecha === hoy);
  const yaHoy = {}; revisadosHoy.forEach(r => { yaHoy[r.Espacio_Id] = 1; });
  const hoyMs = new Date(hoy + 'T12:00:00').getTime();
  const L = esp.filter(e => e.activo && e.tareas.length && e.asignados.length && frecuenciaHoy(e.frecuencia) && !yaHoy[e.id]).map(e => {
    let h = 0; e.tareas.forEach((t, i) => { if (hechos['E:' + e.id + ':' + i]) h++; });
    const u = ult[e.id], dias = u ? Math.round((hoyMs - new Date(u.fecha + 'T12:00:00').getTime()) / 86400000) : 999;
    return { id: e.id, nombre: e.etiqueta || e.nombre, torre: e.torre, piso: e.piso, zona: e.zona, avance: Math.round(h * 100 / e.tareas.length), dias: dias,
      ultima: u ? { nota: u.nota, fecha: u.fecha } : null, quien: e.asignados.map(c => c === '*' ? 'Todas' : (pers[c] ? pers[c].nombre : c)).join(', ') };
  });
  L.sort((a, b) => ((b.avance >= 50 ? 1 : 0) - (a.avance >= 50 ? 1 : 0)) || (b.dias - a.dias) || (b.avance - a.avance));
  return { success: true, meta: cfgNum('Calidad_Meta_Dia', 8), hechasHoy: revisadosHoy.length, sugeridos: L.slice(0, 12),
    hoyLista: revisadosHoy.map(r => ({ lugar: r.Lugar, nota: parseInt(r.Nota, 10) || 0, hora: r.At.slice(11, 16), por: r.Por_Nombre })) };
}
function calidadGuardar(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const e = espacios().filter(x => x.id === String(body.espacio || ''))[0];
  if (!e) return { success: false, error: 'Ese espacio no existe' };
  const nota = parseInt(body.nota, 10);
  if (!(nota >= 1 && nota <= 5)) return { success: false, error: 'Elige una nota de 1 a 5' };
  const com = cleanTxt(body.comentario, 300);
  if (nota <= 2 && !com) return { success: false, error: 'Con nota baja, escribe qué faltó' };
  const cid = cleanTxt(body.cid || '', 40);
  if (cid) { const prev = calidadRows().filter(r => r.Id === cid)[0]; if (prev) return { success: true, id: prev.Id, duplicado: true }; }
  let fotoId = '', fotoUrl = '';
  if (body.foto_base64 && String(body.foto_base64).length < RESPALDO_MAX_B64) { try { const f = savePhoto(body.foto_base64, 'image/jpeg', 'CAL'); fotoId = f.id; fotoUrl = f.url; } catch (x) { /* sin foto */ } }
  const id = cid || ('q' + new Date().getTime().toString(36) + Math.floor(Math.random() * 1296).toString(36));
  return withLock(() => {
    appendObj(SH_CALIDAD, { Id: id, At: isoNow(), Fecha: hoyStr(), Espacio_Id: e.id, Lugar: e.etiqueta || e.nombre, Torre: e.torre, Piso: e.piso, Nota: String(nota), Comentario: com,
      Foto_Id: fotoId, Foto_Url: fotoUrl, Por_Codigo: GA.codigo || 'admin', Por_Nombre: GA.nombre });
    evento('calidad', 'espacio', e.id, actorDe(GA), (e.etiqueta || e.nombre) + ' · nota ' + nota + (com ? ' · ' + com : ''));
    return { success: true, id: id };
  });
}

/* ===================== INSUMOS ===================== */

const INSUMOS_BASE = [
  ['Cloro', 'litro'], ['Detergente', 'litro'], ['Desengrasante', 'litro'], ['Limpiavidrios', 'botella'], ['Lavalozas', 'litro'],
  ['Desinfectante de pisos', 'litro'], ['Cera para pisos', 'litro'], ['Bolsas de basura grandes', 'paquete'], ['Bolsas de basura chicas', 'paquete'],
  ['Papel higiénico', 'rollo'], ['Toalla de papel', 'rollo'], ['Jabón líquido', 'litro'], ['Paños de microfibra', 'unidad'],
  ['Guantes', 'par'], ['Mascarillas', 'unidad'], ['Esponjas', 'unidad'], ['Trapero / mopa', 'unidad'], ['Escoba', 'unidad'], ['Pala', 'unidad']
];
const SOL_ESTADOS = ['Pendiente', 'Pedido', 'Entregado', 'Rechazado'];

function insumosCatalogo(soloActivos) {
  let rows = [];
  try { rows = readObjs(SH_INSUMOS); } catch (e) {}
  if (!rows.length) {
    withLock(() => { if (!readObjs(SH_INSUMOS).length) INSUMOS_BASE.forEach((x, i) => appendObj(SH_INSUMOS, { Id: 'i' + (i + 1), Nombre: x[0], Unidad: x[1], Activo: 'Sí', Orden: String(i + 1) })); });
    rows = readObjs(SH_INSUMOS);
  }
  return rows.map(r => ({ id: r.Id, nombre: r.Nombre, unidad: r.Unidad || 'unidad', activo: esSi(r.Activo), orden: +r.Orden || 999 }))
    .filter(x => !soloActivos || x.activo).sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre));
}
function solicitudesRows() { try { return readObjs(SH_SOLICITUDES); } catch (e) { return []; } }
function solObj(r) {
  return { id: r.Id, at: r.At, fecha: r.Fecha, codigo: r.Codigo, nombre: r.Nombre, insumoId: r.Insumo_Id, insumo: r.Insumo, unidad: r.Unidad,
    cantidad: +r.Cantidad || 0, torre: r.Torre, lugar: r.Lugar, nota: r.Nota, estado: r.Estado, pedido: r.Pedido_Id, cerradaAt: r.Cerrada_At, motivo: r.Motivo };
}
// Personal: catálogo + sus últimas solicitudes
function insumosPersonal(body) {
  const a = auth(body, null);
  if (!a.ok) return { success: false, error: a.error, tipo: a.tipo };
  const mias = solicitudesRows().filter(r => r.Codigo === a.codigo).slice(-30).reverse().map(solObj);
  return { success: true, catalogo: insumosCatalogo(true), mias: mias };
}
// Personal (o Supervisora): pide uno o varios insumos
function insumoSolicitar(body) {
  const a = auth(body, null);
  if (!a.ok) return { success: false, error: a.error, tipo: a.tipo };
  const cat = {}; insumosCatalogo(true).forEach(x => { cat[x.id] = x; });
  const items = (body.items || []).map(x => ({ id: String(x.insumo_id || ''), cant: Math.round(+x.cantidad || 0) })).filter(x => cat[x.id] && x.cant > 0 && x.cant <= 500);
  if (!items.length) return { success: false, error: 'Elige al menos un insumo y su cantidad' };
  const torre = /^[ABCDZ]$/.test(String(body.torre || '')) ? body.torre : '';
  const lugar = cleanTxt(body.lugar, 80), nota = cleanTxt(body.nota, 200), cid = cleanTxt(body.cid || '', 40);
  return withLock(() => {
    if (cid && solicitudesRows().some(r => r.Id.indexOf(cid + '-') === 0)) return { success: true, duplicado: true };
    const at = isoNow(), f = hoyStr();
    items.forEach((x, i) => appendObj(SH_SOLICITUDES, { Id: (cid || ('s' + Date.now().toString(36))) + '-' + i, At: at, Fecha: f, Codigo: a.codigo, Nombre: a.nombre,
      Insumo_Id: x.id, Insumo: cat[x.id].nombre, Unidad: cat[x.id].unidad, Cantidad: String(x.cant), Torre: torre, Lugar: lugar, Nota: nota, Estado: 'Pendiente' }));
    evento('insumos_pedidos', 'persona', a.codigo, { codigo: a.codigo, nombre: a.nombre, perfil: a.perfil }, items.map(x => x.cant + ' ' + cat[x.id].nombre).join(', '));
    return { success: true, n: items.length };
  });
}
function consolidar(list) {
  const m = {};
  list.forEach(s => { const k = s.insumoId; const o = m[k] = m[k] || { insumoId: k, insumo: s.insumo, unidad: s.unidad, total: 0, quienes: [] }; o.total += s.cantidad; o.quienes.push((s.nombre.split(' ')[0]) + (s.torre ? ' (' + (s.torre === 'Z' ? 'AC' : s.torre) + ')' : '') + ' ' + s.cantidad); });
  return Object.keys(m).map(k => m[k]).sort((a, b) => a.insumo.localeCompare(b.insumo));
}
// Supervisora y Administración: resumen que se va armando solo
function insumosGestion(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const all = solicitudesRows().map(solObj);
  const pend = all.filter(s => s.estado === 'Pendiente');
  const pedidos = (function () { try { return readObjs(SH_PEDIDOS); } catch (e) { return []; } })().slice(-20).reverse().map(r => {
    let items = []; try { items = JSON.parse(r.Items || '[]'); } catch (e) {}
    return { id: r.Id, at: r.At, por: r.Por, items: items, nota: r.Nota, estado: r.Estado, n: (r.Solicitudes || '').split(',').filter(Boolean).length };
  });
  const mes = hoyStr().slice(0, 7), porTorre = {};
  all.filter(s => s.fecha.slice(0, 7) === mes && s.estado !== 'Rechazado').forEach(s => {
    const t = s.torre || '—'; const k = s.insumo + '|' + s.unidad;
    porTorre[k] = porTorre[k] || { insumo: s.insumo, unidad: s.unidad, A: 0, B: 0, C: 0, D: 0, Z: 0, '—': 0, total: 0 };
    porTorre[k][t] += s.cantidad; porTorre[k].total += s.cantidad;
  });
  return { success: true, catalogo: insumosCatalogo(false), pendientes: pend, consolidado: consolidar(pend),
    enPedido: all.filter(s => s.estado === 'Pedido'), pedidos: pedidos,
    mes: mes, consumoMes: Object.keys(porTorre).map(k => porTorre[k]).sort((a, b) => b.total - a.total),
    contacto: { whatsapp: String(getConfig('Insumos_WhatsApp') || '').replace(/\D/g, ''), correo: cleanTxt(getConfig('Insumos_Correo'), 120) } };
}
// Marca solicitudes como entregadas o rechazadas
function insumoCerrar(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const estado = body.estado === 'Rechazado' ? 'Rechazado' : 'Entregado';
  const ids = {}; (body.ids || []).forEach(i => { ids[String(i)] = 1; });
  const motivo = cleanTxt(body.motivo, 160);
  if (estado === 'Rechazado' && !motivo) return { success: false, error: 'Escribe el motivo' };
  return withLock(() => {
    let n = 0; const at = isoNow();
    solicitudesRows().forEach(r => { if (ids[r.Id] && (r.Estado === 'Pendiente' || r.Estado === 'Pedido')) { updateObj(SH_SOLICITUDES, r._r, { Estado: estado, Cerrada_At: at, Cerrada_Por: GA.nombre, Motivo: motivo }); n++; } });
    if (n) evento('insumos_' + estado.toLowerCase(), 'insumos', '', actorDe(GA), n + ' solicitud' + (n === 1 ? '' : 'es') + (motivo ? ' · ' + motivo : ''));
    return { success: true, n: n };
  });
}
// Arma un pedido para Administración con las solicitudes elegidas (más extras que agregue la Supervisora)
function insumoPedidoCrear(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const ids = {}; (body.ids || []).forEach(i => { ids[String(i)] = 1; });
  const cat = {}; insumosCatalogo(false).forEach(x => { cat[x.id] = x; });
  const extras = (body.extras || []).map(x => ({ id: String(x.insumo_id || ''), cant: Math.round(+x.cantidad || 0) })).filter(x => cat[x.id] && x.cant > 0 && x.cant <= 1000);
  const nota = cleanTxt(body.nota, 300);
  return withLock(() => {
    const sel = solicitudesRows().filter(r => ids[r.Id] && r.Estado === 'Pendiente');
    if (!sel.length && !extras.length) return { success: false, error: 'Elige qué va en el pedido' };
    const n = cfgNum('Contador_Pedido', 0) + 1; setConfig('Contador_Pedido', n);
    const id = 'PED-' + ('000' + n).slice(-4);
    const base = consolidar(sel.map(solObj));
    extras.forEach(x => { const o = base.filter(b => b.insumoId === x.id)[0]; if (o) { o.total += x.cant; o.quienes.push('Bodega ' + x.cant); } else base.push({ insumoId: x.id, insumo: cat[x.id].nombre, unidad: cat[x.id].unidad, total: x.cant, quienes: ['Bodega ' + x.cant] }); });
    base.sort((a, b) => a.insumo.localeCompare(b.insumo));
    appendObj(SH_PEDIDOS, { Id: id, At: isoNow(), Por: GA.nombre, Perfil: GA.perfil || 'Administración', Items: JSON.stringify(base), Solicitudes: sel.map(r => r.Id).join(','), Nota: nota, Estado: 'Enviado' });
    sel.forEach(r => updateObj(SH_SOLICITUDES, r._r, { Estado: 'Pedido', Pedido_Id: id }));
    evento('insumos_pedido', 'pedido', id, actorDe(GA), base.map(b => b.total + ' ' + b.insumo).join(', '));
    return { success: true, pedido: { id: id, at: isoNow(), por: GA.nombre, items: base, nota: nota, estado: 'Enviado', n: sel.length } };
  });
}
// Administración marca el pedido como recibido/comprado; las solicitudes pasan a Entregado cuando la Supervisora reparte
function insumoPedidoEstado(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const est = ['Enviado', 'Aprobado', 'Comprado', 'Entregado'].indexOf(body.estado) > -1 ? body.estado : '';
  if (!est) return { success: false, error: 'Estado no válido' };
  return withLock(() => {
    const r = readObjs(SH_PEDIDOS).filter(x => x.Id === String(body.id || ''))[0];
    if (!r) return { success: false, error: 'Ese pedido no existe' };
    updateObj(SH_PEDIDOS, r._r, { Estado: est });
    if (est === 'Entregado') { const ids = {}; r.Solicitudes.split(',').forEach(i => { ids[i] = 1; }); const at = isoNow(); solicitudesRows().forEach(s => { if (ids[s.Id] && s.Estado === 'Pedido') updateObj(SH_SOLICITUDES, s._r, { Estado: 'Entregado', Cerrada_At: at, Cerrada_Por: GA.nombre }); }); }
    evento('insumos_pedido_' + est.toLowerCase(), 'pedido', r.Id, actorDe(GA), est);
    return { success: true };
  });
}
function insumoCatalogoSave(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const items = (body.items || []).slice(0, 80).map((x, i) => ({ id: /^[a-z0-9]{1,12}$/i.test(String(x.id || '')) ? String(x.id) : '', nombre: cleanTxt(x.nombre, 50), unidad: cleanTxt(x.unidad, 20) || 'unidad', activo: x.activo !== false, orden: i + 1 })).filter(x => x.nombre);
  if (!items.length) return { success: false, error: 'La lista no puede quedar vacía' };
  return withLock(() => {
    insumosCatalogo(false);
    const prev = {}; readObjs(SH_INSUMOS).forEach(r => { prev[r.Id] = r; });
    let k = Object.keys(prev).length + 1;
    deleteRowsWhere(SH_INSUMOS, () => true);
    const vistos = {};
    items.forEach(x => { let id = x.id && prev[x.id] && !vistos[x.id] ? x.id : ''; while (!id) { const c = 'i' + (k++); if (!prev[c] && !vistos[c]) id = c; } vistos[id] = 1;
      appendObj(SH_INSUMOS, { Id: id, Nombre: x.nombre, Unidad: x.unidad, Activo: x.activo ? 'Sí' : '', Orden: String(x.orden) }); });
    Object.keys(prev).forEach(id => { if (!vistos[id]) appendObj(SH_INSUMOS, { Id: id, Nombre: prev[id].Nombre, Unidad: prev[id].Unidad, Activo: '', Orden: '999' }); });
    auditoria(GA.nombre, GA.perfil, 'Catálogo de insumos', items.length + ' insumos', body.userAgent);
    return { success: true };
  });
}

const SEMAFORO = { verde: 85, amarillo: 60 };
const REITERADO = { reportes: 3, diasReportes: 7, racha: 3, pisosBajos: 3, bajo: 50, tareas: 3, diasTareas: 14 };

// Estado de cada espacio: hoy (tareas hechas y pendientes) y últimos 7 días (por día), más alertas para gestionar.
// La Supervisora no recibe alertas basadas en reportes.
function torresEstado(body) {
  const GA = gestion(body); if (!GA) return sinPermiso();
  const pers = personas();
  const hoy = hoyStr();
  const ausHoy = ausenciasDe(hoy);
  const esp = conAusencias(espacios(), hoy, ausHoy);
  const calU = ultimaCalidad();
  const fechas = [];
  if (body.semana) { // semana actual, de lunes a domingo (para el resumen impreso)
    const lunes = Date.now() - (diaSemana() - 1) * 86400000;
    for (let i = 0; i < 7; i++) { const d = new Date(lunes + i * 86400000); fechas.push({ f: fmt(d, 'yyyy-MM-dd'), u: diaSemana(d) }); }
  } else for (let i = 6; i >= 0; i--) { const d = new Date(Date.now() - i * 86400000); fechas.push({ f: fmt(d, 'yyyy-MM-dd'), u: diaSemana(d) }); }
  // marcas únicas por día y tarea (si dos personas comparten un espacio, basta que una la marque)
  const marcas = {};
  rawRows(SH_CUMPLIMIENTO).forEach(r => {
    const f = cs(r[0]).slice(0, 10), ref = cs(r[3]);
    if (f < fechas[0].f || ref.indexOf('E:') !== 0) return;
    const k = f + '|' + ref;
    if (!marcas[k]) marcas[k] = { hora: cs(r[5]), por: cs(r[2]) || pad4(r[1]) };
  });
  const nombre = c => c === '*' ? 'Todas las personas' : (pers[c] && pers[c].nombre ? pers[c].nombre : c);
  const fotosHoy = body.semana ? {} : respaldosDe(hoy, '');
  const out = esp.map(e => {
    const asignado = e.asignados.length > 0;
    const dias = fechas.map(d => {
      const toca = e.activo && asignado && e.tareas.length && frecuenciaEnDia(e.frecuencia, d.u);
      let h = 0;
      if (toca) e.tareas.forEach((t, i) => { if (marcas[d.f + '|E:' + e.id + ':' + i]) h++; });
      return { f: d.f, e: toca ? e.tareas.length : 0, h: h };
    });
    const dHoy = dias.filter(d => d.f === hoy)[0] || { e: 0, h: 0 };
    const tocaHoy = dHoy.e > 0;
    const tareas = e.tareas.map((t, i) => { const m = marcas[hoy + '|E:' + e.id + ':' + i]; return { t: t, hecho: !!m, hora: m ? m.hora : '', por: m ? m.por : '' }; });
    // días seguidos sin ninguna marca (desde hoy hacia atrás; si hoy aún no marcan nada, se cuenta desde ayer)
    let racha = 0;
    if (!body.semana) for (let i = 6; i >= 0; i--) {
      const d = dias[i];
      if (!d.e) continue;
      if (d.h === 0) racha++;
      else break;
    }
    if (!body.semana && dias[6].e && dias[6].h === 0 && racha > 0) racha--; // hoy todavía puede marcarse
    return { id: e.id, nombre: e.nombre, torre: e.torre, piso: e.piso, zona: e.zona, activo: e.activo, frecuencia: e.frecuencia,
      plantilla: e.plantillaNombre, asignados: e.asignados.map(nombre), codigos: e.asignados, tocaHoy: tocaHoy, sinAsignar: e.activo && !asignado,
      tareas: tareas, dias: dias, racha: racha, fotos: fotosHoy['E:' + e.id] || [], horaLimite: e.horaLimite || '', ausentes: e.ausentes || [],
      cubre: Object.keys(e.cubreDe || {}).map(c => nombre(c) + ' cubre a ' + e.cubreDe[c]), calidad: calU[e.id] || null };
  });
  // --- alertas ---
  const alertas = [];
  const torreDe = t => /^Torre ([A-D])$/.exec(t) ? /^Torre ([A-D])$/.exec(t)[1] : (t === 'Común' ? 'Z' : '');
  const lugar = (t, p, z) => (t === 'Z' ? (z || 'Área común') : [p !== '' && !isNaN(parseInt(p, 10)) ? (parseInt(p, 10) < 0 ? 'Subterráneo ' + Math.abs(parseInt(p, 10)) : 'Piso ' + parseInt(p, 10)) : 'Toda la torre', z].filter(Boolean).join(' · '));
  // 1) reportes del mismo tipo en el mismo piso (solo Administración)
  if (!esSup(GA)) {
    const corte = fmt(new Date(Date.now() - (REITERADO.diasReportes - 1) * 86400000), 'yyyy-MM-dd');
    const G = {};
    readObjs(SH_REPORTES).forEach(r => {
      if (r.Reportado_At.slice(0, 10) < corte) return;
      const t = torreDe(r.Torre); if (!t) return;
      const k = t + '|' + (t === 'Z' ? '' : r.Piso) + '|' + (t === 'Z' ? r.Zona : '') + '|' + r.Categoria;
      (G[k] = G[k] || []).push(r);
    });
    Object.keys(G).forEach(k => {
      const L = G[k]; if (L.length < REITERADO.reportes) return;
      const r = L[0], t = torreDe(r.Torre), derivados = L.filter(x => x.Estado === 'Derivado').length;
      alertas.push({ tipo: 'reportes', torre: t, piso: t === 'Z' ? '' : r.Piso, zona: t === 'Z' ? r.Zona : '', espacio: r.Espacio_Id || '', n: L.length,
        titulo: lugar(t, t === 'Z' ? '' : r.Piso, t === 'Z' ? r.Zona : ''), detalle: L.length + ' reportes de ' + r.Categoria.toLowerCase() + ' en ' + REITERADO.diasReportes + ' días' + (derivados ? ' (' + derivados + ' ya derivados a Mantención)' : ''),
        accion: derivados === L.length ? 'Seguimiento' : 'Revisar el origen', nivel: derivados === L.length ? 'info' : 'rojo' });
    });
  }
  // 2) pauta sin marcar varios días seguidos
  out.forEach(e => {
    if (e.racha >= REITERADO.racha) alertas.push({ tipo: 'racha', torre: e.torre, piso: e.piso, zona: e.zona, espacio: e.id, n: e.racha,
      titulo: lugar(e.torre, e.piso, e.zona), detalle: 'Pauta sin marcar ' + e.racha + ' días seguidos · ' + (e.asignados.join(', ') || 'sin asignar'), accion: 'Hablar con la persona', nivel: 'amarillo' });
  });
  // 3) una misma persona con varios espacios bajo el 50% en la semana
  const porPersona = {};
  out.forEach(e => {
    const E = e.dias.reduce((a, d) => a + d.e, 0), H = e.dias.reduce((a, d) => a + d.h, 0);
    if (!E || H * 100 / E >= REITERADO.bajo) return;
    e.codigos.filter(c => c !== '*').forEach(c => { (porPersona[c] = porPersona[c] || []).push(e); });
  });
  Object.keys(porPersona).forEach(c => {
    const L = porPersona[c]; if (L.length < REITERADO.pisosBajos) return;
    const t = L[0].torre;
    alertas.push({ tipo: 'persona', torre: t, piso: L[0].piso, zona: '', espacio: L[0].id, codigo: c, n: L.length,
      titulo: nombre(c) + ' · ' + L.length + ' espacios', detalle: 'Bajo ' + REITERADO.bajo + '% esta semana: ' + L.slice(0, 4).map(e => (e.torre !== 'Z' ? e.torre + ' ' : '') + lugar(e.torre, e.piso, e.zona)).join(', ') + (L.length > 4 ? '…' : ''),
      accion: 'Redistribuir espacios', nivel: 'amarillo' });
  });
  // 4) tareas puntuales que se repiten en el mismo espacio → candidata a pauta
  const corteT = fmt(new Date(Date.now() - (REITERADO.diasTareas - 1) * 86400000), 'yyyy-MM-dd');
  const GT = {};
  readObjs(SH_TAREAS).forEach(t => {
    if (!t.Espacio_Id || t.Estado === 'Anulada' || t.Fecha < corteT) return;
    const k = t.Espacio_Id + '|' + (t.Grupo || t.Id);
    GT[t.Espacio_Id] = GT[t.Espacio_Id] || {}; GT[t.Espacio_Id][t.Grupo || t.Id] = t;
  });
  Object.keys(GT).forEach(id => {
    const L = Object.keys(GT[id]).map(k => GT[id][k]); if (L.length < REITERADO.tareas) return;
    const e = out.filter(x => x.id === id)[0]; if (!e) return;
    alertas.push({ tipo: 'tareas', torre: e.torre, piso: e.piso, zona: e.zona, espacio: id, n: L.length,
      titulo: lugar(e.torre, e.piso, e.zona), detalle: L.length + ' tareas puntuales en ' + REITERADO.diasTareas + ' días (ej: ' + cleanTxt(L[L.length - 1].Texto, 60) + ')', accion: 'Subir a la pauta', nivel: 'azul' });
  });
  if (!body.semana) {
    const ahora = horaStr();
    // 5) hora límite pasada con tareas pendientes
    out.forEach(e => {
      if (!e.tocaHoy || !e.horaLimite || ahora < e.horaLimite) return;
      const pend = e.tareas.filter(t => !t.hecho).length; if (!pend) return;
      alertas.push({ tipo: 'hora', torre: e.torre, piso: e.piso, zona: e.zona, espacio: e.id, n: pend,
        titulo: lugar(e.torre, e.piso, e.zona), detalle: 'Debía estar listo antes de las ' + e.horaLimite + ' · ' + pend + ' pendiente' + (pend === 1 ? '' : 's') + ' · ' + (e.asignados.join(', ') || 'sin asignar'), accion: 'Avisar a la persona', nivel: 'rojo' });
    });
    // 6) a la hora del aviso, quién va bajo el avance esperado
    const hAv = normHora(getConfig('Aviso_Avance_Hora')) || '12:00', pAv = cfgNum('Aviso_Avance_Pct', 50);
    if (ahora >= hAv) {
      const cumplH = cumplDe(hoy), T = readObjs(SH_TAREAS), fuera = {};
      ausHoy.forEach(a => { fuera[a.codigo] = 1; });
      Object.keys(pers).forEach(c => {
        const p = pers[c]; if (!p.nombre || !p.activo || p.perfil !== 'Limpieza' || fuera[c]) return;
        const pa = pautaDe(c, esp, cumplH, T); let tot = 0, ok = 0;
        pa.espacios.forEach(e => e.tareas.forEach(t => { tot++; if (t.hecho) ok++; }));
        if (tot < 4) return;
        const pct = Math.round(ok * 100 / tot); if (pct >= pAv) return;
        alertas.push({ tipo: 'avance', torre: '', piso: '', zona: '', espacio: '', codigo: c, n: 100 - pct,
          titulo: p.nombre + ' · ' + pct + '% de su pauta', detalle: 'A las ' + ahora + ' lleva ' + ok + ' de ' + tot + ' tareas (esperado: ' + pAv + '% a las ' + hAv + ')', accion: 'Llamar o apoyar', nivel: 'amarillo' });
      });
    }
    // 7) calidad baja en la última revisión (7 días)
    const corteC = fmt(new Date(Date.now() - 6 * 86400000), 'yyyy-MM-dd');
    out.forEach(e => {
      const q = e.calidad; if (!q || q.nota > 2 || q.fecha < corteC) return;
      alertas.push({ tipo: 'calidad', torre: e.torre, piso: e.piso, zona: e.zona, espacio: e.id, n: 6 - q.nota,
        titulo: lugar(e.torre, e.piso, e.zona), detalle: 'Calidad ' + q.nota + '/5 el ' + q.fecha.split('-').reverse().slice(0, 2).join('/') + (q.com ? ': ' + q.com : '') + ' · revisó ' + q.por, accion: 'Repasar y volver a revisar', nivel: 'rojo' });
    });
  }
  const orden = { rojo: 0, amarillo: 1, azul: 2, info: 3 };
  alertas.sort((a, b) => (orden[a.nivel] - orden[b.nivel]) || (b.n - a.n));
  const calR = calidadRows(), corte30 = fmt(new Date(Date.now() - 29 * 86400000), 'yyyy-MM-dd');
  const c30 = calR.filter(r => r.Fecha >= corte30), notas = c30.map(r => parseInt(r.Nota, 10) || 0).filter(Boolean);
  const calidadKpi = { hoy: calR.filter(r => r.Fecha === hoy).length, meta: cfgNum('Calidad_Meta_Dia', 8), prom: notas.length ? Math.round(notas.reduce((a, b) => a + b, 0) / notas.length * 10) / 10 : null, n30: notas.length };
  return { success: true, ahora: isoNow(), hoy: hoy, fechas: fechas.map(d => d.f), semaforo: SEMAFORO, espacios: out, alertas: alertas, calidad: calidadKpi,
    ausentes: ausHoy.map(a => ({ codigo: a.codigo, nombre: a.nombre })) };
}
