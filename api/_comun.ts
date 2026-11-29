// Utilidades compartidas por las funciones de Vercel (carpeta /api).
// Las claves se leen de las variables de entorno de Vercel; nunca están en el código.
// Las suscripciones se guardan en Upstash Redis (plan gratuito, conectado desde Vercel → Storage).
import webpush from 'web-push';
import { connect } from 'node:http2';
import { createPrivateKey, randomBytes, scryptSync, sign, timingSafeEqual } from 'node:crypto';

export interface Suscripcion {
  endpoint: string; // web: dirección del navegador · app de iPhone: "apns:<token>"
  p256dh: string;
  auth: string;
  puestos: string[];
  provincias: string[];
  tipos: string[];
  apns?: string; // token del iPhone (avisos de Apple) si la suscripción es de la app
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

export async function borrarCorreo(correo: string) {
  await redis('HDEL', CLAVE_REGISTROS, correo);
}
export async function totalRegistros(): Promise<number> {
  return Number(await redis('HLEN', CLAVE_REGISTROS)) || 0;
}
