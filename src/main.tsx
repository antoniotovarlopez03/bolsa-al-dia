import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './estilos.css';

// Si algo falla al arrancar, se muestra el error en pantalla en lugar de dejarla en blanco
// (así se puede diagnosticar desde una captura del móvil).
function mostrarError(texto: string) {
  const raiz = document.getElementById('root');
  if (!raiz || raiz.dataset.error) return;
  raiz.dataset.error = '1';
  raiz.innerHTML = '';
  const caja = document.createElement('div');
  caja.style.cssText = 'padding:24px;font-family:system-ui,sans-serif;color:#1d2a22';
  caja.innerHTML = '<h2>Bolsa Sur no ha podido arrancar</h2><p>Haz una captura de esta pantalla y envíasela al desarrollador.</p>';
  const pre = document.createElement('pre');
  pre.style.cssText = 'white-space:pre-wrap;font-size:12px;background:#f3f3f3;padding:10px;border-radius:8px';
  pre.textContent = texto.slice(0, 1500);
  const boton = document.createElement('button');
  boton.textContent = 'Reintentar';
  boton.style.cssText = 'margin-top:12px;padding:10px 18px;border-radius:10px;border:0;background:#007a33;color:#fff;font-weight:600';
  boton.onclick = () => location.reload();
  caja.append(pre, boton);
  raiz.append(caja);
}
window.addEventListener('error', (e) => mostrarError(`${e.message}\n${e.filename}:${e.lineno}\n${e.error?.stack ?? ''}`));
window.addEventListener('unhandledrejection', (e) => {
  const r = e.reason as { message?: string; stack?: string } | undefined;
  // Solo si la app aún no ha pintado nada (fallos de arranque); después se ignoran.
  if (!document.getElementById('root')?.children.length) mostrarError(`Promesa: ${r?.message ?? String(e.reason)}\n${r?.stack ?? ''}`);
});

// Cuando llega una versión nueva de la web, se recarga una vez para usarla ya, pero SOLO en los primeros
// segundos tras abrir (antes de que la persona empiece a usarla); si no, se usará al volver a abrir.
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
  let recargada = false;
  const abierta = Date.now();
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (recargada || Date.now() - abierta > 4000) return;
    recargada = true;
    location.reload();
  });
}

// En la app de iPhone/Android, Capacitor manda TODAS las peticiones por el sistema nativo (CapacitorHttp).
// Las de nuestra propia web (datos, /api) van mejor por el navegador normal: respetan el límite de tiempo
// y no se quedan colgadas. Las de otros sitios siguen por el sistema nativo (sin problemas de CORS).
{
  const w = window as unknown as { CapacitorWebFetch?: typeof fetch };
  const fetchWeb = w.CapacitorWebFetch;
  if (fetchWeb) {
    const fetchNativo = window.fetch.bind(window);
    window.fetch = (entrada: RequestInfo | URL, opciones?: RequestInit) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      const mismaWeb = new URL(url, location.href).origin === location.origin;
      return mismaWeb ? fetchWeb(entrada, opciones) : fetchNativo(entrada, opciones);
    };
  }
}

class Escudo extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    mostrarError(`${error.message}\n${error.stack ?? ''}`);
  }
  render() {
    return this.state.error ? null : this.props.children;
  }
}

// Si el móvil tenía guardada la página de una versión anterior, sus archivos ya no existen tras publicar
// otra: se recarga una vez sola (en vez de mostrar «Importing a module script failed»).
const CLAVE_RECARGA = 'bolsa-al-dia:recarga-version';
function recargarPorVersion(): boolean {
  try {
    if (sessionStorage.getItem(CLAVE_RECARGA)) return false;
    sessionStorage.setItem(CLAVE_RECARGA, '1');
  } catch {
    return false;
  }
  location.reload();
  return true;
}
window.addEventListener('vite:preloadError', (e) => {
  if (recargarPorVersion()) e.preventDefault();
});

// La app se carga después de poner los avisos, para que también se vean los fallos al cargarla.
import('./App')
  .then(({ default: App }) => {
    try {
      sessionStorage.removeItem(CLAVE_RECARGA);
    } catch {
      /* nada */
    }
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <Escudo>
          <App />
        </Escudo>
      </StrictMode>,
    );
  })
  .catch((e: Error) => {
    if (/module script|dynamically imported|Failed to fetch|Load failed/i.test(e.message) && recargarPorVersion()) return;
    mostrarError(`Carga: ${e.message}\n${e.stack ?? ''}`);
  });
