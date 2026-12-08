// Cuentas de Bolsa Sur (correo + contraseña, obligatorias para entrar).
// POST   /api/registro  { accion: 'alta', correo, contrasena, acepta: true, plataforma } → crea la cuenta
// POST   /api/registro  { accion: 'entrar', correo, contrasena }                         → comprueba los datos
// DELETE /api/registro  { correo, contrasena }                                           → borra la cuenta
// GET    /api/registro  → solo cifras (sin correos), para el resumen diario; pide la cabecera x-avisos-secreto.
import {
  anotarFallo, borrarCorreo, comprobarCuenta, contarAvisos, contrasenaValida, correoValido, crearCuenta, demasiadosIntentos, json,
  leerClics, listarCuentas, registroConfigurado, totalRegistros,
} from './_comun.js';

export async function GET(req: Request) {
  // Solo para el resumen diario: pide la misma clave que los avisos (AVISOS_SECRET), para que nadie gaste operaciones de la base de datos.
  if (!process.env.AVISOS_SECRET || req.headers.get('x-avisos-secreto') !== process.env.AVISOS_SECRET) return json({ error: 'No autorizado' }, 401);
  if (!registroConfigurado) return json({ total: 0 });
  try {
    // Solo cifras (nunca correos): cuentas por plataforma y móviles con avisos activos (para el resumen diario).
    const [cuentas, avisos, clics] = await Promise.all([listarCuentas(), contarAvisos(), leerClics(14).catch(() => ({}))]);
    const porPlataforma = { ios: 0, android: 0, web: 0 } as Record<string, number>;
    for (const c of cuentas) porPlataforma[c.plataforma in porPlataforma ? c.plataforma : 'web']++;
    // Altas de cada día (hora de España), para comparar en el resumen diario. Solo cifras.
    const diaMadrid = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
    const desde = diaMadrid(new Date(Date.now() - 14 * 864e5));
    const altasPorDia: Record<string, number> = {};
    for (const c of cuentas) {
      if (!c.alta) continue;
      const dia = diaMadrid(new Date(c.alta));
      if (dia >= desde) altasPorDia[dia] = (altasPorDia[dia] ?? 0) + 1;
    }
    return json({ total: await totalRegistros(), porPlataforma, avisos, altasPorDia, clics });
  } catch {
    return json({ error: 'No disponible' }, 500);
  }
}

async function leer(req: Request) {
  try {
    const b = (await req.json()) as { accion?: string; acepta?: unknown; plataforma?: unknown; correo?: unknown; contrasena?: unknown };
    return { accion: b?.accion, acepta: b?.acepta, plataforma: b?.plataforma, correo: String(b?.correo ?? '').trim().toLowerCase(), contrasena: b?.contrasena };
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  if (!registroConfigurado) return json({ error: 'Registro no disponible' }, 503);
  const b = await leer(req);
  if (!b) return json({ error: 'Petición no válida' }, 400);
  if (!correoValido(b.correo)) return json({ error: 'Escribe un correo válido.' }, 400);
  if (!contrasenaValida(b.contrasena)) return json({ error: 'La contraseña debe tener al menos 8 caracteres.' }, 400);
  try {
    if (b.accion === 'alta') {
      if (b.acepta !== true) return json({ error: 'Hay que aceptar la política de privacidad.' }, 400);
      const plataforma = ['ios', 'android', 'web'].includes(String(b.plataforma)) ? String(b.plataforma) : 'web';
      const creada = await crearCuenta(b.correo, b.contrasena, plataforma);
      if (!creada) return json({ error: 'Ese correo ya tiene cuenta. Pulsa «Ya tengo cuenta» para entrar.' }, 409);
      return json({ ok: true });
    }
    if (b.accion === 'entrar') {
      if (await demasiadosIntentos(b.correo)) return json({ error: 'Demasiados intentos. Espera una hora y vuelve a probar.' }, 429);
      if (await comprobarCuenta(b.correo, b.contrasena)) return json({ ok: true });
      await anotarFallo(b.correo);
      return json({ error: 'Correo o contraseña incorrectos.' }, 401);
    }
    return json({ error: 'Acción no válida' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: 'No se ha podido completar. Inténtalo de nuevo.' }, 500);
  }
}

export async function DELETE(req: Request) {
  if (!registroConfigurado) return json({ ok: true });
  const b = await leer(req);
  if (!b || !correoValido(b.correo) || !contrasenaValida(b.contrasena)) return json({ error: 'Datos no válidos' }, 400);
  try {
    if (await demasiadosIntentos(b.correo)) return json({ error: 'Demasiados intentos. Espera una hora.' }, 429);
    if (!(await comprobarCuenta(b.correo, b.contrasena))) {
      await anotarFallo(b.correo);
      return json({ error: 'Contraseña incorrecta.' }, 401);
    }
    await borrarCorreo(b.correo);
    return json({ ok: true });
  } catch {
    return json({ error: 'No se pudo borrar' }, 500);
  }
}
