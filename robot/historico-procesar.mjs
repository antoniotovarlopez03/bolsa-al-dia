// Histórico de SIPRI: funciones PURAS (sin red) para leer el PDF «Adjudicados por orden de puntuación»
// de cada convocatoria antigua. LISTA BLANCA: de cada fila solo se queda el número de orden, la
// especialidad (código de puesto) y la provincia (de los 2 primeros dígitos del código de centro).
// Los nombres y los NIF NUNCA se guardan: la expresión regular empieza en el número de orden.

export const PROVINCIA_POR_CODIGO = {
  '04': 'Almería', '11': 'Cádiz', '14': 'Córdoba', '18': 'Granada',
  '21': 'Huelva', '23': 'Jaén', '29': 'Málaga', '41': 'Sevilla',
};
// Orden fijo (las claves '11', '14'… se reordenarían en Object.values). El índice se guarda en los JSON.
export const PROVINCIAS = ['Almería', 'Cádiz', 'Córdoba', 'Granada', 'Huelva', 'Jaén', 'Málaga', 'Sevilla'];

// En cada línea (ya agrupada por altura y ordenada de izquierda a derecha) se buscan dos cosas,
// en cualquier orden: «1123 41700828 - » (número de orden + código de centro de 8 cifras) y
// «CL590PCT - » (código de puesto: 8 caracteres con «59» en las posiciones 3-4). Lo demás se ignora.
const ORDEN_CENTRO = /(?:^|\s)(\d{1,5})\s+(\d{8})\s*-\s/;
const PUESTO = /(?:^|\s)([0-9A-Z]{2}59[0-9A-Z]{4})\s*-/g;

/** Nombres oficiales de las especialidades que aparecen en el PDF: { "SM590018": "ORIENT. EDUCATIVA PES (SALUD MENTAL)" }.
 *  En cada línea el puesto va como «CÓDIGO - NOMBRE» justo antes del número de orden y el centro. No son datos de personas. */
export function nombresPuestos(lineas) {
  const res = {};
  const RE = /(?:^|\s)([0-9A-Z]{2}59[0-9A-Z]{4})\s*-\s*([^\d].*?)\s+\d{1,5}\s+\d{8}\s*-\s/;
  for (const l of lineas) {
    const m = RE.exec(l);
    if (!m) continue;
    const nombre = m[2].replace(/\s+/g, ' ').replace(/\s*-\s*$/, '').trim();
    if (nombre.length >= 3 && nombre.length > (res[m[1]]?.length ?? 0)) res[m[1]] = nombre;
  }
  return res;
}

/** Convierte las líneas de texto del PDF en filas {orden, puesto, provincia}. */
export function filasAdjudicados(lineas) {
  const filas = [];
  for (const l of lineas) {
    const m = ORDEN_CENTRO.exec(l);
    if (!m) continue;
    const puesto = [...l.matchAll(PUESTO)].map((x) => x[1]).find((c) => c !== m[2]);
    const provincia = PROVINCIA_POR_CODIGO[m[2].slice(0, 2)];
    if (!puesto || !provincia) continue;
    filas.push({ orden: Number(m[1]), puesto, provincia });
  }
  return filas;
}

/** ¿Es el PDF de adjudicados por orden de puntuación? (comprobación de seguridad) */
// Unos PDF traen el subtítulo «Personal adjudicatario por orden de puntuación» y otros solo «ANEXO II»
// con la columna «Orden» (el enlace ya se elige por su texto «Adjudicados Orden Puntuación»).
export const esAnexoPuntuacion = (lineas) => {
  const cab = lineas.slice(0, 25);
  if (cab.some((l) => /orden de puntuaci[oó]n/i.test(l))) return true;
  return cab.some((l) => /\bANEXO II\b/i.test(l)) && cab.some((l) => /Apellidos,? nombre/i.test(l)) && cab.some((l) => /\bOrden\b/.test(l));
};

/** Agrupa las filas por puesto: { puesto: [[orden, índiceProvincia], …] } ordenado por orden. */
export function agruparPorPuesto(filas) {
  const res = {};
  for (const f of filas) (res[f.puesto] ??= []).push([f.orden, PROVINCIAS.indexOf(f.provincia)]);
  for (const k of Object.keys(res)) res[k].sort((a, b) => a[0] - b[0]);
  return res;
}

/** "26/11/2026" → "2026-11-26" */
export function fechaISO(texto) {
  const t = String(texto ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10); // la API ya la da como 2020-06-03
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

/** Curso escolar de una fecha ISO: septiembre–agosto. "2026-11-24" → "2026/27" */
export function cursoDe(iso) {
  const [a, m] = iso.split('-').map(Number);
  const ini = m >= 9 ? a : a - 1;
  return `${ini}/${String((ini + 1) % 100).padStart(2, '0')}`;
}

/** Enlace del anexo de adjudicados por puntuación en la página de resultados del histórico. */
export function enlacePuntuacion(html, id) {
  const re = new RegExp(`href=['"]\\.?/?(descarga/${id}/A/\\d+)['"][^>]*>([\\s\\S]*?)</a>`, 'gi');
  for (const m of html.matchAll(re)) if (/puntuaci/i.test(m[2])) return m[1];
  return null;
}

// ── Convocatorias antiguas del curso (Anexo I y II de la convocatoria) ──
// Anexo II «Centro · Localidad · Provincia · Puesto · Tipo · Nº Plazas · Voluntaria»: SOLO se guardan
// puesto, provincia (de los 2 primeros dígitos del centro), tipo y número de plazas.
// Anexo I «Personal convocado»: trae nombres y NIF enmascarado, SIN número de orden. Solo se CUENTA
// cuántas personas hay por puesto (la expresión empieza en el NIF enmascarado, nunca lee el nombre).

/** Enlace a un anexo de la convocatoria: «Anexo I Convocatoria» (k=1) o «Anexo II Convocatoria» (k=2). */
export function enlaceAnexoConvocatoria(html, id, k) {
  const re = new RegExp(`href=['"]\\.?/?(descarga/${id}/C/\\d+)['"][^>]*>([\\s\\S]*?)</a>`, 'gi');
  const romano = k === 1 ? 'I' : 'II';
  const texto = new RegExp(`anexo\\s+${romano}\\s+convocatoria`, 'i');
  for (const m of html.matchAll(re)) if (texto.test(m[2].replace(/<[^>]+>/g, ' '))) return m[1];
  return null;
}

export const esAnexoPlazas = (lineas) => lineas.some((l) => /centro.*provincia.*puesto.*tipo/i.test(l) && /plazas/i.test(l));
export const esAnexoConvocados = (lineas) => lineas.some((l) => /personal convocado/i.test(l));

const FILA_PLAZA = /^(\d{8})\s*-\s.*?\s([0-9A-Z]{2}59[0-9A-Z]{4})\s*-\s.*?\s(\S+)\s+(\d{1,3})\s+(S\/N|S|N)(?:\s+\d{2}\/\d{2}\/\d{2,4})?$/;

/** Filas resumidas como las del robot normal: [{ puesto, provincia, plazas, porTipo, porParticipacion }]. */
export function filasPlazas(lineas) {
  const mapa = new Map();
  let leidas = 0;
  for (const l of lineas) {
    const m = FILA_PLAZA.exec(l.trim());
    if (!m) continue;
    const provincia = PROVINCIA_POR_CODIGO[m[1].slice(0, 2)];
    if (!provincia) continue;
    leidas++;
    const [, , puesto, tipo, n, vol] = m;
    const num = Number(n);
    const clave = `${puesto}|${provincia}`;
    const r = mapa.get(clave) ?? { puesto, provincia, plazas: 0, porTipo: {}, porParticipacion: {} };
    r.plazas += num;
    r.porTipo[tipo] = (r.porTipo[tipo] ?? 0) + num;
    const part = vol === 'N' ? 'O' : 'V'; // N = no voluntaria (obligatoria) · S o S/N = voluntaria
    r.porParticipacion[part] = (r.porParticipacion[part] ?? 0) + num;
    mapa.set(clave, r);
  }
  const filas = [...mapa.values()].sort((a, b) => a.puesto.localeCompare(b.puesto) || a.provincia.localeCompare(b.provincia));
  return { filas, leidas };
}

/** Cuántas personas convocadas hay por puesto: { "00590011": 12, … }. Nunca guarda nombres. */
export function contarConvocados(lineas) {
  const res = {};
  // Cada persona es una línea «… N 00590011 - PUESTO». Si el nombre es largo, el NIF enmascarado
  // queda solo en la línea siguiente: por eso se cuenta por «S|N|S/N + código de puesto», no por el NIF.
  const RE = /(?:^|\s)(?:S\/N|S|N)\s+([0-9A-Z]{2}59[0-9A-Z]{4})\s*-/g;
  for (const l of lineas) for (const m of l.matchAll(RE)) res[m[1]] = (res[m[1]] ?? 0) + 1;
  return res;
}

const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
/** «CONVOCATORIA DE PROVISIÓN DE VACANTES Y SUSTITUCIONES DE 29 DE OCTUBRE DE 2026» a partir de la fecha ISO. */
export const tituloConvocatoria = (iso) => {
  const [a, m, d] = iso.split('-');
  return `CONVOCATORIA DE PROVISIÓN DE VACANTES Y SUSTITUCIONES DE ${d} DE ${MESES[Number(m) - 1]} DE ${a}`;
};
