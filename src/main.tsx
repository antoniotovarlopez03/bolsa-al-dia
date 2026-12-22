import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './estilos.css';
import { iniciarDiagnostico, mostrarCajaDiagnostico, paso } from './diag';

// Visitas de la web con Vercel Web Analytics (sin cookies ni datos personales). Solo en el navegador:
// dentro de las apps de iPhone y Android no se carga (así no cambian sus fichas de privacidad).
if (!(window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() && location.hostname.endsWith('bolsasur.es')) {
  const w = window as unknown as { va?: (...a: unknown[]) => void; vaq?: unknown[] };
  w.va = w.va || ((...a: unknown[]) => { (w.vaq = w.vaq || []).push(a); });
  const sc = document.createElement('script');
  sc.defer = true;
  sc.src = '/_vercel/insights/script.js';
  document.head.append(sc);
}

const pasosAnteriores = iniciarDiagnostico();
paso('arranque');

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

class Escudo extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    paso(`ESCUDO ${error.message}`);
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
    // Como mucho una recarga por minuto: nunca puede entrar en bucle.
    if (Date.now() - Number(localStorage.getItem(CLAVE_RECARGA) ?? 0) < 60_000) return false;
    localStorage.setItem(CLAVE_RECARGA, String(Date.now()));
  } catch {
    return false;
  }
  location.reload();
  return true;
}

// Versión nueva publicada: la app de Android (y la web instalada) guardan la anterior con el service worker y
// seguían enseñándola hasta abrirla dos veces (Nerea, 22-12-2026). Ahora se busca versión nueva al abrir y al
// volver a la app; cuando el service worker nuevo toma el control, se recarga una vez sola.
if ('serviceWorker' in navigator) {
  const habiaControl = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (habiaControl) recargarPorVersion();
  });
  const buscarVersion = () => navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => undefined);
  buscarVersion();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') buscarVersion();
  });
}

// La app se carga después de poner los avisos, para que también se vean los fallos al cargarla.
Promise.all([import('./App'), import('./componentes/AvisoCookies')])
  .then(([{ default: App }, { AvisoCookies }]) => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <Escudo>
          <App />
          <AvisoCookies />
        </Escudo>
      </StrictMode>,
    );
    paso('app pintada');
    if (pasosAnteriores) mostrarCajaDiagnostico(pasosAnteriores);
  })
  .catch((e: Error) => {
    if (/module script|dynamically imported|Failed to fetch|Load failed/i.test(e.message) && recargarPorVersion()) return;
    mostrarError(`Carga: ${e.message}\n${e.stack ?? ''}`);
  });
