// POST /api/registro   → registra el correo (obligatorio para usar Bolsa Sur). Cuerpo: { correo, acepta: true, plataforma }
// DELETE /api/registro → borra el correo (botón «Borrar mi registro»). Cuerpo: { correo }
// GET /api/registro    → solo el número total de registros (sin correos), para que Antonio vea cuántos hay.
import { borrarCorreo, correoValido, json, registrarCorreo, registroConfigurado, totalRegistros } from './_comun.js';

export async function GET() {
  if (!registroConfigurado) return json({ total: 0 });
  try {
    return json({ total: await totalRegistros() });
  } catch {
    return json({ error: 'No disponible' }, 500);
  }
}

export async function POST(req: Request) {
  if (!registroConfigurado) return json({ error: 'Registro no disponible' }, 503);
  let b: any;
  try {
    b = await req.json();
  } catch {
    return json({ error: 'Petición no válida' }, 400);
  }
  const correo = String(b?.correo ?? '').trim().toLowerCase();
  if (!correoValido(correo)) return json({ error: 'Correo no válido' }, 400);
  if (b?.acepta !== true) return json({ error: 'Hay que aceptar la política de privacidad' }, 400);
  const plataforma = ['ios', 'android', 'web'].includes(b?.plataforma) ? b.plataforma : 'web';
  try {
    await registrarCorreo(correo, plataforma);
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: 'No se pudo guardar' }, 500);
  }
}

export async function DELETE(req: Request) {
  if (!registroConfigurado) return json({ ok: true });
  try {
    const { correo } = await req.json();
    const c = String(correo ?? '').trim().toLowerCase();
    if (correoValido(c)) await borrarCorreo(c);
    return json({ ok: true });
  } catch {
    return json({ error: 'No se pudo borrar' }, 500);
  }
}
