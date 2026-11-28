// Envía un aviso escrito a mano a todos los suscritos (web y app). Lo usa el botón «Aviso manual» de GitHub.
// No lee SIPRI. Uso: TITULO="…" TEXTO="…" AVISOS_URL=… AVISOS_SECRET=… node robot/aviso-manual.mjs
const { TITULO, TEXTO, AVISOS_URL, AVISOS_SECRET } = process.env;
if (!TITULO || !TEXTO) throw new Error('Faltan TITULO o TEXTO');
if (!AVISOS_URL || !AVISOS_SECRET) throw new Error('Faltan AVISOS_URL o AVISOS_SECRET');
const r = await fetch(AVISOS_URL, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-avisos-secreto': AVISOS_SECRET },
  body: JSON.stringify({ eventos: [{ tipo: 'manual', titulo: TITULO, cuerpo: TEXTO }] }),
  signal: AbortSignal.timeout(60000),
});
console.log(`Avisos: ${r.status} ${await r.text()}`);
if (!r.ok) process.exit(1);
