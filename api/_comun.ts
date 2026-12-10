// Utilidades compartidas por las funciones de Vercel (carpeta /api).
// Las claves se leen de las variables de entorno de Vercel; nunca están en el código.
// Las suscripciones se guardan en Upstash Redis (plan gratuito, conectado desde Vercel → Storage).
import webpush from 'web-push';
import { connect } from 'node:http2';
import { createHash, createPrivateKey, randomBytes, scryptSync, sign, timingSafeEqual } from 'node:crypto';

export interface Suscripcion {
  endpoint: string; // web: dirección del navegador · app de iPhone: "apns:<token>"
  p256dh: string;
  auth: string;
  puestos: string[];
  provincias: string[];
  tipos: string[];
  apns?: string; // token del iPhone (avisos de Apple) si la suscripción es de la app
  fcm?: string; // token de Android (Firebase Cloud Messaging) si la suscripción es de la app de Android
}

// Vercel crea estas variables al conectar Upstash (según la versión, con un nombre u otro).
const REDIS_URL = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
const CLAVE = 'bolsasur:suscripciones'; // un único "hash": endpoint → datos de la suscripción

export const avisosConfigurados = Boolean(
  REDIS_URL && REDIS_TOKEN && process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY,
);

// Avisos de Apple para la app de iPhone. La clave .p8 la pega Antonio en Vercel (APNS_KEY, APNS_KEY_ID,
// APNS_TEAM_ID); puede ser la misma clave del equipo que usa Repasa.
export const apnsConfigurado = Boolean(REDIS_URL && REDIS_TOKEN && process.env.APNS_KEY && process.env.APNS_KEY_ID && process.env.APNS_TEAM_ID);
const APNS_TEMA = 'es.bolsasur.app';
let jwtApns: { token: string; creado: number } | null = null;

/** Token de proveedor de Apple (JWT ES256). Se reutiliza 50 min (Apple no deja renovarlo más de una vez cada 20). */
function tokenApns() {
  if (jwtApns && Date.now() - jwtApns.creado < 50 * 60_000) return jwtApns.token;
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const cuerpo = `${b64({ alg: 'ES256', kid: process.env.APNS_KEY_ID })}.${b64({ iss: process.env.APNS_TEAM_ID, iat: Math.floor(Date.now() / 1000) })}`;
  const pem = process.env.APNS_KEY!.replace(/\\n/g, '\n');
  const firma = sign('sha256', Buffer.from(cuerpo), { key: createPrivateKey(pem), dsaEncoding: 'ieee-p1363' }).toString('base64url');
  jwtApns = { token: `${cuerpo}.${firma}`, creado: Date.now() };
  return jwtApns.token;
}

/** Envía avisos de Apple. Devuelve cuántos salieron y los tokens que Apple da por caducados. */
export async function enviarApns(envios: Array<{ token: string; aviso: { titulo: string; cuerpo: string; url: string } }>) {
  const caducados: string[] = [];
  let enviados = 0;
  if (!envios.length) return { enviados, caducados };
  const jwt = tokenApns();
  const cliente = connect('https://api.push.apple.com');
  cliente.on('error', (e) => console.error('APNs conexión', e));
  try {
    await Promise.allSettled(
      envios.map(
        ({ token, aviso }) =>
          new Promise<void>((resolver) => {
            const pet = cliente.request({
              ':method': 'POST',
              ':path': `/3/device/${token}`,
              authorization: `bearer ${jwt}`,
              'apns-topic': APNS_TEMA,
              'apns-push-type': 'alert',
              'apns-priority': '10',
              'apns-expiration': String(Math.floor(Date.now() / 1000) + 6 * 3600),
            });
            let estado = 0;
            let resp = '';
            pet.setEncoding('utf8');
            pet.on('response', (h) => (estado = Number(h[':status'])));
            pet.on('data', (d) => (resp += d));
            pet.on('end', () => {
              if (estado === 200) enviados++;
              else if (estado === 410 || /BadDeviceToken|Unregistered/.test(resp)) caducados.push(token);
              else console.error('APNs', estado, resp);
              resolver();
            });
            pet.on('error', () => resolver());
            pet.end(JSON.stringify({ aps: { alert: { title: aviso.titulo, body: aviso.cuerpo }, sound: 'default' }, url: aviso.url }));
          }),
      ),
    );
  } finally {
    cliente.close();
  }
  return { enviados, caducados };
}

// Avisos de Android (Firebase Cloud Messaging, gratis). Antonio pega en Vercel FCM_SERVICE_ACCOUNT con el
// JSON entero de la cuenta de servicio de Firebase (Configuración del proyecto → Cuentas de servicio).
function cuentaFcm(): { project_id: string; client_email: string; private_key: string } | null {
  try {
    // Quita la marca BOM y espacios que puede añadir el Bloc de notas al copiar.
    const texto = (process.env.FCM_SERVICE_ACCOUNT ?? '').replace(/^﻿/, '').trim();
    const c = JSON.parse(texto);
    return c?.project_id && c?.client_email && c?.private_key ? c : null;
  } catch {
    return null;
  }
}
export const fcmConfigurado = Boolean(REDIS_URL && REDIS_TOKEN && cuentaFcm());
/** Motivo (sin datos secretos) por el que los avisos de Android no están listos, para diagnosticar. */
export function motivoFcm(): string {
  const v = process.env.FCM_SERVICE_ACCOUNT;
  if (!v) return 'falta la variable';
  try {
    const c = JSON.parse(v.replace(/^﻿/, '').trim());
    if (!c?.project_id || !c?.client_email || !c?.private_key) return 'faltan campos';
    return 'ok';
  } catch {
    return `no es JSON válido (longitud ${v.length}, empieza por «${v.trim().slice(0, 1)}»)`;
  }
}
let accesoFcm: { token: string; caduca: number } | null = null;

/** Token de acceso de Google (OAuth con JWT RS256 de la cuenta de servicio). Dura 1 h; se renueva a los 50 min. */
async function tokenFcm() {
  if (accesoFcm && Date.now() < accesoFcm.caduca) return accesoFcm.token;
  const c = cuentaFcm()!;
  const ahora = Math.floor(Date.now() / 1000);
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const cuerpo = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: c.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: ahora,
    exp: ahora + 3600,
  })}`;
  const firma = sign('sha256', Buffer.from(cuerpo), createPrivateKey(c.private_key)).toString('base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${cuerpo}.${firma}` }),
  });
  const j = (await r.json()) as { access_token?: string; error?: string };
  if (!j.access_token) throw new Error(`FCM token: ${j.error ?? r.status}`);
  accesoFcm = { token: j.access_token, caduca: Date.now() + 50 * 60_000 };
  return j.access_token;
}

/** Envía avisos a la app de Android. Devuelve cuántos salieron y los tokens que Firebase da por caducados. */
export async function enviarFcm(envios: Array<{ token: string; aviso: { titulo: string; cuerpo: string; url: string } }>) {
  const caducados: string[] = [];
  let enviados = 0;
  if (!envios.length) return { enviados, caducados };
  const acceso = await tokenFcm();
  const url = `https://fcm.googleapis.com/v1/projects/${cuentaFcm()!.project_id}/messages:send`;
  await Promise.allSettled(
    envios.map(async ({ token, aviso }) => {
      const r = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${acceso}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: aviso.titulo, body: aviso.cuerpo },
            data: { url: aviso.url },
            android: { priority: 'HIGH', ttl: '21600s', notification: { sound: 'default' } },
          },
        }),
      });
      if (r.ok) enviados++;
      else {
        const t = await r.text();
        if (r.status === 404 || /UNREGISTERED|INVALID_ARGUMENT[\s\S]*registration/i.test(t)) caducados.push(token);
        else console.error('FCM', r.status, t.slice(0, 300));
      }
    }),
  );
  return { enviados, caducados };
}

export function json(datos: unknown, estado = 200) {
  return new Response(JSON.stringify(datos), { status: estado, headers: { 'Content-Type': 'application/json' } });
}

/** Ejecuta un comando de Redis por su API REST. */
async function redis(...comando: string[]) {
  const r = await fetch(REDIS_URL!, {
    method: 'POST',
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(comando),
  });
  const j = (await r.json()) as { result?: unknown; error?: string };
  if (!r.ok || j.error) throw new Error(`Redis: ${j.error ?? r.status}`);
  return j.result;
}

export async function guardarSuscripcion(s: Suscripcion) {
  await redis('HSET', CLAVE, s.endpoint, JSON.stringify(s));
}

export async function borrarSuscripcion(endpoint: string) {
  await redis('HDEL', CLAVE, endpoint);
}

export async function todasLasSuscripciones(): Promise<Suscripcion[]> {
  const plano = ((await redis('HGETALL', CLAVE)) as string[] | null) ?? [];
  const res: Suscripcion[] = [];
  for (let i = 1; i < plano.length; i += 2) {
    try {
      res.push(JSON.parse(plano[i]));
    } catch {
      /* entrada dañada: se ignora */
    }
  }
  return res;
}

export function configurarWebPush() {
  webpush.setVapidDetails(
    'mailto:avisos@bolsa-sur.invalid', // contacto genérico (no personal)
    process.env.VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  return webpush;
}

/** Validación sencilla para no guardar basura. */
export const esCodigo = (s: unknown) => typeof s === 'string' && /^[0-9A-Z]{6,10}$/.test(s);
export const PROVINCIAS = ['Almería', 'Cádiz', 'Córdoba', 'Granada', 'Huelva', 'Jaén', 'Málaga', 'Sevilla'];
export const TIPOS = ['convocatoria', 'adjudicacion', 'notas'];

// ── Cuentas con correo y contraseña (obligatorias para entrar, decisión de Antonio 29-11-2026) ──
// Se guarda: correo, huella de la contraseña (scrypt con sal; la contraseña NUNCA se guarda), fecha de alta,
// plataforma y consentimiento. Los números de bolsa siguen solo en el dispositivo.
const CLAVE_REGISTROS = 'bolsasur:registros';
export const registroConfigurado = Boolean(REDIS_URL && REDIS_TOKEN);
export const correoValido = (c: unknown): c is string =>
  typeof c === 'string' && c.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c);
export const contrasenaValida = (c: unknown): c is string => typeof c === 'string' && c.length >= 8 && c.length <= 200;

interface Cuenta {
  alta: string;
  plataforma: string;
  consentimiento: boolean;
  sal?: string;
  huella?: string;
}

function huellaDe(contrasena: string, sal: string) {
  return scryptSync(contrasena, sal, 64).toString('hex');
}

export async function leerCuenta(correo: string): Promise<Cuenta | null> {
  const v = (await redis('HGET', CLAVE_REGISTROS, correo)) as string | null;
  try {
    return v ? (JSON.parse(v) as Cuenta) : null;
  } catch {
    return null;
  }
}

async function guardarCuenta(correo: string, c: Cuenta) {
  await redis('HSET', CLAVE_REGISTROS, correo, JSON.stringify(c));
}

/** Crea la cuenta. Devuelve false si el correo ya tenía contraseña. */
export async function crearCuenta(correo: string, contrasena: string, plataforma: string): Promise<boolean> {
  const previa = await leerCuenta(correo);
  if (previa?.huella) return false;
  const sal = randomBytes(16).toString('hex');
  await guardarCuenta(correo, { alta: previa?.alta ?? new Date().toISOString(), plataforma, consentimiento: true, sal, huella: huellaDe(contrasena, sal) });
  return true;
}

/** Comprueba la contraseña. Las cuentas antiguas (solo correo) quedan con esta contraseña la primera vez. */
export async function comprobarCuenta(correo: string, contrasena: string): Promise<boolean> {
  const c = await leerCuenta(correo);
  if (!c) return false;
  if (!c.huella || !c.sal) {
    const sal = randomBytes(16).toString('hex');
    await guardarCuenta(correo, { ...c, sal, huella: huellaDe(contrasena, sal) });
    return true;
  }
  const a = Buffer.from(huellaDe(contrasena, c.sal), 'hex');
  const b = Buffer.from(c.huella, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Freno a quien prueba contraseñas: como mucho 10 intentos fallidos por correo y hora. */
export async function demasiadosIntentos(correo: string): Promise<boolean> {
  return Number(await redis('GET', `bolsasur:intentos:${correo}`)) >= 10;
}
export async function anotarFallo(correo: string) {
  const k = `bolsasur:intentos:${correo}`;
  await redis('INCR', k);
  await redis('EXPIRE', k, '3600');
}

// ── Administración privada (/admin): solo Antonio, con la clave ADMIN_CLAVE que pone él en Vercel ──
export const adminConfigurado = Boolean(process.env.ADMIN_CLAVE && process.env.ADMIN_CLAVE.length >= 12);
// ADMIN_CLAVE_2 (opcional, mínimo 12 caracteres): segunda clave con el mismo acceso, para dársela a otra persona y poder quitársela sin cambiar la tuya.
export function claveAdminCorrecta(clave: unknown, variable: 'ADMIN_CLAVE' | 'ADMIN_CLAVE_2' = 'ADMIN_CLAVE'): boolean {
  const buena = process.env[variable] ?? '';
  if (typeof clave !== 'string' || buena.length < 12) return false;
  const a = scryptSync(clave, 'bolsasur-admin', 32);
  const b = scryptSync(buena, 'bolsasur-admin', 32);
  return timingSafeEqual(a, b);
}

/** Lista de cuentas SIN contraseña ni huella: correo, fecha de alta y plataforma. */
export async function listarCuentas(): Promise<Array<{ correo: string; alta: string; plataforma: string }>> {
  const plano = ((await redis('HGETALL', CLAVE_REGISTROS)) as string[] | null) ?? [];
  const lista: Array<{ correo: string; alta: string; plataforma: string }> = [];
  for (let i = 0; i < plano.length; i += 2) {
    let c: Partial<Cuenta> = {};
    try {
      c = JSON.parse(plano[i + 1]);
    } catch {
      /* fila rara: se muestra sin datos */
    }
    lista.push({ correo: plano[i], alta: c.alta ?? '', plataforma: c.plataforma ?? '' });
  }
  return lista.sort((x, y) => y.alta.localeCompare(x.alta));
}

/** Cuántos móviles/navegadores tienen avisos activos, por tipo. */
export async function contarAvisos(): Promise<{ total: number; iphone: number; android: number; web: number }> {
  const claves = ((await redis('HKEYS', CLAVE)) as string[] | null) ?? [];
  const iphone = claves.filter((k) => k.startsWith('apns:')).length;
  const android = claves.filter((k) => k.startsWith('fcm:')).length;
  return { total: claves.length, iphone, android, web: claves.length - iphone - android };
}

export async function borrarCorreo(correo: string) {
  await redis('HDEL', CLAVE_REGISTROS, correo);
  await borrarPeticionesDe(correo).catch(() => undefined);
}

// ── «¿Qué vas a pedir?» (petición de Nerea, 09-12-2026) ──
// Lista VOLUNTARIA por convocatoria y especialidad: número de orden + plazas que piensa pedir. Sin nombres ni correos:
// cada entrada se guarda con una huella del correo (una sola por cuenta, y se borra con la cuenta) y caduca a los 21 días.
const DIAS_PETICIONES = 21;
export interface Peticion {
  orden: number;
  comprobado: boolean; // número leído de SIPRI dentro de la app (no escrito a mano)
  plazas: number[]; // ids de DetallePlaza, en orden de preferencia (vacío si no va a pedir)
  fecha: string;
  /** Convocado que no va a pedir plazas (Nerea, 10-12-2026): no participa o se declara activo no disponible. */
  estado?: 'no-participa' | 'no-disponible';
}
interface PeticionGuardada extends Peticion { t: string } // t = huella del código secreto del dispositivo
const huellaCorta = (t: string) => createHash('sha256').update(`bolsasur-peticiones:${t}`).digest('hex').slice(0, 24);
const clavePeticiones = (conv: string, puesto: string) => `bolsasur:peticiones:${conv}:${puesto}`;
const claveDe = (correo: string) => `bolsasur:peticiones-de:${huellaCorta(correo)}`;

export async function leerPeticiones(conv: string, puesto: string): Promise<Peticion[]> {
  const plano = ((await redis('HGETALL', clavePeticiones(conv, puesto))) as string[] | null) ?? [];
  const res: Peticion[] = [];
  for (let i = 1; i < plano.length; i += 2) {
    try {
      const { orden, comprobado, plazas, fecha, estado } = JSON.parse(plano[i]) as PeticionGuardada;
      res.push({ orden, comprobado, plazas, fecha, ...(estado ? { estado } : {}) });
    } catch {
      /* dañada */
    }
  }
  return res.sort((a, b) => a.orden - b.orden);
}

/** Guarda o cambia la petición de esta cuenta. 'otro-dispositivo' si ya la publicó con otro código secreto. */
export async function guardarPeticion(conv: string, puesto: string, correo: string, secreto: string, p: Peticion): Promise<'ok' | 'otro-dispositivo'> {
  const clave = clavePeticiones(conv, puesto);
  const campo = huellaCorta(correo);
  const t = huellaCorta(secreto);
  const previa = (await redis('HGET', clave, campo)) as string | null;
  if (previa) {
    try {
      if ((JSON.parse(previa) as PeticionGuardada).t !== t) return 'otro-dispositivo';
    } catch {
      /* dañada: se reemplaza */
    }
  }
  const guardada: PeticionGuardada = { ...p, t };
  await redis('HSET', clave, campo, JSON.stringify(guardada));
  await redis('EXPIRE', clave, String(DIAS_PETICIONES * 86400));
  await redis('SADD', claveDe(correo), clave);
  await redis('EXPIRE', claveDe(correo), String(DIAS_PETICIONES * 86400));
  return 'ok';
}

/** Quita la petición de esta cuenta. false si el código secreto no es el del móvil que la publicó. */
export async function borrarPeticion(conv: string, puesto: string, correo: string, secreto: string): Promise<boolean> {
  const clave = clavePeticiones(conv, puesto);
  const campo = huellaCorta(correo);
  const previa = (await redis('HGET', clave, campo)) as string | null;
  if (!previa) return true;
  try {
    if ((JSON.parse(previa) as PeticionGuardada).t !== huellaCorta(secreto)) return false;
  } catch {
    /* dañada: se borra */
  }
  await redis('HDEL', clave, campo);
  return true;
}

/** Al borrar la cuenta se borran también todas sus peticiones. */
async function borrarPeticionesDe(correo: string) {
  const claves = ((await redis('SMEMBERS', claveDe(correo))) as string[] | null) ?? [];
  const campo = huellaCorta(correo);
  for (const k of claves) await redis('HDEL', k, campo);
  await redis('DEL', claveDe(correo));
}
/** Al publicarse la adjudicación se borran todas las peticiones de esa convocatoria (ya es oficial quién se lleva cada plaza). */
export async function borrarPeticionesDeConvocatoria(conv: string): Promise<number> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(conv)) return 0;
  let cursor = '0', borradas = 0;
  do {
    const [sig, claves] = (await redis('SCAN', cursor, 'MATCH', `${clavePeticiones(conv, '*')}`, 'COUNT', '200')) as [string, string[]];
    cursor = sig;
    if (claves.length) borradas += Number(await redis('DEL', ...claves)) || 0;
  } while (cursor !== '0');
  return borradas;
}
export async function totalRegistros(): Promise<number> {
  return Number(await redis('HLEN', CLAVE_REGISTROS)) || 0;
}

// ── Cifras de las tiendas (descargas, visualizaciones, reseñas) que deja el resumen diario cada mañana ──
// Solo cifras agregadas de Apple y Google, nunca datos de personas. Las lee el panel privado /admin.
const CLAVE_TIENDAS = 'bolsasur:tiendas';
export async function guardarTiendas(datos: unknown) {
  await redis('SET', CLAVE_TIENDAS, JSON.stringify({ ...(datos as object), guardado: new Date().toISOString() }));
}
export async function leerTiendas(): Promise<unknown> {
  const v = (await redis('GET', CLAVE_TIENDAS)) as string | null;
  try {
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
}

// ── Clics en los enlaces para redes (www.bolsasur.es/android?de=instagram…) ──
// Solo un número por día y por sitio (sin IP, sin cookies, sin nada de la persona). Se guardan 400 días.
export const ORIGENES_ENLACE = ['instagram', 'whatsapp', 'facebook', 'telegram', 'tiktok', 'otro'] as const;
const diaMadrid = (d = new Date()) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
export async function contarClic(origen: string) {
  const clave = `bolsasur:clics:${diaMadrid()}`;
  await redis('HINCRBY', clave, origen, '1');
  await redis('EXPIRE', clave, String(400 * 86400));
}
/** Clics de los últimos `dias` días: { 'AAAA-MM-DD': { instagram: 3, … } }. */
export async function leerClics(dias = 14): Promise<Record<string, Record<string, number>>> {
  const r: Record<string, Record<string, number>> = {};
  for (let i = 0; i < dias; i++) {
    const dia = diaMadrid(new Date(Date.now() - i * 864e5));
    const v = (await redis('HGETALL', `bolsasur:clics:${dia}`)) as string[] | null;
    if (!v?.length) continue;
    r[dia] = {};
    for (let k = 0; k < v.length; k += 2) r[dia][v[k]] = Number(v[k + 1]) || 0;
  }
  return r;
}
