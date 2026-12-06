// Medición de uso como en Repasa FP (petición de Antonio, 06-12-2026): Google Tag Manager (→ Google Analytics 4)
// y Microsoft Clarity, en la web y dentro de las apps (que cargan www.bolsasur.es).
// NADA se carga hasta que la persona pulsa «Aceptar» en el aviso de cookies. Sin publicidad: ad_storage siempre denegado.
// Vercel Web Analytics (sin cookies) sigue aparte, en src/main.tsx.

export const GTM_ID = 'GTM-T82WT8SK'; // GTM-XXXXXXX (contenedor «www.bolsasur.es»)
export const CLARITY_ID = 'zozl4lcqfw'; // ID del proyecto «Bolsa Sur» en clarity.microsoft.com
export const CLAVE_COOKIES = 'bolsasur:cookies'; // 'si' | 'no'
export const EVENTO_COOKIES = 'bolsasur:cookies-abrir';

type Ventana = Window & { dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void; clarity?: ((...a: unknown[]) => void) & { q?: unknown[] } };

const enDominio = () => /(^|\.)bolsasur\.es$/.test(location.hostname);

export function eleccionCookies(): 'si' | 'no' | null {
  try {
    const v = localStorage.getItem(CLAVE_COOKIES);
    return v === 'si' || v === 'no' ? v : null;
  } catch {
    return null;
  }
}

let cargado = false;
/** Carga GTM (con consentimiento de analítica concedido y publicidad denegada) y Clarity. Solo tras aceptar. */
export function cargarMedicion() {
  if (cargado || !enDominio()) return;
  cargado = true;
  const w = window as Ventana;
  if (GTM_ID) {
    w.dataLayer = w.dataLayer || [];
    w.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      w.dataLayer!.push(arguments);
    };
    w.gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
    document.head.appendChild(s);
  }
  if (CLARITY_ID && !w.clarity) {
    const c = function (...a: unknown[]) {
      (c.q = c.q || []).push(a);
    } as ((...a: unknown[]) => void) & { q?: unknown[] };
    w.clarity = c;
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.clarity.ms/tag/${CLARITY_ID}`;
    document.head.appendChild(s);
  }
}

export function guardarEleccion(acepta: boolean) {
  try {
    localStorage.setItem(CLAVE_COOKIES, acepta ? 'si' : 'no');
  } catch {
    /* sin almacenamiento */
  }
  if (acepta) cargarMedicion();
  // Si rechaza después de haber aceptado, se recarga para que no quede nada cargado.
  else if (cargado) location.reload();
}

export const abrirPreferenciasCookies = () => window.dispatchEvent(new Event(EVENTO_COOKIES));
