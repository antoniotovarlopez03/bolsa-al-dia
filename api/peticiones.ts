// «¿Qué vas a pedir?» (petición de Nerea, 09-12-2026): lista voluntaria y sin nombres por convocatoria y especialidad.
// Solo se acepta si el número de orden está entre los convocados de esa convocatoria.
// GET    /api/peticiones?conv=AAAA-MM-DD&puesto=00590006            → [{ orden, comprobado, plazas, fecha }] ordenadas por número
// POST   /api/peticiones { conv, puesto, correo, secreto, orden, comprobado, plazas | estado } → publica o cambia la de esta cuenta
// DELETE /api/peticiones { conv, puesto, correo, secreto }             → la quita
// El correo solo sirve para que haya una entrada por cuenta: se guarda su huella, nunca el correo.
import { borrarPeticion, correoValido, guardarPeticion, json, leerCuenta, leerPeticiones, registroConfigurado } from './_comun.js';

const convValida = (c: unknown): c is string => typeof c === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c);
const puestoValido = (p: unknown): p is string => typeof p === 'string' && /^[0-9A-Z]{8}$/.test(p);
const secretoValido = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{32,64}$/.test(s);

// Solo pueden compartir los convocados (Nerea, 09-12-2026): se mira el número en los convocados que publica el robot
// (public/datos/and/convocatorias/AAAA-MM-DD.json). Igual que baseDe() de src/utilidades.ts: las variantes sin bolsa
// propia (ZT…, etc.) van con su especialidad «00…»; las bilingües (1x…) tienen bolsa propia.
const MISMA_BOLSA: Record<string, string> = { '00597060': '00597036', '00597061': '00597037', '00597027': '00597034' };
const baseDe = (p: string) => {
  const b = /^[0-9A-Z]{2}59/.test(p) && !p.startsWith('00') && !/^1d/.test(p) ? '00' + p.slice(2) : p;
  return MISMA_BOLSA[b] ?? b;
};
type Convocados = Record<string, { ordenMin: number | null; ordenMax: number | null; ordenes?: number[] }>;
async function estaConvocado(req: Request, conv: string, puesto: string, orden: number): Promise<boolean | null> {
  try {
    const r = await fetch(new URL(`/datos/and/convocatorias/${conv}.json`, req.url));
    if (!r.ok) return null;
    const d = (await r.json()) as { secciones?: { convocados?: { porPuesto?: Convocados } } };
    const porPuesto = d.secciones?.convocados?.porPuesto;
    if (!porPuesto) return null;
    return Object.entries(porPuesto)
      .filter(([p]) => baseDe(p) === baseDe(puesto))
      .some(([, f]) => (f.ordenes ? f.ordenes.includes(orden) : f.ordenMin != null && f.ordenMax != null && orden >= f.ordenMin && orden <= f.ordenMax));
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  if (!registroConfigurado) return json([]);
  const u = new URL(req.url);
  const conv = u.searchParams.get('conv');
  const puesto = u.searchParams.get('puesto');
  if (!convValida(conv) || !puestoValido(puesto)) return json({ error: 'Petición no válida' }, 400);
  try {
    return json(await leerPeticiones(conv, puesto));
  } catch {
    return json({ error: 'No disponible' }, 500);
  }
}

async function leer(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const b = await req.json();
    return b && typeof b === 'object' ? (b as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  if (!registroConfigurado) return json({ error: 'No disponible' }, 503);
  const b = await leer(req);
  const correo = String(b?.correo ?? '').trim().toLowerCase();
  if (!b || !convValida(b.conv) || !puestoValido(b.puesto) || !secretoValido(b.secreto) || !correoValido(correo)) return json({ error: 'Petición no válida' }, 400);
  const orden = Number(b.orden);
  if (!Number.isInteger(orden) || orden < 1 || orden > 99999) return json({ error: 'Número de orden no válido.' }, 400);
  // Convocado que no va a pedir: «No participo» o «Me declaro activo no disponible» (Nerea, 10-12-2026), sin plazas.
  const estado = b.estado === 'no-participa' || b.estado === 'no-disponible' ? b.estado : undefined;
  const plazas = estado ? [] : Array.isArray(b.plazas) ? [...new Set(b.plazas.map(Number))] : [];
  if (!estado && !plazas.length || plazas.length > 40 || plazas.some((x) => !Number.isInteger(x) || x < 0 || x > 1e7)) return json({ error: 'Elige entre 1 y 40 plazas.' }, 400);
  try {
    if (!(await leerCuenta(correo))) return json({ error: 'Entra con tu cuenta para publicar.' }, 401);
    const convocado = await estaConvocado(req, b.conv, b.puesto, orden);
    if (convocado === null) return json({ error: 'Aún no se puede comprobar quién está convocado. Inténtalo más tarde.' }, 409);
    if (!convocado) return json({ error: 'Tu número no está entre los convocados de esta convocatoria: solo puedes guardar tu lista para ti.' }, 403);
    const r = await guardarPeticion(b.conv, b.puesto, correo, b.secreto, { orden, comprobado: b.comprobado === true, plazas, fecha: new Date().toISOString(), ...(estado ? { estado } : {}) });
    if (r === 'otro-dispositivo') return json({ error: 'Ya la publicaste desde otro móvil. Cámbiala o quítala desde allí.' }, 409);
    return json({ ok: true });
  } catch {
    return json({ error: 'No se ha podido publicar. Inténtalo de nuevo.' }, 500);
  }
}

export async function DELETE(req: Request) {
  if (!registroConfigurado) return json({ ok: true });
  const b = await leer(req);
  const correo = String(b?.correo ?? '').trim().toLowerCase();
  if (!b || !convValida(b.conv) || !puestoValido(b.puesto) || !secretoValido(b.secreto) || !correoValido(correo)) return json({ error: 'Petición no válida' }, 400);
  try {
    if (!(await borrarPeticion(b.conv, b.puesto, correo, b.secreto))) return json({ error: 'Solo se puede quitar desde el móvil que la publicó.' }, 403);
    return json({ ok: true });
  } catch {
    return json({ error: 'No se ha podido quitar.' }, 500);
  }
}
