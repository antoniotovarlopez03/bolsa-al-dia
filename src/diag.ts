// Registro de diagnóstico (solo en este dispositivo): apunta los últimos pasos de la app. Si la app se
// reinicia sola (en el iPhone el motor web puede cerrarse), al volver a abrirla se enseñan esos pasos
// para que el docente mande una captura. No guarda datos personales: solo nombres de pasos y errores.
const CLAVE = 'bolsa-al-dia:diag';

interface Registro {
  inicio: number;
  cerrada: boolean;
  pasos: string[];
  latido?: number;
}

let actual: Registro = { inicio: Date.now(), cerrada: false, pasos: [] };

function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(actual));
  } catch {
    /* sin almacenamiento */
  }
}

export function paso(texto: string) {
  const s = Math.round((Date.now() - actual.inicio) / 100) / 10;
  actual.pasos.push(`${s}s ${texto}`.slice(0, 160));
  if (actual.pasos.length > 15) actual.pasos.shift();
  guardar();
}

/** Devuelve los pasos de la sesión anterior si terminó de golpe (sin cerrarse normalmente). */
export function iniciarDiagnostico(): string[] | null {
  let anterior: Registro | null = null;
  try {
    anterior = JSON.parse(localStorage.getItem(CLAVE) ?? 'null');
  } catch {
    anterior = null;
  }
  actual = { inicio: Date.now(), cerrada: false, pasos: [] };
  guardar();
  const marcarCerrada = () => {
    actual.cerrada = true;
    guardar();
  };
  const reabrir = () => {
    actual.cerrada = false;
    guardar();
  };
  // Latido cada segundo: dice hasta cuándo siguió viva la app.
  setInterval(() => {
    actual.latido = Math.round((Date.now() - actual.inicio) / 1000);
    guardar();
  }, 1000);
  window.addEventListener('pagehide', marcarCerrada);
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? marcarCerrada() : reabrir()));
  window.addEventListener('error', (e) => paso(`ERROR ${e.message}`));
  window.addEventListener('unhandledrejection', (e) => paso(`PROMESA ${(e.reason as Error)?.message ?? String(e.reason)}`));
  // Solo si murió en el primer minuto (fallo real al abrir). Si llevaba más tiempo, lo normal es que iOS la cerrara
  // estando en segundo plano o con el móvil bloqueado: no se avisa (salía la caja amarilla sin motivo, 01-12-2026).
  const murioPronto = (anterior?.latido ?? 0) < 60;
  return anterior && !anterior.cerrada && murioPronto && anterior.pasos.length ? [...anterior.pasos, `(siguió viva hasta ${anterior.latido ?? 0}s)`, navigator.userAgent.slice(0, 120)] : null;
}

/** Caja con los pasos de la sesión que terminó de golpe (se cierra con un toque). */
export function mostrarCajaDiagnostico(pasos: string[]) {
  const caja = document.createElement('div');
  caja.style.cssText =
    'position:fixed;left:8px;right:8px;bottom:90px;z-index:9999;background:#fff8d6;color:#1d2a22;border:1px solid #c9a400;border-radius:10px;padding:10px;font:12px/1.35 system-ui,sans-serif;max-height:45vh;overflow:auto;box-shadow:0 4px 16px rgba(0,0,0,.25)';
  const titulo = document.createElement('strong');
  titulo.textContent = 'La app se reinició sola. Haz una captura y envíasela al desarrollador (toca para cerrar):';
  const pre = document.createElement('pre');
  pre.style.cssText = 'white-space:pre-wrap;margin:6px 0 0;font-size:11px';
  pre.textContent = pasos.join('\n');
  caja.append(titulo, pre);
  caja.onclick = () => caja.remove();
  document.body.append(caja);
}
