// Resumen diario por correo: descargas y reseñas de Bolsa Sur en App Store y Google Play (petición de Antonio, 02-12-2026).
// Lo lanza .github/workflows/resumen-tiendas.yml. Coste: 0 €. Sin dependencias (solo Node).
// Cada parte es opcional: si faltan sus secretos, el correo dice «sin configurar» y sigue con lo demás.
//
// Secretos de GitHub (los pega Antonio; nunca en el código, el repositorio es público):
//   RESUMEN_PARA        correos destino separados por comas
//   SMTP_USUARIO        hola@bolsasur.es
//   SMTP_CLAVE          contraseña de hola@bolsasur.es
//   ASC_ISSUER_ID, ASC_KEY_ID, ASC_KEY_P8, ASC_VENDOR   clave de App Store Connect con acceso a «Ventas» o «Acceso a informes»
//   GOOGLE_SA_JSON      cuenta de servicio con acceso a Play Console (ver estadísticas y reseñas)
//   PLAY_BUCKET         nombre del bucket de informes de Play (pubsite_prod_…)
import crypto from 'node:crypto';
import tls from 'node:tls';
import zlib from 'node:zlib';

const APP_APPLE = '6840082105';
const PAQUETE = 'es.bolsasur.app';
const LANZAMIENTO_APPLE = '2026-11-29';
const env = process.env;

const b64url = (b) => Buffer.from(b).toString('base64url');
const fechaISO = (d) => d.toISOString().slice(0, 10);
const ayer = new Date(Date.now() - 864e5);
const hace = (dias) => new Date(Date.now() - dias * 864e5);
const estrellas = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

// ───────── Apple ─────────
function tokenApple() {
  const cab = b64url(JSON.stringify({ alg: 'ES256', kid: env.ASC_KEY_ID, typ: 'JWT' }));
  const ahora = Math.floor(Date.now() / 1000);
  const cuerpo = b64url(JSON.stringify({ iss: env.ASC_ISSUER_ID, iat: ahora, exp: ahora + 900, aud: 'appstoreconnect-v1' }));
  const clave = env.ASC_KEY_P8.replace(/\\n/g, '\n');
  const firma = crypto.sign('sha256', Buffer.from(`${cab}.${cuerpo}`), { key: clave, dsaEncoding: 'ieee-p1363' });
  return `${cab}.${cuerpo}.${b64url(firma)}`;
}

// Analítica de la App Store: impresiones (veces que se ve la app en la tienda) y visitas a la ficha.
// La primera vez se pide a Apple un informe continuo; Apple tarda 1-2 días en dar los primeros datos.
async function analiticaApple(cab) {
  const API = 'https://api.appstoreconnect.apple.com/v1';
  const get = async (ruta) => {
    const res = await fetch(API + ruta, { headers: cab });
    if (!res.ok) throw new Error(`error ${res.status}`);
    return res.json();
  };
  const peticiones = (await get(`/apps/${APP_APPLE}/analyticsReportRequests?filter[accessType]=ONGOING`)).data;
  if (!peticiones.length) {
    const res = await fetch(`${API}/analyticsReportRequests`, {
      method: 'POST',
      headers: { ...cab, 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: { type: 'analyticsReportRequests', attributes: { accessType: 'ONGOING' }, relationships: { app: { data: { type: 'apps', id: APP_APPLE } } } } }),
    });
    if (!res.ok) throw new Error(`no se pudo pedir el informe a Apple (error ${res.status})`);
    return { nota: 'Pedidas hoy a Apple: empezarán a salir en 1-2 días.' };
  }
  const informes = (await get(`/analyticsReportRequests/${peticiones[0].id}/reports?filter[category]=APP_STORE_ENGAGEMENT&limit=50`)).data;
  const inf = informes.find((x) => /discovery and engagement/i.test(x.attributes.name) && /standard/i.test(x.attributes.name));
  if (!inf) return { nota: 'Apple aún está preparando el informe (1-2 días).' };
  const instancias = (await get(`/analyticsReports/${inf.id}/instances?filter[granularity]=DAILY&limit=200`)).data
    .sort((x, y) => y.attributes.processingDate.localeCompare(x.attributes.processingDate))
    .slice(0, 7);
  if (!instancias.length) return { nota: 'Apple aún no ha generado datos (1-2 días).' };
  const porDia = {}; // fecha → { impresiones, visitas }
  const limpio = (x) => String(x ?? '').replace(/^"|"$/g, '').trim();
  for (const ins of instancias) {
    for (const seg of (await get(`/analyticsReportInstances/${ins.id}/segments`)).data) {
      const buf = Buffer.from(await (await fetch(seg.attributes.url)).arrayBuffer());
      let txt;
      try { txt = zlib.gunzipSync(buf).toString('utf8'); } catch { txt = buf.toString('utf8'); }
      const filas = txt.trim().split('\n').map((l) => l.split('\t').map(limpio));
      const cols = filas[0];
      const iF = cols.indexOf('Date'), iE = cols.indexOf('Event'), iC = cols.indexOf('Counts'), iA = cols.indexOf('App Apple Identifier');
      for (const f of filas.slice(1)) {
        if (iA >= 0 && f[iA] !== APP_APPLE) continue;
        const dia = (porDia[f[iF]] ??= { impresiones: 0, visitas: 0 });
        const n = Number(f[iC]) || 0;
        if (/impression/i.test(f[iE])) dia.impresiones += n;
        else if (/page view/i.test(f[iE])) dia.visitas += n;
      }
    }
  }
  const fechas = Object.keys(porDia).sort();
  if (!fechas.length) return { nota: 'Apple aún no ha generado datos (1-2 días).' };
  const ult = fechas.at(-1), ant = fechas.at(-2);
  return {
    fecha: ult,
    impresionesAnt: ant ? porDia[ant].impresiones : null,
    visitasAnt: ant ? porDia[ant].visitas : null,
    impresiones: porDia[ult].impresiones,
    visitas: porDia[ult].visitas,
    impresiones7: fechas.reduce((a, f) => a + porDia[f].impresiones, 0),
    visitas7: fechas.reduce((a, f) => a + porDia[f].visitas, 0),
    dias: fechas.length,
  };
}

/** Uso de la app de iPhone (petición de Nerea, 08-12-2026): sesiones, dispositivos activos, instalaciones y
 *  ELIMINACIONES por día, de los informes de analítica de Apple (solo quien comparte datos con los desarrolladores). */
async function usoApple(cab) {
  const API = 'https://api.appstoreconnect.apple.com/v1';
  const get = async (ruta) => {
    const res = await fetch(API + ruta, { headers: cab });
    if (!res.ok) throw new Error(`error ${res.status}`);
    return res.json();
  };
  const peticiones = (await get(`/apps/${APP_APPLE}/analyticsReportRequests?filter[accessType]=ONGOING`)).data;
  if (!peticiones.length) return { nota: 'Apple aún está preparando los informes (1-2 días).' };
  const informes = (await get(`/analyticsReportRequests/${peticiones[0].id}/reports?filter[category]=APP_USAGE&limit=50`)).data;
  const limpio = (x) => String(x ?? '').replace(/^"|"$/g, '').trim();
  /** Filas de los últimos días del informe cuyo nombre encaja: [{ Date, Event, Counts, … }]. */
  const filasDe = async (re) => {
    const inf = informes.find((x) => re.test(x.attributes.name) && /standard/i.test(x.attributes.name));
    if (!inf) return null;
    const instancias = (await get(`/analyticsReports/${inf.id}/instances?filter[granularity]=DAILY&limit=200`)).data
      .sort((x, y) => y.attributes.processingDate.localeCompare(x.attributes.processingDate))
      .slice(0, 8);
    const filas = [];
    for (const ins of instancias)
      for (const seg of (await get(`/analyticsReportInstances/${ins.id}/segments`)).data) {
        const buf = Buffer.from(await (await fetch(seg.attributes.url)).arrayBuffer());
        let txt;
        try { txt = zlib.gunzipSync(buf).toString('utf8'); } catch { txt = buf.toString('utf8'); }
        const lineas = txt.trim().split('\n').map((l) => l.split('\t').map(limpio));
        const cols = lineas[0];
        for (const l of lineas.slice(1)) {
          const o = Object.fromEntries(cols.map((c, i) => [c, l[i]]));
          if (o['App Apple Identifier'] && o['App Apple Identifier'] !== APP_APPLE) continue;
          filas.push(o);
        }
      }
    return filas;
  };
  const porDia = {}; // fecha → { sesiones, dispositivos, instalaciones, eliminaciones }
  const dia = (d) => (porDia[d] ??= { sesiones: 0, dispositivos: 0, instalaciones: 0, eliminaciones: 0 });
  const sesiones = await filasDe(/sessions/i);
  for (const o of sesiones ?? []) {
    const d = dia(o.Date);
    d.sesiones += Number(o.Sessions) || 0;
    d.dispositivos += Number(o['Unique Devices']) || 0; // aproximado: suma de los grupos del informe
  }
  const altasBajas = await filasDe(/installation and deletion/i);
  for (const o of altasBajas ?? []) {
    const d = dia(o.Date);
    const n = Number(o.Counts) || 0;
    if (/delet/i.test(o.Event)) d.eliminaciones += n;
    else if (/install/i.test(o.Event)) d.instalaciones += n;
  }
  const fechas = Object.keys(porDia).filter(Boolean).sort();
  if (!fechas.length) return { nota: sesiones || altasBajas ? 'Apple aún no ha generado datos (1-2 días).' : 'Apple aún está preparando los informes (1-2 días).' };
  const ult = fechas.at(-1), ant = fechas.at(-2), ult7 = fechas.slice(-7);
  const suma = (k) => ult7.reduce((a, f) => a + porDia[f][k], 0);
  return {
    fecha: ult,
    ...porDia[ult],
    sesionesAnt: ant ? porDia[ant].sesiones : null,
    eliminacionesAnt: ant ? porDia[ant].eliminaciones : null,
    dispositivosAnt: ant ? porDia[ant].dispositivos : null,
    sesiones7: suma('sesiones'),
    eliminaciones7: suma('eliminaciones'),
    instalaciones7: suma('instalaciones'),
  };
}

async function apple() {
  if (!env.ASC_ISSUER_ID || !env.ASC_KEY_ID || !env.ASC_KEY_P8) return { nota: 'sin configurar (faltan las claves de App Store Connect)' };
  const cab = { Authorization: `Bearer ${tokenApple()}` };
  const r = { descargas: null, actualizaciones: null, resenas: [] };

  // Informe de ventas diario de un día (Apple lo publica al día siguiente por la tarde, hora de España).
  // Devuelve null si ese día aún no está publicado.
  const delDia = async (fecha) => {
    const url = `https://api.appstoreconnect.apple.com/v1/salesReports?filter[frequency]=DAILY&filter[reportType]=SALES&filter[reportSubType]=SUMMARY&filter[vendorNumber]=${env.ASC_VENDOR}&filter[reportDate]=${fechaISO(fecha)}`;
    const res = await fetch(url, { headers: { ...cab, Accept: 'application/a-gzip' } });
    const d = { descargas: 0, redescargas: 0, actualizaciones: 0, paises: {}, dispositivos: {} };
    if (res.status === 404) {
      // 404 = sin ventas ese día… o aún no publicado. Si es el último día, se trata como «aún no publicado».
      const txt = await res.text();
      return /not available|no está disponible|isn't available|not yet/i.test(txt) ? null : d;
    }
    if (!res.ok) return null;
    const tsv = zlib.gunzipSync(Buffer.from(await res.arrayBuffer())).toString('utf8').trim().split('\n');
    const cols = tsv[0].split('\t');
    const i = (n) => cols.indexOf(n);
    const iId = i('Apple Identifier'), iTipo = i('Product Type Identifier'), iUds = i('Units'), iPais = i('Country Code'), iDisp = i('Device');
    for (const fila of tsv.slice(1).map((l) => l.split('\t'))) {
      if (fila[iId] !== APP_APPLE) continue;
      const uds = Number(fila[iUds]) || 0;
      if (/^7/.test(fila[iTipo])) { d.actualizaciones += uds; continue; } // 7, 7F, 7T = actualizaciones
      if (/^3/.test(fila[iTipo])) d.redescargas += uds; // 3, 3F, 3T = vuelve a descargarla
      else d.descargas += uds; // 1, 1F, 1T… = descargas nuevas
      if (iPais >= 0) d.paises[fila[iPais]] = (d.paises[fila[iPais]] ?? 0) + uds;
      if (iDisp >= 0) d.dispositivos[fila[iDisp]] = (d.dispositivos[fila[iDisp]] ?? 0) + uds;
    }
    return d;
  };
  if (env.ASC_VENDOR) {
    try {
      // Todos los días desde el lanzamiento (29-11-2026) hasta ayer.
      const dias = [];
      for (let f = new Date(LANZAMIENTO_APPLE); fechaISO(f) <= fechaISO(ayer); f = new Date(f.getTime() + 864e5)) dias.push(fechaISO(f));
      const informes = await Promise.all(dias.map(async (f) => [f, await delDia(new Date(f))]));
      const publicados = informes.filter(([, d]) => d);
      if (!publicados.length) throw new Error('Apple aún no ha publicado ningún informe');
      const [ultFecha, ult] = publicados.at(-1);
      Object.assign(r, { descargas: ult.descargas, actualizaciones: ult.actualizaciones, redescargasDia: ult.redescargas });
      if (ultFecha !== fechaISO(ayer)) r.fechaDescargas = ultFecha;
      const suma = (lista, k) => lista.reduce((a, [, d]) => a + d[k], 0);
      r.total = suma(publicados, 'descargas');
      r.redescargas = suma(publicados, 'redescargas');
      r.semana = suma(publicados.slice(-7), 'descargas');
      r.descargasAnt = publicados.at(-2)?.[1].descargas ?? null;
      r.semanaAnt = publicados.length >= 14 ? suma(publicados.slice(-14, -7), 'descargas') : null;
      r.serie = publicados.slice(-7).map(([f, d]) => ({ fecha: f, descargas: d.descargas }));
      const juntar = (k) => publicados.reduce((a, [, d]) => { for (const [x, n] of Object.entries(d[k])) a[x] = (a[x] ?? 0) + n; return a; }, {});
      r.paises = Object.entries(juntar('paises')).sort((x, y) => y[1] - x[1]);
      r.dispositivos = Object.entries(juntar('dispositivos')).sort((x, y) => y[1] - x[1]);
    } catch (e) {
      r.errorDescargas = e.message;
    }
  } else r.errorDescargas = 'falta ASC_VENDOR';

  // Visualizaciones de la ficha (impresiones y visitas a la página) del informe de analítica de Apple.
  try {
    r.vistas = await analiticaApple(cab);
  } catch (e) {
    r.vistas = { nota: `no disponibles (${e.message})` };
  }

  // Valoraciones en total y nota media (dato público de la App Store España).
  try {
    const l = (await (await fetch(`https://itunes.apple.com/lookup?id=${APP_APPLE}&country=es`)).json()).results?.[0];
    if (l) r.valoraciones = { total: l.userRatingCount ?? 0, media: l.averageUserRating ?? null };
  } catch {
    /* no es imprescindible */
  }

  try {
    r.uso = await usoApple(cab);
  } catch (e) {
    r.uso = { nota: `no disponible (${e.message})` };
  }

  // Reseñas de las últimas 24 h.
  const res = await fetch(`https://api.appstoreconnect.apple.com/v1/apps/${APP_APPLE}/customerReviews?sort=-createdDate&limit=20`, { headers: cab });
  if (res.ok) {
    const desde = hace(1);
    r.resenas = (await res.json()).data
      .filter((d) => new Date(d.attributes.createdDate) >= desde)
      .map((d) => ({ nota: d.attributes.rating, titulo: d.attributes.title ?? '', texto: d.attributes.body ?? '' }));
  } else r.errorResenas = `error ${res.status}`;
  return r;
}

// ───────── Google ─────────
async function tokenGoogle(sa, alcance) {
  const ahora = Math.floor(Date.now() / 1000);
  const cab = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const cuerpo = b64url(JSON.stringify({ iss: sa.client_email, scope: alcance, aud: 'https://oauth2.googleapis.com/token', iat: ahora, exp: ahora + 3600 }));
  const firma = crypto.sign('sha256', Buffer.from(`${cab}.${cuerpo}`), sa.private_key);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${cab}.${cuerpo}.${b64url(firma)}` }),
  });
  if (!res.ok) throw new Error(`token de Google: error ${res.status}`);
  return (await res.json()).access_token;
}

/** Google Analytics 4 (propiedad «Bolsa Sur»): personas que usaron la web o la app (solo quien aceptó cookies).
 *  Necesita que la cuenta de servicio de GOOGLE_SA_JSON sea «Lector» de la propiedad y la API «Google Analytics Data» activada. */
const GA_PROPIEDAD = '567587735';
async function analytics() {
  if (!env.GOOGLE_SA_JSON) return { nota: 'sin configurar' };
  const tk = await tokenGoogle(JSON.parse(env.GOOGLE_SA_JSON), 'https://www.googleapis.com/auth/analytics.readonly');
  const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${GA_PROPIEDAD}:runReport`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dateRanges: [{ startDate: 'yesterday', endDate: 'yesterday', name: 'ayer' }, { startDate: '2daysAgo', endDate: '2daysAgo', name: 'anteayer' }, { startDate: '7daysAgo', endDate: 'yesterday', name: 'semana' }],
      metrics: [{ name: 'activeUsers' }, { name: 'sessions' }],
    }),
  });
  if (res.status === 403) return { nota: 'falta dar acceso de lectura a la cuenta de servicio en Google Analytics' };
  if (!res.ok) return { nota: `no disponible (error ${res.status})` };
  const j = await res.json();
  const r = {};
  for (const fila of j.rows ?? []) {
    const k = fila.dimensionValues?.[0]?.value;
    r[k] = { personas: Number(fila.metricValues[0].value) || 0, sesiones: Number(fila.metricValues[1].value) || 0 };
  }
  const v = (k) => r[k] ?? { personas: 0, sesiones: 0 };
  return { personas: v('ayer').personas, personasAnt: v('anteayer').personas, sesiones: v('ayer').sesiones, personas7: v('semana').personas, sesiones7: v('semana').sesiones };
}

async function google() {
  if (!env.GOOGLE_SA_JSON) return { nota: 'sin configurar (falta la cuenta de servicio de Google)' };
  const sa = JSON.parse(env.GOOGLE_SA_JSON);
  const r = { descargas: null, resenas: [] };

  // Reseñas de las últimas 24 h (la API solo da las de la última semana con texto).
  try {
    const tk = await tokenGoogle(sa, 'https://www.googleapis.com/auth/androidpublisher');
    const res = await fetch(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PAQUETE}/reviews?maxResults=50`, { headers: { Authorization: `Bearer ${tk}` } });
    if (res.ok) {
      const desde = hace(1).getTime() / 1000;
      r.resenas = ((await res.json()).reviews ?? [])
        .map((v) => v.comments?.[0]?.userComment)
        .filter((c) => c && Number(c.lastModified?.seconds) >= desde)
        .map((c) => ({ nota: c.starRating, titulo: '', texto: (c.text ?? '').trim() }));
    } else r.errorResenas = `error ${res.status}`;
  } catch (e) {
    r.errorResenas = e.message;
  }

  // Descargas: informes mensuales del bucket de Play (llegan con 1-2 días de retraso). «Daily User Installs» es lo que
  // Play Console llama «Adquisición de usuarios»: la suma de todos los meses desde el lanzamiento = descargas en total.
  const bucket = env.PLAY_BUCKET || 'pubsite_prod_7559518243802247074';
  try {
    const tk = await tokenGoogle(sa, 'https://www.googleapis.com/auth/devstorage.read_only');
    const hasta = fechaISO(hace(1)).slice(0, 7);
    let total = 0;
    let algun = false;
    for (let m = new Date(Date.UTC(2026, 10, 1)); fechaISO(m).slice(0, 7) <= hasta; m.setUTCMonth(m.getUTCMonth() + 1)) {
      const mes = fechaISO(m).slice(0, 7).replace('-', '');
      const obj = encodeURIComponent(`stats/installs/installs_${PAQUETE}_${mes}_overview.csv`);
      const res = await fetch(`https://storage.googleapis.com/storage/v1/b/${bucket}/o/${obj}?alt=media`, { headers: { Authorization: `Bearer ${tk}` } });
      if (res.status === 404) continue;
      if (!res.ok) throw new Error(`error ${res.status}`);
      const buf = new Uint8Array(await res.arrayBuffer());
      const txt = new TextDecoder(buf[0] === 0xff && buf[1] === 0xfe ? 'utf-16le' : 'utf-8').decode(buf).replace(/^\uFEFF/, '');
      const filas = txt.trim().split(/\r?\n/).map((l) => l.split(','));
      const iInst = filas[0].map((c) => c.trim()).indexOf('Daily User Installs');
      if (iInst < 0) throw new Error('formato de informe desconocido');
      for (const fila of filas.slice(1)) total += Number(fila[iInst]) || 0;
      const ult = filas.at(-1);
      r.descargas = Number(ult[iInst]) || 0;
      r.fechaDescargas = ult[0];
      algun = true;
    }
    if (algun) r.total = total;
    else r.errorDescargas = 'aún no hay informes';
  } catch (e) {
    r.errorDescargas = e.message;
  }
  return r;
}

// ───────── Correo ─────────
function bloque(nombre, d) {
  if (d.nota) return `${nombre}: ${d.nota}\n`;
  const l = [`${nombre}`];
  l.push(`  Descargas${d.fechaDescargas ? ` (${d.fechaDescargas})` : ' de ayer'}: ${d.descargas ?? `— (${d.errorDescargas})`}${textoTend(tendencia(d.descargas, d.descargasAnt))}`);
  if (d.actualizaciones !== undefined && d.actualizaciones !== null) l.push(`  Actualizaciones de ayer: ${d.actualizaciones}`);
  if (d.total !== undefined) l.push(`  Descargas totales hasta ahora: ${d.total}`);
  if (d.semana !== undefined) l.push(`  Descargas últimos 7 días: ${d.semana}${textoTend(tendencia(d.semana, d.semanaAnt, 'los 7 anteriores'))}`);
  if (d.redescargas) l.push(`  La volvieron a descargar: ${d.redescargas}`);
  if (d.paises?.length) l.push(`  Países: ${d.paises.map(([x, n]) => `${PAISES[x] ?? x} ${n}`).join(' · ')}`);
  if (d.dispositivos?.length) l.push(`  Dispositivos: ${d.dispositivos.map(([x, n]) => `${x} ${n}`).join(' · ')}`);
  if (d.vistas) l.push(d.vistas.nota ? `  Visualizaciones: ${d.vistas.nota}` : `  Veces vista en la tienda (${d.vistas.fecha}): ${d.vistas.impresiones} (7 días: ${d.vistas.impresiones7}) · Visitas a la ficha: ${d.vistas.visitas} (7 días: ${d.vistas.visitas7})`);
  if (d.valoraciones) l.push(`  Valoraciones en total: ${d.valoraciones.total} · Nota media: ${d.valoraciones.media ?? '–'} / 5`);
  if (d.uso) l.push(d.uso.nota ? `  Uso de la app: ${d.uso.nota}` : `  Uso (${d.uso.fecha}): ${d.uso.sesiones} sesiones · ${d.uso.dispositivos} dispositivos · ${d.uso.eliminaciones} eliminaciones (7 días: ${d.uso.sesiones7} sesiones, ${d.uso.eliminaciones7} eliminaciones)`);
  if (d.errorResenas) l.push(`  Reseñas: — (${d.errorResenas})`);
  else if (!d.resenas.length) l.push('  Reseñas nuevas: ninguna');
  else {
    l.push(`  Reseñas nuevas: ${d.resenas.length}`);
    for (const v of d.resenas) l.push(`   ${estrellas(v.nota)} ${v.titulo ? `«${v.titulo}» ` : ''}${v.texto}`);
  }
  return l.join('\n') + '\n';
}

// ───────── Correo en HTML (tablas y estilos en línea: así se ve bien en Gmail, Outlook y móviles) ─────────
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const VERDE = '#0b7a35';
const ddmm = (f) => (f ? f.slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '');
const PAISES = { ES: 'España', PT: 'Portugal', FR: 'Francia', GB: 'Reino Unido', DE: 'Alemania', IT: 'Italia', US: 'EE. UU.', MX: 'México', AR: 'Argentina', AD: 'Andorra', MA: 'Marruecos' };

// Tendencia frente al periodo anterior: verde ▲ mejor, rojo ▼ peor, amarillo = igual.
const COLORES = { sube: ['▲', '#0b7a35', '#e8f5ec', '#9fd3b0'], baja: ['▼', '#c62828', '#fdecec', '#f2b3b3'], igual: ['=', '#b58900', '#fff8e1', '#ecd68a'] };
/** alReves: cuando subir es malo (p. ej. personas que borran la app): rojo si sube, verde si baja. */
function tendencia(actual, anterior, frente = 'el día anterior', alReves = false) {
  if (actual == null || anterior == null || Number.isNaN(Number(actual)) || Number.isNaN(Number(anterior))) return null;
  const dif = Number(actual) - Number(anterior);
  const flecha = dif > 0 ? '▲' : dif < 0 ? '▼' : '=';
  let tipo = dif > 0 ? 'sube' : dif < 0 ? 'baja' : 'igual';
  if (alReves && dif !== 0) tipo = dif > 0 ? 'baja' : 'sube';
  return { tipo, texto: `${flecha} ${dif === 0 ? 'Igual' : (dif > 0 ? '+' : '−') + Math.abs(dif)} que ${frente}` };
}
const textoTend = (t) => (t ? ` (${t.texto})` : '');

function cifra(valor, etiqueta, sub = '', tend = null) {
  const [, color, fondo, borde] = tend ? COLORES[tend.tipo] : [null, VERDE, '#f4f8f5', '#dbe7df'];
  return `<td width="33%" style="padding:6px" valign="top"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${fondo};border:1px solid ${borde};border-radius:12px">
<tr><td style="padding:14px 12px;text-align:center;font-family:Arial,Helvetica,sans-serif">
<div style="font-size:28px;font-weight:700;color:${color};line-height:1.1">${esc(valor)}</div>
<div style="font-size:13px;color:#1c2620;margin-top:4px">${esc(etiqueta)}</div>
${sub ? `<div style="font-size:11px;color:#6b7a70;margin-top:2px">${esc(sub)}</div>` : ''}
${tend ? `<div style="font-size:12px;font-weight:700;color:${color};margin-top:4px">${esc(tend.texto)}</div>` : ''}
</td></tr></table></td>`;
}

function seccion(titulo, contenido, explicacion = '') {
  return `<tr><td style="padding:22px 24px 6px;font-family:Arial,Helvetica,sans-serif">
<div style="font-size:15px;font-weight:700;color:#1c2620;border-bottom:2px solid #e3ece6;padding-bottom:6px">${titulo}</div>${explicacion ? `<div style="font-size:13px;color:#6b7a70;margin-top:6px;line-height:1.45">${explicacion}</div>` : ''}</td></tr>
<tr><td style="padding:6px 18px">${contenido}</td></tr>`;
}

function filaCifras(...celdas) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${celdas.join('')}</tr></table>`;
}

function htmlResenas(d) {
  if (d.nota) return `<p style="margin:6px 6px;font:13px Arial,Helvetica,sans-serif;color:#6b7a70">${esc(d.nota)}</p>`;
  if (d.errorResenas) return `<p style="margin:6px 6px;font:13px Arial,Helvetica,sans-serif;color:#6b7a70">Reseñas: no disponibles (${esc(d.errorResenas)})</p>`;
  if (!d.resenas.length) return `<p style="margin:6px 6px;font:13px Arial,Helvetica,sans-serif;color:#6b7a70">Sin reseñas nuevas.</p>`;
  return d.resenas.map((v) => `<div style="margin:8px 6px;padding:10px 12px;border-left:3px solid #e0a800;background:#fffaf0;border-radius:6px;font:13px Arial,Helvetica,sans-serif;color:#1c2620">
<div style="color:#e0a800;font-size:15px">${estrellas(v.nota)}</div>${v.titulo ? `<div style="font-weight:700;margin-top:2px">${esc(v.titulo)}</div>` : ''}<div style="margin-top:2px">${esc(v.texto)}</div></div>`).join('');
}

const NOMBRE_ORIGEN = { instagram: 'Instagram', whatsapp: 'WhatsApp', facebook: 'Facebook', telegram: 'Telegram', tiktok: 'TikTok', otro: 'Otros' };
function htmlClics(c) {
  if (!c.clicsAyer) return '';
  const total = (o) => Object.values(o ?? {}).reduce((a, n) => a + n, 0);
  const lista = (o) => Object.entries(o ?? {}).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${NOMBRE_ORIGEN[k] ?? k} ${n}`).join(' · ') || 'ninguno';
  return filaCifras(
    cifra(total(c.clicsAyer), 'Clics ayer en tus enlaces', lista(c.clicsAyer), tendencia(total(c.clicsAyer), total(c.clicsAnteayer))),
    cifra(total(c.clics7), 'Clics en 7 días', lista(c.clics7)),
  );
}

function htmlUso(a, w) {
  const u = a.uso ?? {};
  const prontoTxt = (q) => `<p style="margin:6px;font:13px Arial,Helvetica,sans-serif;color:#6b7a70">${q}: estos datos empezarán a salir en los próximos días.</p>`;
  if (w?.nota && u.nota) return prontoTxt('Uso de la app');
  const filaWeb = w?.nota
    ? prontoTxt('Personas que abren la app')
    : filaCifras(
        cifra(w?.personas ?? '–', 'Personas que abrieron la app ayer', 'Comparado con anteayer', tendencia(w?.personas, w?.personasAnt)),
        cifra(w?.sesiones ?? '–', 'Veces que la abrieron ayer', `Últimos 7 días: ${w?.sesiones7 ?? '–'}`),
        cifra(w?.personas7 ?? '–', 'Personas que la abrieron en 7 días'),
      );
  const filaIphone = u.nota
    ? prontoTxt('iPhone (aperturas y borrados)')
    : filaCifras(
        cifra(u.dispositivos ?? '–', 'iPhones que abrieron la app', `El ${ddmm(u.fecha)} (aproximado)`, tendencia(u.dispositivos, u.dispositivosAnt)),
        cifra(u.sesiones ?? '–', 'Veces que abrieron la app', `El ${ddmm(u.fecha)} · 7 días: ${u.sesiones7}`, tendencia(u.sesiones, u.sesionesAnt)),
        cifra(u.eliminaciones ?? '–', 'Personas que la borraron', `El ${ddmm(u.fecha)} · 7 días: ${u.eliminaciones7}`, tendencia(u.eliminaciones, u.eliminacionesAnt, 'el día anterior', true)),
      );
  return filaWeb + filaIphone;
}

function html({ a, g, c, w, fecha }) {
  const pp = c.porPlataforma ?? {};
  const cuentasHtml = c.error
    ? `<p style="margin:6px;font:13px Arial,Helvetica,sans-serif;color:#6b7a70">No disponible (${esc(c.error)})</p>`
    : filaCifras(cifra(c.total, 'Cuentas en total'), cifra(c.altasAyer ?? '–', 'Nuevas ayer', '', tendencia(c.altasAyer, c.altasAnteayer, 'anteayer')), cifra(pp.ios ?? '–', 'Desde iPhone', `Android: ${pp.android ?? '–'} · Web: ${pp.web ?? '–'}`))
      // Avisos (notificaciones) activados, por plataforma (petición de Antonio, 08-12-2026).
      + (c.avisos ? filaCifras(
        cifra(c.avisos.total ?? '–', '🔔 Con avisos activados', 'Reciben las notificaciones de SIPRI'),
        cifra(c.avisos.iphone ?? '–', 'En iPhone'),
        cifra(`${c.avisos.android ?? 0} · ${c.avisos.web ?? 0}`, 'Android · Web'),
      ) : '');
  const v = a.vistas ?? {};
  const diaDesc = a.fechaDescargas ? `Descargas del ${ddmm(a.fechaDescargas)}` : 'Descargas ayer';
  const detalle = [
    a.paises?.length ? `<strong>Países:</strong> ${a.paises.map(([x, n]) => `${esc(PAISES[x] ?? x)} ${n}`).join(' · ')}` : '',
    a.dispositivos?.length ? `<strong>Dispositivos:</strong> ${a.dispositivos.map(([x, n]) => `${esc(x)} ${n}`).join(' · ')}` : '',
    a.redescargas ? `<strong>La volvieron a descargar:</strong> ${a.redescargas}` : '',
    a.serie?.length ? `<strong>Por días:</strong> ${a.serie.map((d) => `${ddmm(d.fecha)}: ${d.descargas}`).join(' · ')}` : '',
  ].filter(Boolean).map((t) => `<div style="margin:3px 0">${t}</div>`).join('');
  const iphone = a.nota
    ? `<p style="margin:6px;font:13px Arial,Helvetica,sans-serif;color:#6b7a70">${esc(a.nota)}</p>`
    : filaCifras(
        cifra(a.total ?? '–', 'Descargas en total', 'Desde el 29/11'),
        cifra(a.descargas ?? '–', diaDesc, a.fechaDescargas ? 'Apple aún no ha publicado ayer' : a.descargas == null ? (a.errorDescargas ?? '') : '', tendencia(a.descargas, a.descargasAnt)),
        cifra(a.semana ?? '–', 'Últimos 7 días', '', tendencia(a.semana, a.semanaAnt, 'los 7 anteriores')),
      ) + (v.nota
        ? `<p style="margin:8px 6px 0;font:13px Arial,Helvetica,sans-serif;color:#6b7a70">👁️ Visualizaciones en la App Store: ${esc(v.nota)}</p>`
        : filaCifras(
            cifra(v.impresiones ?? '–', 'Veces vista en la tienda', `${ddmm(v.fecha)} · 7 días: ${v.impresiones7}`, tendencia(v.impresiones, v.impresionesAnt)),
            cifra(v.visitas ?? '–', 'Visitas a la ficha', `${ddmm(v.fecha)} · 7 días: ${v.visitas7}`, tendencia(v.visitas, v.visitasAnt)),
            cifra(v.visitas7 ? `${Math.round((100 * (a.semana ?? 0)) / v.visitas7)} %` : '–', 'Visitas que descargan', 'Últimos 7 días'),
          ))
      + filaCifras(
        cifra(a.valoraciones?.total ?? '–', '⭐ Valoraciones en total', 'Estrellas que han puesto en la App Store'),
        cifra(a.valoraciones?.media != null ? `${a.valoraciones.media.toFixed(1).replace('.', ',')} / 5` : '–', 'Nota media'),
        cifra(a.actualizaciones ?? '–', a.fechaDescargas ? 'Actualizaciones ese día' : 'Actualizaciones ayer'),
      )
      + (detalle ? `<div style="margin:10px 6px 0;font:13px Arial,Helvetica,sans-serif;color:#3c4a41;line-height:1.5">${detalle}</div>` : '')
      + htmlResenas(a);
  const android = g.nota
    ? `<p style="margin:6px;font:13px Arial,Helvetica,sans-serif;color:#6b7a70">${esc(g.nota)}</p>`
    : filaCifras(
        cifra(g.total ?? '–', 'Descargas en total', 'Desde el lanzamiento'),
        cifra(g.descargas ?? '–', g.fechaDescargas ? `Descargas el ${ddmm(g.fechaDescargas)}` : 'Descargas ayer'),
        cifra(pp.android ?? '–', 'Cuentas desde Android', 'Cifra orientativa'),
        cifra(c.avisos?.android ?? '–', 'Con avisos activos'),
      ) + htmlResenas(g);
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Resumen diario de Bolsa Sur</title></head>
<body style="margin:0;padding:0;background:#eef3ef">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef3ef"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.06)">
<tr><td style="background:${VERDE};padding:22px 24px;font-family:Arial,Helvetica,sans-serif">
<div style="font-size:22px;font-weight:700;color:#ffffff">Bolsa Sur</div>
<div style="font-size:14px;color:#d6efdf;margin-top:4px">Resumen diario · ${esc(fecha)}</div></td></tr>
<tr><td style="padding:18px 24px 0;font:14px Arial,Helvetica,sans-serif;color:#3c4a41;line-height:1.5">Este resumen te llega cada día a las <strong>8:30</strong> con las cuentas, descargas y reseñas del día anterior.</td></tr>
${seccion('👥 Cuentas registradas', cuentasHtml)}
${c.clicsAyer ? seccion('🔗 Enlaces que compartes en redes', htmlClics(c), 'Cuántas personas han pinchado en tus enlaces de www.bolsasur.es/android, según dónde los compartiste (Instagram, WhatsApp…).') : ''}
${seccion('📊 ¿La gente usa la app?', htmlUso(a, w), 'Cuántas personas <b>abren y usan</b> Bolsa Sur (no son cuentas nuevas: son personas que ya la tienen). La cifra real es algo mayor, porque solo se cuenta a quien acepta las cookies. Flecha verde = mejor que el día anterior; roja = peor.')}
${seccion(' iPhone · App Store', iphone, 'Descargas, cuántas veces se ha visto la ficha en la tienda y las valoraciones.')}
${seccion('🤖 Android · Google Play', android)}
<tr><td style="padding:20px 24px 24px;font:12px Arial,Helvetica,sans-serif;color:#6b7a70;line-height:1.5;border-top:1px solid #eef3ef">
Apple y Google publican las cifras con 1-2 días de retraso. 
<a href="https://www.bolsasur.es" style="color:${VERDE};text-decoration:none;font-weight:700">www.bolsasur.es</a> · Correo automático de Bolsa Sur</td></tr>
</table></td></tr></table></body></html>`;
}

function enviar({ para, asunto, texto, html: cuerpoHtml }) {
  const desde = env.SMTP_USUARIO;
  const b64 = (s) => Buffer.from(s).toString('base64').replace(/.{76}/g, '$&\r\n');
  const limite = `bs-${crypto.randomBytes(8).toString('hex')}`;
  const lineas = [
    `From: Bolsa Sur <${desde}>`,
    `To: ${para.join(', ')}`,
    `Subject: =?UTF-8?B?${Buffer.from(asunto).toString('base64')}?=`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@bolsasur.es>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${limite}"`,
    '',
    `--${limite}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(texto),
    `--${limite}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(cuerpoHtml),
    `--${limite}--`,
  ].join('\r\n');
  const pasos = [
    'EHLO bolsasur.es',
    'AUTH LOGIN',
    Buffer.from(desde).toString('base64'),
    Buffer.from(env.SMTP_CLAVE).toString('base64'),
    `MAIL FROM:<${desde}>`,
    ...para.map((p) => `RCPT TO:<${p}>`),
    'DATA',
    `${lineas}\r\n.`,
    'QUIT',
  ];
  return new Promise((ok, mal) => {
    const s = tls.connect(465, env.SMTP_SERVIDOR || 'ssl0.ovh.net', { servername: env.SMTP_SERVIDOR || 'ssl0.ovh.net' });
    let i = -1, buf = '';
    s.setEncoding('utf8');
    s.on('data', (d) => {
      buf += d;
      if (!/(^|\r\n)\d{3} [^\r\n]*\r\n$/.test(buf)) return; // esperar a la última línea de la respuesta
      const codigo = Number(buf.slice(buf.lastIndexOf('\r\n', buf.length - 3) + 1).trim().slice(0, 3));
      buf = '';
      if (codigo >= 400) return mal(new Error(`SMTP respondió ${codigo} en el paso ${i + 1}`)), s.end();
      if (++i < pasos.length) s.write(pasos[i] + '\r\n');
      else ok();
    });
    s.on('error', mal);
    s.on('end', () => (i >= pasos.length - 1 ? ok() : null));
  });
}

// Cuentas registradas (solo cifras, de la API pública de la web).
async function cuentas() {
  const res = await fetch('https://www.bolsasur.es/api/registro', { headers: { 'x-avisos-secreto': env.AVISOS_SECRET ?? '' } });
  if (!res.ok) throw new Error(`error ${res.status}`);
  const c = await res.json();
  const dia = (n) => new Date(Date.now() - n * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
  if (c.altasPorDia) Object.assign(c, { altasAyer: c.altasPorDia[dia(1)] ?? 0, altasAnteayer: c.altasPorDia[dia(2)] ?? 0 });
  // Clics en los enlaces para redes (www.bolsasur.es/android?de=…): ayer y últimos 7 días, por sitio.
  if (c.clics) {
    const sumar = (dias) => {
      const r = {};
      for (const d of dias) for (const [k, n] of Object.entries(c.clics[d] ?? {})) r[k] = (r[k] ?? 0) + n;
      return r;
    };
    c.clicsAyer = sumar([dia(1)]);
    c.clicsAnteayer = sumar([dia(2)]);
    c.clics7 = sumar([1, 2, 3, 4, 5, 6, 7].map(dia));
  }
  return c;
}

const [a, g, c, w] = await Promise.all([
  apple().catch((e) => ({ nota: `error: ${e.message}` })),
  google().catch((e) => ({ nota: `error: ${e.message}` })),
  cuentas().catch((e) => ({ error: e.message })),
  analytics().catch((e) => ({ nota: `no disponible (${e.message})` })),
]);
const bloqueCuentas = c.error
  ? `Cuentas registradas: — (${c.error})\n`
  : [
      `Cuentas registradas: ${c.total}`,
      ...(c.altasAyer !== undefined ? [`  Nuevas ayer: ${c.altasAyer}${textoTend(tendencia(c.altasAyer, c.altasAnteayer, 'anteayer'))}`] : []),
      ...(c.porPlataforma ? [`  Desde iPhone: ${c.porPlataforma.ios} · Android: ${c.porPlataforma.android} · Web: ${c.porPlataforma.web}`] : []),
      ...(c.avisos ? [`  Móviles con avisos activos: iPhone ${c.avisos.iphone} · Android ${c.avisos.android} · Web ${c.avisos.web}`] : []),
    ].join('\n') + '\n';
const total = (a.resenas?.length ?? 0) + (g.resenas?.length ?? 0);
const asunto = `Bolsa Sur · ${fechaISO(ayer)}${c.total !== undefined ? ` · ${c.total} cuentas` : ''} · ${a.total ?? '–'} descargas iPhone en total (${a.descargas ?? '–'} ${a.fechaDescargas ? `el ${ddmm(a.fechaDescargas)}` : 'ayer'}) · ${g.total ?? '–'} descargas Android en total${total ? ` · ${total} reseñas nuevas` : ''}`;
const bloqueUso = w.nota ? `Uso (Google Analytics): ${w.nota}\n` : `Uso (Google Analytics, quien aceptó cookies): ayer ${w.personas} personas y ${w.sesiones} visitas · 7 días: ${w.personas7} personas\n`;
const texto = `Resumen diario de Bolsa Sur\nEste correo te llegará cada día a las 8:30 con las descargas y reseñas del día anterior.\n\n${bloqueCuentas}\n${bloqueUso}\n${bloque('iPhone (App Store)', a)}\n${bloque('Android (Google Play)', g)}  ()\n\nApple y Google publican las cifras con 1-2 días de retraso.\n`;
console.log(asunto + '\n\n' + texto);

// Guarda las cifras de las tiendas (sin reseñas con texto ni datos de personas) para el panel privado /admin.
if (env.AVISOS_SECRET) {
  const sinTexto = (d) => ({ ...d, resenas: (d.resenas ?? []).map((v) => ({ nota: v.nota })) });
  try {
    const r = await fetch('https://www.bolsasur.es/api/admin', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-avisos-secreto': env.AVISOS_SECRET }, body: JSON.stringify({ apple: sinTexto(a), google: sinTexto(g) }) });
    console.log(`Cifras para el panel: ${r.status}`);
  } catch (e) {
    console.warn(`No se pudieron guardar las cifras para el panel: ${e.message}`);
  }
}

if (env.RESUMEN_VISTA) (await import('node:fs')).writeFileSync(env.RESUMEN_VISTA, html({ a, g, c, w, fecha: fechaISO(ayer).split('-').reverse().join('/') })); // vista previa local
const para = (env.RESUMEN_PARA ?? '').split(',').map((x) => x.trim()).filter(Boolean);
if (!para.length || !env.SMTP_USUARIO || !env.SMTP_CLAVE) {
  console.log('Sin correo configurado (RESUMEN_PARA, SMTP_USUARIO, SMTP_CLAVE): solo se muestra aquí.');
} else {
  await enviar({ para, asunto, texto, html: html({ a, g, c, w, fecha: fechaISO(ayer).split('-').reverse().join('/') }) });
  console.log(`Enviado a ${para.length} destinatarios.`);
}
