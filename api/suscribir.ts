// POST /api/suscribir   → guarda o actualiza la suscripción a avisos de este navegador.
// DELETE /api/suscribir → la borra (el usuario desactiva los avisos).
// GET /api/suscribir    → dice si los avisos están disponibles (sin datos personales).
import { PROVINCIAS, TIPOS, apnsConfigurado, avisosConfigurados, fcmConfigurado, motivoFcm, borrarSuscripcion, esCodigo, guardarSuscripcion, json } from './_comun.js';

export function GET() {
  return json({ disponible: avisosConfigurados, clavePublica: process.env.VAPID_PUBLIC_KEY ?? null, apns: apnsConfigurado, fcm: fcmConfigurado, fcmEstado: motivoFcm() });
}

export async function POST(req: Request) {
  let b: any;
  try {
    b = await req.json();
  } catch {
    return json({ error: 'Petición no válida' }, 400);
  }
  const filtros = {
    puestos: (Array.isArray(b?.puestos) ? b.puestos : []).filter(esCodigo).slice(0, 20),
    provincias: (Array.isArray(b?.provincias) ? b.provincias : []).filter((p: unknown) => PROVINCIAS.includes(p as string)),
    tipos: (Array.isArray(b?.tipos) ? b.tipos : TIPOS).filter((t: unknown) => TIPOS.includes(t as string)),
  };
  // App de Android: token de Firebase
  if (b?.fcm !== undefined) {
    if (!fcmConfigurado) return json({ error: 'Avisos de Android no configurados todavía' }, 503);
    if (typeof b.fcm !== 'string' || !/^[\w:.-]{50,400}$/.test(b.fcm)) return json({ error: 'Token no válido' }, 400);
    try {
      await guardarSuscripcion({ endpoint: `fcm:${b.fcm}`, p256dh: '', auth: '', fcm: b.fcm, ...filtros });
      return json({ ok: true });
    } catch (e) {
      console.error(e);
      return json({ error: 'No se pudo guardar' }, 500);
    }
  }
  // App de iPhone: token de Apple (hexadecimal)
  if (b?.apns !== undefined) {
    if (!apnsConfigurado) return json({ error: 'Avisos de la app no configurados todavía' }, 503);
    if (typeof b.apns !== 'string' || !/^[0-9a-f]{64,200}$/i.test(b.apns)) return json({ error: 'Token no válido' }, 400);
    try {
      await guardarSuscripcion({ endpoint: `apns:${b.apns}`, p256dh: '', auth: '', apns: b.apns, ...filtros });
      return json({ ok: true });
    } catch (e) {
      console.error(e);
      return json({ error: 'No se pudo guardar' }, 500);
    }
  }
  if (!avisosConfigurados) return json({ error: 'Avisos no configurados todavía' }, 503);
  const s = b?.suscripcion;
  const endpoint = s?.endpoint;
  if (typeof endpoint !== 'string' || !/^https:\/\/[^\s]{10,800}$/.test(endpoint) || !s?.keys?.p256dh || !s?.keys?.auth)
    return json({ error: 'Suscripción no válida' }, 400);

  const fila = {
    endpoint,
    p256dh: String(s.keys.p256dh).slice(0, 200),
    auth: String(s.keys.auth).slice(0, 100),
    ...filtros,
  };
  try {
    await guardarSuscripcion(fila);
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: 'No se pudo guardar' }, 500);
  }
}

export async function DELETE(req: Request) {
  if (!avisosConfigurados && !apnsConfigurado && !fcmConfigurado) return json({ ok: true });
  try {
    const { endpoint, apns, fcm } = await req.json();
    if (typeof fcm === 'string' && /^[\w:.-]{50,400}$/.test(fcm)) await borrarSuscripcion(`fcm:${fcm}`);
    if (typeof endpoint === 'string') await borrarSuscripcion(endpoint);
    if (typeof apns === 'string' && /^[0-9a-f]{64,200}$/i.test(apns)) await borrarSuscripcion(`apns:${apns}`);
    return json({ ok: true });
  } catch {
    return json({ error: 'No se pudo borrar' }, 500);
  }
}
