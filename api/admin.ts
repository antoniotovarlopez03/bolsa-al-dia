// POST /api/admin { clave } → lista privada de cuentas (correo, fecha de alta, plataforma) y avisos activos.
// Solo para Antonio: la clave es ADMIN_CLAVE (variable de Vercel, mínimo 12 caracteres). Sin ella, no hay datos.
// Como mucho 10 intentos fallidos por hora. Nunca devuelve contraseñas ni huellas.
import {
  adminConfigurado, anotarFallo, claveAdminCorrecta, contarAvisos, demasiadosIntentos, json, listarCuentas,
  registroConfigurado,
} from './_comun.js';

const INTENTOS = '#admin'; // no puede coincidir con un correo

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
    const [cuentas, avisos] = await Promise.all([listarCuentas(), contarAvisos()]);
    return json({ cuentas, avisos });
  } catch (e) {
    console.error(e);
    return json({ error: 'No disponible' }, 500);
  }
}
