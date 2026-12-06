// Recupera las CONVOCATORIAS ANTIGUAS DEL CURSO ACTUAL (desde septiembre) para «Seguimiento → Convocatorias»,
// que antes solo tenía las leídas en directo desde el 19-11-2026 (petición de Nerea, 06-12-2026).
// Fuente oficial: /sipri/normativa/historico. De cada convocatoria lee:
//   · Anexo II de la convocatoria → plazas por especialidad y provincia (tipo y nº de plazas).
//   · Anexo I de la convocatoria  → SOLO cuántas personas convocadas hay por especialidad (el PDF no trae nº de orden).
//   · Adjudicados: ya están en historico/conv (los lee historico.mjs).
// NUNCA guarda nombres ni NIF. Poco a poco para no cargar SIPRI (3 lecturas por convocatoria, 5 s entre cada una).
// Uso: node robot/historico-convocatorias.mjs [--max 8]   (necesita pdfjs-dist, igual que historico.mjs)
// OCULTAS hasta que Antonio diga (06-12-2026): el robot guarda los ficheros pero NO las añade a indice.json.
// Para que aparezcan en la app: node robot/historico-convocatorias.mjs --publicar   (sin red, solo rehace el índice)
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  PROVINCIAS, contarConvocados, enlaceAnexoConvocatoria, esAnexoConvocados, esAnexoPlazas, filasPlazas, tituloConvocatoria,
} from './historico-procesar.mjs';
import { comprobarSinDatosPersonales } from './procesar.mjs';

const BASE = 'https://sipri.juntadeandalucia.es/sipri/normativa/';
const UA = 'Mozilla/5.0 (compatible; BolsaSur-robot/0.2; herramienta informativa gratuita y sin anuncios)';
const PAUSA_MS = 5000;
const args = process.argv.slice(2);
const MAX_CONV = Number(args.includes('--max') ? args[args.indexOf('--max') + 1] : 8);
const MAX_PETICIONES = MAX_CONV * 3 + 2;
const DATOS = join('public', 'datos', 'and');
const DIR_CONV = join(DATOS, 'convocatorias');
const DIR_HIST = join(DATOS, 'historico');

let peticiones = 0;
let cookie = '';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function pedir(url, opciones = {}) {
  if (++peticiones > MAX_PETICIONES) throw new Error(`Superado el máximo de ${MAX_PETICIONES} peticiones.`);
  if (peticiones > 1) await espera(PAUSA_MS);
  const r = await fetch(url, {
    ...opciones,
    headers: { 'User-Agent': UA, ...(cookie ? { Cookie: cookie } : {}), ...opciones.headers },
    signal: AbortSignal.timeout(60000),
  });
  const nuevas = r.headers.getSetCookie?.() ?? [];
  if (nuevas.length) cookie = nuevas.map((c) => c.split(';')[0]).join('; ');
  if (!r.ok) throw new Error(`${url} respondió ${r.status}`);
  return r;
}
const leerJSON = async (ruta, porDefecto) => JSON.parse(await readFile(ruta, 'utf8').catch(() => JSON.stringify(porDefecto)));

/** Texto del PDF en líneas (igual que historico.mjs). */
async function lineasPDF(datos) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await getDocument({ data: new Uint8Array(datos), verbosity: 0 }).promise;
  const lineas = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const items = (await (await doc.getPage(p)).getTextContent()).items
      .filter((i) => i.str?.trim())
      .map((i) => ({ y: i.transform[5], x: i.transform[4], s: i.str }))
      .sort((a, b) => b.y - a.y || a.x - b.x);
    const grupos = [];
    for (const it of items) {
      const g = grupos.at(-1);
      if (g && Math.abs(g.y - it.y) <= 3) g.items.push(it);
      else grupos.push({ y: it.y, items: [it] });
    }
    for (const g of grupos) lineas.push(g.items.sort((a, b) => a.x - b.x).map((i) => i.s).join(' ').replace(/\s+/g, ' ').trim());
  }
  return lineas;
}

/** Sección «adjudicados» a partir del fichero del histórico ({ puestos: { código: [[orden, iProv], …] } }). */
function adjudicadosDeHistorico(conv, leido) {
  const mapa = new Map();
  for (const [puesto, lista] of Object.entries(conv.puestos ?? {})) {
    for (const [, iProv] of lista) {
      const provincia = PROVINCIAS[iProv];
      if (!provincia) continue;
      const clave = `${puesto}|${provincia}`;
      const r = mapa.get(clave) ?? { puesto, provincia, plazas: 0, porTipo: {}, porParticipacion: {} };
      r.plazas++;
      mapa.set(clave, r);
    }
  }
  const filas = [...mapa.values()].sort((a, b) => a.puesto.localeCompare(b.puesto) || a.provincia.localeCompare(b.provincia));
  return { leido, total: filas.reduce((a, f) => a + f.plazas, 0), filas };
}

/** Añade al índice todas las convocatorias recuperadas del histórico (sin red). */
async function publicar() {
  const indice = await leerJSON(join(DATOS, 'indice.json'), null);
  if (!indice) throw new Error('No está indice.json');
  let n = 0;
  for (const f of (await readdir(DIR_CONV)).filter((x) => /^\d{4}-\d{2}-\d{2}\.json$/.test(x))) {
    const doc = await leerJSON(join(DIR_CONV, f), null);
    if (!doc?.desdeHistorico) continue;
    const s = doc.secciones;
    const entrada = {
      id: doc.id, fecha: doc.fecha,
      totales: {
        convocados: s.convocados?.total ?? null,
        plazas: s.plazas?.filas.reduce((a, x) => a + x.plazas, 0) ?? null,
        adjudicados: s.adjudicados?.total ?? null,
        noCubiertas: s.noCubiertas?.filas.reduce((a, x) => a + x.plazas, 0) ?? null,
      },
    };
    indice.convocatorias = [...indice.convocatorias.filter((x) => x.id !== doc.id), entrada].sort((a, b) => a.fecha.localeCompare(b.fecha));
    n++;
  }
  comprobarSinDatosPersonales(indice);
  await writeFile(join(DATOS, 'indice.json'), JSON.stringify(indice, null, 1) + '\n');
  console.log(`✔ ${n} convocatorias del histórico añadidas al índice.`);
}

async function main() {
  if (args.includes('--publicar')) return publicar();
  const estado = await leerJSON(join(DIR_HIST, 'estado.json'), { convocatorias: [] });
  const rutaEstado = join(DIR_HIST, 'convocatorias-estado.json');
  const propio = await leerJSON(rutaEstado, { hechas: [], sinDatos: [], fallos: {} });
  const hoy = new Date();
  const cursoActual = hoy.getUTCMonth() + 1 >= 9 ? hoy.getUTCFullYear() : hoy.getUTCFullYear() - 1;
  const ficherosHist = await readdir(join(DIR_HIST, 'conv')).catch(() => []);

  // Convocatorias del curso a las que les falta «plazas» o «convocados» (las de antes del robot en directo).
  const pendientes = [];
  for (const c of estado.convocatorias.filter((x) => x.cursoSipri === cursoActual).sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    if (propio.hechas.includes(c.n) || propio.sinDatos.includes(c.n)) continue;
    const doc = await leerJSON(join(DIR_CONV, `${c.fecha}.json`), null);
    if (doc?.secciones?.plazas && doc?.secciones?.convocados) continue;
    if (Date.now() - Date.parse(c.fecha) < 3 * 86400000) continue; // las recientes las lee el robot en directo
    pendientes.push(c);
  }
  console.log(`Convocatorias del curso ${cursoActual}/${cursoActual + 1} por recuperar: ${pendientes.length}`);
  if (!pendientes.length) return;

  await pedir(BASE + 'historico'); // cookie de sesión
  let cambios = 0;

  for (const c of pendientes.slice(0, MAX_CONV)) {
    try {
      const html = await (await pedir(`${BASE}historicobuscar?curso=${c.cursoSipri}&convocatoria=${c.n}`, { headers: { Referer: BASE + 'historico' } })).text();
      const enlaces = { convocados: enlaceAnexoConvocatoria(html, c.n, 1), plazas: enlaceAnexoConvocatoria(html, c.n, 2) };
      if (!enlaces.plazas || !enlaces.convocados) {
        propio.sinDatos.push(c.n);
        console.log(`· ${c.n} (${c.fecha}): sin anexos de la convocatoria`);
        continue;
      }
      const leido = new Date().toISOString();
      const ruta = join(DIR_CONV, `${c.fecha}.json`);
      const doc = await leerJSON(ruta, {
        id: c.fecha, comunidad: 'AND', fecha: c.fecha, titulo: tituloConvocatoria(c.fecha), fuente: BASE + 'historico', esEjemplo: false, secciones: {},
      });
      doc.desdeHistorico = true; // reconstruida con los PDF del histórico (convocados sin nº de orden)

      if (!doc.secciones.plazas) {
        const lineas = await lineasPDF(await (await pedir(BASE + enlaces.plazas, { headers: { Referer: BASE + 'historicobuscar' } })).arrayBuffer());
        if (!esAnexoPlazas(lineas)) throw new Error('el Anexo II no es el de plazas');
        const { filas, leidas } = filasPlazas(lineas);
        const candidatas = lineas.filter((l) => /^\d{8}\s*-\s/.test(l)).length;
        if (!filas.length || leidas < candidatas * 0.95) throw new Error(`plazas: leídas ${leidas} de ${candidatas} filas`);
        doc.secciones.plazas = { leido, total: filas.length, filas };
      }
      if (!doc.secciones.convocados) {
        const lineas = await lineasPDF(await (await pedir(BASE + enlaces.convocados, { headers: { Referer: BASE + 'historicobuscar' } })).arrayBuffer());
        if (!esAnexoConvocados(lineas)) throw new Error('el Anexo I no es el de personal convocado');
        const cuenta = contarConvocados(lineas);
        const total = Object.values(cuenta).reduce((a, b) => a + b, 0);
        if (!total) throw new Error('no se ha contado ningún convocado');
        const porPuesto = Object.fromEntries(Object.entries(cuenta).sort(([a], [b]) => a.localeCompare(b)).map(([p, n]) => [p, { convocados: n, ordenMin: null, ordenMax: null }]));
        doc.secciones.convocados = { leido, total, porPuesto };
      }
      if (!doc.secciones.adjudicados) {
        const f = ficherosHist.find((x) => x.endsWith(`-${c.n}.json`));
        if (f) doc.secciones.adjudicados = adjudicadosDeHistorico(await leerJSON(join(DIR_HIST, 'conv', f), {}), leido);
      }

      comprobarSinDatosPersonales(doc);
      await writeFile(ruta, JSON.stringify(doc, null, 1) + '\n');
      propio.hechas.push(c.n);
      cambios++;
      const s = doc.secciones;
      console.log(`✔ ${c.n} (${c.fecha}): ${s.plazas.filas.reduce((a, x) => a + x.plazas, 0)} plazas · ${s.convocados.total} convocados · ${s.adjudicados?.total ?? '—'} adjudicados (oculta hasta --publicar)`);
    } catch (e) {
      if (/máximo/.test(e.message)) break;
      propio.fallos[c.n] = (propio.fallos[c.n] ?? 0) + 1;
      if (propio.fallos[c.n] >= 3) propio.sinDatos.push(c.n);
      console.warn(`⚠️ ${c.n} (${c.fecha}): ${e.message}`);
    }
  }

  propio.actualizado = new Date().toISOString();
  await writeFile(rutaEstado, JSON.stringify(propio) + '\n');
  console.log(`Peticiones a SIPRI: ${peticiones}. Convocatorias recuperadas: ${cambios}.`);
}

main().catch((e) => {
  console.error('❌ Convocatorias antiguas detenidas:', e.message);
  if (process.env.GITHUB_ACTIONS) console.log(`::error title=Convocatorias antiguas SIPRI::${String(e.message).replace(/\r?\n/g, ' ')}`);
  process.exit(1);
});
