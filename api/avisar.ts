// POST /api/avisar — lo llama SOLO el robot cuando detecta novedades en SIPRI.
// Protegido con un secreto compartido (variable AVISOS_SECRET en Vercel y en GitHub).
// Envía a cada suscripción un único aviso con lo que le interesa (sus especialidades y provincias).
import {
  apnsConfigurado, avisosConfigurados, borrarPeticionesDeConvocatoria, borrarSuscripcion, registroConfigurado, configurarWebPush, enviarApns, enviarFcm, fcmConfigurado, json, todasLasSuscripciones, type Suscripcion,
} from './_comun.js';

interface FilaPlazas { puesto: string; provincia: string; plazas: number }
type Evento =
  | { tipo: 'convocatoria'; fecha: string; plazas: FilaPlazas[]; convocados: Record<string, number> }
  | { tipo: 'adjudicacion'; fecha: string; adjudicados: FilaPlazas[] }
  | { tipo: 'nota'; titulo: string }
  | { tipo: 'manual'; titulo: string; cuerpo: string }; // aviso escrito a mano (pruebas, comunicados): a todos

const fecha = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const POR_LOTE = 50;

/** Construye el aviso para una suscripción, o null si no le interesa nada. */
export function componerAviso(s: Suscripcion, eventos: Evento[]) {
  const partes: string[] = [];
  let titulo = '';
  for (const e of eventos) {
    if (e.tipo === 'manual') return { titulo: String(e.titulo).slice(0, 80), cuerpo: String(e.cuerpo).slice(0, 300), url: '/' };
    if (e.tipo === 'convocatoria' && s.tipos.includes('convocatoria')) {
      const mias = e.plazas.filter((f) => s.puestos.includes(f.puesto) && (!s.provincias.length || s.provincias.includes(f.provincia)));
      const n = mias.reduce((a, f) => a + f.plazas, 0);
      titulo ||= `Ya está la convocatoria del ${fecha(e.fecha)}`;
      partes.push(n ? `${n} ${n === 1 ? 'plaza' : 'plazas'} de tus especialidades en tus provincias.` : 'Sin plazas de tus especialidades en tus provincias.');
      const conv = s.puestos.reduce((a, p) => a + (e.convocados[p] ?? 0), 0);
      if (conv) partes.push(`${conv} personas convocadas de tus bolsas: mira si está tu número.`);
    }
    if (e.tipo === 'adjudicacion' && s.tipos.includes('adjudicacion')) {
      const mias = e.adjudicados.filter((f) => s.puestos.includes(f.puesto) && (!s.provincias.length || s.provincias.includes(f.provincia)));
      const n = mias.reduce((a, f) => a + f.plazas, 0);
      titulo ||= `Ya está la adjudicación del ${fecha(e.fecha)}`;
      partes.push(`${n} ${n === 1 ? 'plaza adjudicada' : 'plazas adjudicadas'} de tus especialidades. Actualiza tu situación en Mis bolsas.`);
    }
    if (e.tipo === 'nota' && s.tipos.includes('notas')) {
      titulo ||= 'Nuevo aviso de SIPRI';
      const t = e.titulo.replace(/^NOTA INFORMATIVA[.:]?\s*/i, '').toLowerCase().replace(/^./, (c) => c.toUpperCase());
      partes.push(`Aviso de SIPRI: ${t.replace(/\.$/, '')}.`);
    }
  }
  if (!partes.length) return null;
  return { titulo, cuerpo: partes.join(' '), url: '/' };
}

export async function POST(req: Request) {
  if (!process.env.AVISOS_SECRET || req.headers.get('x-avisos-secreto') !== process.env.AVISOS_SECRET)
    return json({ error: 'No autorizado' }, 401);
  const { eventos } = (await req.json()) as { eventos: Evento[] };
  if (!Array.isArray(eventos) || !eventos.length) return json({ enviados: 0 });

  // Salió la adjudicación: se borran las listas de «Posible adjudicación» de esa convocatoria (petición de Nerea, 10-12-2026).
  if (registroConfigurado)
    for (const e of eventos)
      if (e.tipo === 'adjudicacion') await borrarPeticionesDeConvocatoria(e.fecha).catch((err) => console.error('Borrar peticiones', err));

  if (!avisosConfigurados && !apnsConfigurado && !fcmConfigurado) return json({ error: 'Avisos no configurados' }, 503);

  const todas = await todasLasSuscripciones();
  let enviados = 0;
  const caducadas: string[] = [];

  // App de iPhone (avisos de Apple)
  const deApp = todas.filter((s) => s.apns);
  if (apnsConfigurado && deApp.length) {
    const envios = deApp.flatMap((s) => {
      const aviso = componerAviso(s, eventos);
      return aviso ? [{ token: s.apns!, aviso }] : [];
    });
    const r = await enviarApns(envios);
    enviados += r.enviados;
    caducadas.push(...r.caducados.map((t) => `apns:${t}`));
  }

  // App de Android (Firebase)
  const deAndroid = todas.filter((s) => s.fcm);
  if (fcmConfigurado && deAndroid.length) {
    const envios = deAndroid.flatMap((s) => {
      const aviso = componerAviso(s, eventos);
      return aviso ? [{ token: s.fcm!, aviso }] : [];
    });
    try {
      const r = await enviarFcm(envios);
      enviados += r.enviados;
      caducadas.push(...r.caducados.map((t) => `fcm:${t}`));
    } catch (e) {
      console.error(e);
    }
  }

  // Navegadores (avisos web)
  const subs = todas.filter((s) => !s.apns && !s.fcm);
  const webpush = avisosConfigurados ? configurarWebPush() : null;
  for (let i = 0; webpush && i < subs.length; i += POR_LOTE) {
    await Promise.allSettled(
      subs.slice(i, i + POR_LOTE).map(async (s) => {
        const aviso = componerAviso(s, eventos);
        if (!aviso) return;
        try {
          await webpush!.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(aviso), { TTL: 6 * 3600 });
          enviados++;
        } catch (e: any) {
          if (e?.statusCode === 404 || e?.statusCode === 410) caducadas.push(s.endpoint); // el navegador ya no la usa
        }
      }),
    );
  }
  for (const ep of caducadas) await borrarSuscripcion(ep).catch(() => {});
  return json({ suscripciones: todas.length, app: deApp.length, android: deAndroid.length, enviados, caducadas: caducadas.length });
}
