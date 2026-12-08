// Enlace para redes: www.bolsasur.es/android?de=instagram (vercel.json lo envía aquí).
// 1) Enseña la vista previa «Instala Bolsa Sur en tu Android» a WhatsApp, Instagram, Facebook…
// 2) Si es una persona (no el robot que genera la vista previa), suma 1 clic a ese sitio (sin datos de la persona).
// 3) Lleva al momento a la web, donde está el botón «Instalar».
import { ORIGENES_ENLACE, contarClic, registroConfigurado } from './_comun.js';

const ROBOT = /bot|crawl|spider|facebookexternalhit|facebot|whatsapp|instagram.*preview|telegram|twitterbot|slack|discord|linkedin|skype|preview|embedly|pinterest|vkshare|googleother|headless/i;

const PAGINA = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Instala Bolsa Sur en tu Android</title>
  <meta name="description" content="Gratis y sin anuncios. Toca para instalar Bolsa Sur en tu móvil Android. Pronto en Google Play." />
  <meta name="robots" content="noindex" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Bolsa Sur" />
  <meta property="og:locale" content="es_ES" />
  <meta property="og:url" content="https://www.bolsasur.es/android" />
  <meta property="og:title" content="¿Tienes Android? Instala Bolsa Sur en tu móvil" />
  <meta property="og:description" content="Gratis y sin anuncios. Toca aquí para instalarla. Pronto en Google Play." />
  <meta property="og:image" content="https://www.bolsasur.es/compartir-android.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta http-equiv="refresh" content="0; url=/" />
  <script>location.replace('/');</script>
</head>
<body style="font-family:system-ui,sans-serif;text-align:center;padding:40px"><p><a href="/">Abrir Bolsa Sur</a></p></body>
</html>`;

export async function GET(req: Request) {
  const de = (new URL(req.url).searchParams.get('de') ?? '').toLowerCase();
  const origen = (ORIGENES_ENLACE as readonly string[]).includes(de) ? de : 'otro';
  const ua = req.headers.get('user-agent') ?? '';
  if (registroConfigurado && ua && !ROBOT.test(ua)) await contarClic(origen).catch(() => {});
  return new Response(PAGINA, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
