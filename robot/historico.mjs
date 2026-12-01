// Robot del HISTÓRICO de SIPRI (convocatorias desde 2018). Fuente oficial: /sipri/normativa/historico.
// De cada convocatoria descarga SOLO el PDF «Adjudicados por orden de puntuación» y guarda, por
// especialidad, los números de orden adjudicados y la provincia. NUNCA nombres ni NIF.
// Va poco a poco para no cargar SIPRI: pocas convocatorias por ejecución, pausa larga, de madrugada.
// Uso: node robot/historico.mjs [--max 20]   (necesita pdfjs-dist: npm install --no-save pdfjs-dist@4.10.38)
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { agruparPorPuesto, cursoDe, nombresPuestos, enlacePuntuacion, esAnexoPuntuacion, fechaISO, filasAdjudicados } from './historico-procesar.mjs';

const BASE = 'https://sipri.juntadeandalucia.es/sipri/normativa/';
const UA = 'Mozilla/5.0 (compatible; BolsaSur-robot/0.2; herramienta informativa gratuita y sin anuncios)';
const PAUSA_MS = 5000;
const args = process.argv.slice(2);
const MAX_CONV = Number(args.includes('--max') ? args[args.indexOf('--max') + 1] : 20);
const MAX_PETICIONES = MAX_CONV * 2 + 12; // 2 por convocatoria + listas de cursos
const DIR = join('public', 'datos', 'and', 'historico');
const PRIMER_CURSO = 2018;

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
const guardarJSON = (ruta, datos) => writeFile(ruta, JSON.stringify(datos) + '\n');

/** Texto del PDF en líneas: agrupa los trozos por altura (±3) y los ordena de izquierda a derecha. */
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

/** Lista de convocatorias de un curso: [{ n, fecha }]. */
async function convocatoriasDelCurso(curso) {
  const r = await pedir(BASE + 'buscadornormativas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest', Referer: BASE + 'historico' },
    body: `ncurso=${curso}`,
  });
  const lista = await r.json();
  return lista.map((o) => ({ n: Number(o.xConAdj), fecha: fechaISO(o.fechaResolucion), cursoSipri: curso })).filter((c) => c.n && c.fecha);
}

/** Puestos Z.T.S. (ZT590018…) no tienen bolsa propia: se cubren con la bolsa de la especialidad (00590018…). */
// Variantes sin bolsa propia (todo lo que no es 00… ni bilingüe 1x…): se suman a su especialidad.
// Puestos con código «00…» que tampoco tienen bolsa propia: tiran de otra (Nerea, 01-12-2026). Igual en src/utilidades.ts.
const MISMA_BOLSA = { '00597060': '00597036', '00597061': '00597037', '00597027': '00597034' };
const baseDeZTS = (p) => {
  const b = /^[0-9A-Z]{2}59/.test(p) && !p.startsWith('00') && !/^1\d/.test(p) ? '00' + p.slice(2) : p;
  return MISMA_BOLSA[b] ?? (b === p ? null : b);
};

/** Reescribe los ficheros por especialidad { puesto, fechas: [...], filas: [[iFecha, orden, iProv], …] }.
 *  El de cada especialidad incluye también sus plazas Z.T.S. (misma bolsa). */
async function reconstruir(tocados) {
  const { readdir } = await import('node:fs/promises');
  const convs = [];
  for (const f of (await readdir(join(DIR, 'conv'))).filter((f) => f.endsWith('.json'))) convs.push(await leerJSON(join(DIR, 'conv', f), null));
  convs.sort((a, b) => a.fecha.localeCompare(b.fecha));
  const todos = new Set(tocados ?? convs.flatMap((c) => Object.keys(c.puestos)));
  for (const p of [...todos]) if (baseDeZTS(p)) todos.add(baseDeZTS(p));
  for (const puesto of todos) {
    const variantes = puesto.startsWith('00') ? [...new Set(convs.flatMap((c) => Object.keys(c.puestos)))].filter((p) => baseDeZTS(p) === puesto) : [];
    const fechas = [];
    const filas = [];
    for (const cv of convs) {
      const lista = [...(cv.puestos[puesto] ?? []), ...variantes.flatMap((v) => cv.puestos[v] ?? [])];
      if (!lista.length) continue;
      fechas.push(cv.fecha);
      for (const [orden, prov] of lista.sort((x, y) => x[0] - y[0])) filas.push([fechas.length - 1, orden, prov]);
    }
    await guardarJSON(join(DIR, 'puestos', `${puesto}.json`), { puesto, fechas, filas });
  }
  // Catálogo de especialidades vistas en los PDF (código → nombre oficial más completo): la app lo usa para
  // ofrecer también las especialidades que no han salido en las convocatorias recientes.
  const nombres = {};
  for (const cv of convs) for (const [k, v] of Object.entries(cv.nombres ?? {})) if (v.length > (nombres[k]?.length ?? 0)) nombres[k] = v;
  await guardarJSON(join(DIR, 'puestos.json'), nombres);
  console.log(`✔ ${todos.size} ficheros de especialidad actualizados · ${Object.keys(nombres).length} nombres de especialidades`);
}

async function main() {
  if (args.includes('--reconstruir')) return reconstruir(null); // sin red: solo rehace los ficheros por especialidad
  await mkdir(join(DIR, 'conv'), { recursive: true });
  await mkdir(join(DIR, 'puestos'), { recursive: true });
  const rutaEstado = join(DIR, 'estado.json');
  const estado = await leerJSON(rutaEstado, { fuente: BASE + 'historico', convocatorias: [], hechas: [], sinDatos: [] });

  // 1) Lista de convocatorias: todos los cursos la primera vez; luego solo el curso actual.
  await pedir(BASE + 'historico'); // cookie de sesión
  const hoy = new Date();
  const cursoActual = hoy.getUTCMonth() + 1 >= 9 ? hoy.getUTCFullYear() : hoy.getUTCFullYear() - 1;
  const cursos = estado.convocatorias.length ? [cursoActual, cursoActual + 1] : Array.from({ length: cursoActual + 2 - PRIMER_CURSO }, (_, i) => PRIMER_CURSO + i);
  const porN = new Map(estado.convocatorias.map((c) => [c.n, c]));
  for (const curso of cursos) {
    try {
      for (const c of await convocatoriasDelCurso(curso)) porN.set(c.n, c);
    } catch (e) {
      console.warn(`⚠️ Curso ${curso}: ${e.message}`);
    }
  }
  estado.convocatorias = [...porN.values()].sort((a, b) => b.n - a.n);
  console.log(`Convocatorias en el histórico: ${estado.convocatorias.length}`);

  // 2) Las pendientes, de la más reciente a la más antigua.
  const hechas = new Set([...estado.hechas, ...estado.sinDatos]);
  const pendientes = estado.convocatorias.filter((c) => !hechas.has(c.n)).slice(0, MAX_CONV);
  const tocados = new Set();
  for (const c of pendientes) {
    try {
      const html = await (await pedir(`${BASE}historicobuscar?curso=${c.cursoSipri}&convocatoria=${c.n}`, { headers: { Referer: BASE + 'historico' } })).text();
      const enlace = enlacePuntuacion(html, c.n);
      if (!enlace) {
        // Reciente: la adjudicación aún no está publicada → se vuelve a mirar otro día.
        const reciente = Date.now() - Date.parse(c.fecha) < 21 * 86400000;
        console.log(`· ${c.n} (${c.fecha}): sin anexo de adjudicados por puntuación${reciente ? ' (todavía)' : ''}`);
        if (!reciente) estado.sinDatos.push(c.n);
        continue;
      }
      const pdf = await pedir(BASE + enlace, { headers: { Referer: BASE + 'historicobuscar' } });
      if (!/pdf/i.test(pdf.headers.get('content-type') ?? '')) throw new Error('no es un PDF');
      const lineas = await lineasPDF(await pdf.arrayBuffer());
      if (!esAnexoPuntuacion(lineas)) throw new Error('el PDF no es el de adjudicados por puntuación');
      const filas = filasAdjudicados(lineas);
      const puestos = agruparPorPuesto(filas);
      await guardarJSON(join(DIR, 'conv', `${c.fecha}-${c.n}.json`), { n: c.n, fecha: c.fecha, curso: cursoDe(c.fecha), adjudicados: filas.length, puestos, nombres: nombresPuestos(lineas) });
      Object.keys(puestos).forEach((p) => tocados.add(p));
      estado.hechas.push(c.n);
      console.log(`✔ ${c.n} (${c.fecha}): ${filas.length} adjudicados en ${Object.keys(puestos).length} especialidades`);
    } catch (e) {
      if (/máximo/.test(e.message)) break;
      // Tras 3 fallos se aparta (sin datos) para no gastar lecturas a SIPRI cada noche.
      estado.fallos = estado.fallos ?? {};
      estado.fallos[c.n] = (estado.fallos[c.n] ?? 0) + 1;
      const apartar = estado.fallos[c.n] >= 3;
      if (apartar) estado.sinDatos.push(c.n);
      console.warn(`⚠️ ${c.n} (${c.fecha}): ${e.message}. ${apartar ? 'Apartada tras 3 intentos.' : 'Se reintentará en otra ejecución.'}`);
    }
  }

  // 3) Ficheros por especialidad (lo que lee la app)
  // Se rehacen todos (rápido, sin red): así cada especialidad incluye siempre sus plazas Z.T.S.
  if (tocados.size || !estado.reconstruidoVariantes) {
    await reconstruir(null);
    estado.reconstruidoVariantes = true;
  }
  estado.actualizado = new Date().toISOString();
  estado.pendientes = estado.convocatorias.length - estado.hechas.length - estado.sinDatos.length;
  await guardarJSON(rutaEstado, estado);
  console.log(`Peticiones a SIPRI: ${peticiones}. Pendientes: ${estado.pendientes}.`);
}

main().catch((e) => {
  console.error('❌ Histórico detenido:', e.message);
  if (process.env.GITHUB_ACTIONS) console.log(`::error title=Histórico SIPRI::${String(e.message).replace(/\r?\n/g, ' ')}`);
  process.exit(1);
});
