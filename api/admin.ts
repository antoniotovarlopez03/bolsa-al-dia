// POST /api/admin { clave } → lista privada de cuentas (correo, fecha de alta, plataforma) y avisos activos.
// Solo para Antonio: la clave es ADMIN_CLAVE (variable de Vercel, mínimo 12 caracteres). Sin ella, no hay datos.
// Como mucho 10 intentos fallidos por hora. Nunca devuelve contraseñas ni huellas.
import {
  adminConfigurado, anotarFallo, claveAdminCorrecta, contarAvisos, demasiadosIntentos, guardarTiendas, json, leerTiendas,
  listarCuentas, registroConfigurado,
} from './_comun.js';

const INTENTOS = '#admin'; // no puede coincidir con un correo

// PUT /api/admin (cabecera x-avisos-secreto) → el resumen diario guarda las cifras de las tiendas para el panel.
export async function PUT(req: Request) {
  if (!process.env.AVISOS_SECRET || req.headers.get('x-avisos-secreto') !== process.env.AVISOS_SECRET) return json({ error: 'No autorizado' }, 401);
  if (!registroConfigurado) return json({ error: 'No configurado' }, 503);
  try {
    await guardarTiendas(await req.json());
    return json({ ok: true });
  } catch {
    return json({ error: 'No se pudo guardar' }, 500);
  }
}

export async function POST(req: Request) {
  if (!adminConfigurado || !registroConfigurado) return json({ error: 'Administración no configurada' }, 503);
  let clave: unknown;
  try {
    clave = ((await req.json()) as { clave?: unknown })?.clave;
  } catch {
    return json({ error: 'Petición no válida' }, 400);
  }
  try {
    if (await demasiadosIntentos(INTENTOS)) return json({ error: 'Demasiados intentos. Prueba dentro de una hora.' }, 429);
    if (!claveAdminCorrecta(clave)) {
      await anotarFallo(INTENTOS);
      return json({ error: 'Clave incorrecta' }, 401);
    }
    const [cuentas, avisos, tiendas] = await Promise.all([listarCuentas(), contarAvisos(), leerTiendas().catch(() => null)]);
    return json({ cuentas, avisos, tiendas });
  } catch (e) {
    console.error(e);
    return json({ error: 'No disponible' }, 500);
  }
}
