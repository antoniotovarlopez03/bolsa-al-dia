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

async function apple() {
  if (!env.ASC_ISSUER_ID || !env.ASC_KEY_ID || !env.ASC_KEY_P8) return { nota: 'sin configurar (faltan las claves de App Store Connect)' };
  const cab = { Authorization: `Bearer ${tokenApple()}` };
  const r = { descargas: null, actualizaciones: null, resenas: [] };

  // Descargas de un día (informe de ventas diario; Apple lo publica con 1 día de retraso).
  const delDia = async (fecha) => {
    const url = `https://api.appstoreconnect.apple.com/v1/salesReports?filter[frequency]=DAILY&filter[reportType]=SALES&filter[reportSubType]=SUMMARY&filter[vendorNumber]=${env.ASC_VENDOR}&filter[reportDate]=${fechaISO(fecha)}`;
    const res = await fetch(url, { headers: { ...cab, Accept: 'application/a-gzip' } });
    if (res.status === 404) return { descargas: 0, actualizaciones: 0 }; // sin informe = 0 ese día
    if (!res.ok) throw new Error(`error ${res.status}`);
    const tsv = zlib.gunzipSync(Buffer.from(await res.arrayBuffer())).toString('utf8').trim().split('\n');
    const cols = tsv[0].split('\t');
    const iId = cols.indexOf('Apple Identifier'), iTipo = cols.indexOf('Product Type Identifier'), iUds = cols.indexOf('Units');
    const d = { descargas: 0, actualizaciones: 0 };
    for (const fila of tsv.slice(1).map((l) => l.split('\t'))) {
      if (fila[iId] !== APP_APPLE) continue;
      const uds = Number(fila[iUds]) || 0;
      if (/^7/.test(fila[iTipo])) d.actualizaciones += uds; // 7, 7F, 7T = actualizaciones
      else d.descargas += uds; // 1, 1F, 1T… = descargas nuevas
    }
    return d;
  };
  if (env.ASC_VENDOR) {
    try {
      Object.assign(r, await delDia(ayer));
      // Total desde el lanzamiento en la App Store (29-11-2026): suma de los informes diarios.
      let total = 0;
      for (let f = new Date(LANZAMIENTO_APPLE); f <= ayer; f = new Date(f.getTime() + 864e5)) total += (await delDia(f)).descargas;
      r.total = total;
    } catch (e) {
      r.errorDescargas = e.message;
    }
  } else r.errorDescargas = 'falta ASC_VENDOR';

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

  // Instalaciones: informe mensual del bucket de Play (llega con 1-2 días de retraso).
  if (env.PLAY_BUCKET) {
    try {
      const tk = await tokenGoogle(sa, 'https://www.googleapis.com/auth/devstorage.read_only');
      const mes = fechaISO(hace(2)).slice(0, 7).replace('-', '');
      const obj = encodeURIComponent(`stats/installs/installs_${PAQUETE}_${mes}_overview.csv`);
      const res = await fetch(`https://storage.googleapis.com/storage/v1/b/${env.PLAY_BUCKET}/o/${obj}?alt=media`, { headers: { Authorization: `Bearer ${tk}` } });
      if (res.ok) {
        const filas = new TextDecoder('utf-16le').decode(await res.arrayBuffer()).replace(/^﻿/, '').trim().split('\n').map((l) => l.split(','));
        const cols = filas[0].map((c) => c.trim());
        const iInst = cols.indexOf('Daily User Installs');
        const ult = filas.at(-1);
        r.descargas = Number(ult[iInst]) || 0;
        r.fechaDescargas = ult[0];
      } else r.errorDescargas = res.status === 404 ? 'aún no hay informe este mes' : `error ${res.status}`;
    } catch (e) {
      r.errorDescargas = e.message;
    }
  } else r.errorDescargas = 'Google aún no da este dato en prueba cerrada';
  return r;
}

// ───────── Correo ─────────
function bloque(nombre, d) {
  if (d.nota) return `${nombre}: ${d.nota}\n`;
  const l = [`${nombre}`];
  l.push(`  Descargas${d.fechaDescargas ? ` (${d.fechaDescargas})` : ' de ayer'}: ${d.descargas ?? `— (${d.errorDescargas})`}`);
  if (d.actualizaciones !== undefined && d.actualizaciones !== null) l.push(`  Actualizaciones de ayer: ${d.actualizaciones}`);
  if (d.total !== undefined) l.push(`  Descargas totales hasta ahora: ${d.total}`);
  if (d.errorResenas) l.push(`  Reseñas: — (${d.errorResenas})`);
  else if (!d.resenas.length) l.push('  Reseñas nuevas: ninguna');
  else {
    l.push(`  Reseñas nuevas: ${d.resenas.length}`);
    for (const v of d.resenas) l.push(`   ${estrellas(v.nota)} ${v.titulo ? `«${v.titulo}» ` : ''}${v.texto}`);
  }
  return l.join('\n') + '\n';
}

function enviar({ para, asunto, texto }) {
  const desde = env.SMTP_USUARIO;
  const lineas = [
    `From: Bolsa Sur <${desde}>`,
    `To: ${para.join(', ')}`,
    `Subject: =?UTF-8?B?${Buffer.from(asunto).toString('base64')}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(texto).toString('base64').replace(/.{76}/g, '$&\r\n'),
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
  const res = await fetch('https://www.bolsasur.es/api/registro');
  if (!res.ok) throw new Error(`error ${res.status}`);
  return res.json();
}

const [a, g, c] = await Promise.all([
  apple().catch((e) => ({ nota: `error: ${e.message}` })),
  google().catch((e) => ({ nota: `error: ${e.message}` })),
  cuentas().catch((e) => ({ error: e.message })),
]);
const bloqueCuentas = c.error
  ? `Cuentas registradas: — (${c.error})\n`
  : [
      `Cuentas registradas: ${c.total}`,
      ...(c.porPlataforma ? [`  Desde iPhone: ${c.porPlataforma.ios} · Android: ${c.porPlataforma.android} · Web: ${c.porPlataforma.web}`] : []),
      ...(c.avisos ? [`  Móviles con avisos activos: iPhone ${c.avisos.iphone} · Android ${c.avisos.android} · Web ${c.avisos.web}`] : []),
    ].join('\n') + '\n';
const total = (a.resenas?.length ?? 0) + (g.resenas?.length ?? 0);
const asunto = `Bolsa Sur · ${fechaISO(ayer)}${c.total !== undefined ? ` · ${c.total} cuentas` : ''} · ${a.descargas ?? '–'} descargas iPhone${a.total !== undefined ? ` (${a.total} en total)` : ''} · ${g.descargas ?? '–'} Android${total ? ` · ${total} reseñas nuevas` : ''}`;
const texto = `Resumen diario de Bolsa Sur\nEste correo te llegará cada día a las 8:30 con las descargas y reseñas del día anterior.\n\n${bloqueCuentas}\n${bloque('iPhone (App Store)', a)}\n${bloque('Android (Google Play)', g)}  (Mientras la app de Android esté en prueba cerrada, Google no da descargas: la cifra orientativa son las cuentas creadas desde Android.)\n\nApple y Google publican las cifras con 1-2 días de retraso.\n`;
console.log(asunto + '\n\n' + texto);

const para = (env.RESUMEN_PARA ?? '').split(',').map((x) => x.trim()).filter(Boolean);
if (!para.length || !env.SMTP_USUARIO || !env.SMTP_CLAVE) {
  console.log('Sin correo configurado (RESUMEN_PARA, SMTP_USUARIO, SMTP_CLAVE): solo se muestra aquí.');
} else {
  await enviar({ para, asunto, texto });
  console.log(`Enviado a ${para.length} destinatarios.`);
}
