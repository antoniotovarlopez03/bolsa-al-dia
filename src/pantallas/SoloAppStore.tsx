// En iPhone/iPad, la web no se usa: hay que descargar la app de App Store (decisión de Antonio, 01-12-2026).
// Dentro de la app de iPhone (Capacitor) esta pantalla no sale.
import { BarraSuperior } from '../componentes/Comunes';
import { esAppNativa } from '../nativo';

export const ENLACE_APP_STORE = 'https://apps.apple.com/es/app/bolsa-sur/id6840082105';

// DESACTIVADO (01-12-2026): la app de App Store se cierra al abrir en algunos iPhone. Volver a true cuando se arregle.
const OBLIGAR_APP_STORE = false as boolean;

export const debeUsarAppStore = () => {
  if (!OBLIGAR_APP_STORE || esAppNativa()) return false;
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
};

export default function SoloAppStore() {
  return (
    <div className="app bienvenida">
      <BarraSuperior />
      <main className="contenido">
        <section>
          <p className="sello-gratis">100 % GRATUITA · sin anuncios · sin pagos</p>
          <h1>Descarga Bolsa Sur en tu iPhone</h1>
          <p className="grande">En iPhone y iPad, Bolsa Sur se usa desde su app. Descárgala gratis en App Store.</p>
          <a className="boton-app-store" href={ENLACE_APP_STORE} aria-label="Descárgalo en el App Store">
            <svg viewBox="0 0 384 512" width="30" height="36" aria-hidden="true" fill="currentColor">
              <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
            </svg>
            <span>
              <small>Descárgalo en el</small>
              App Store
            </span>
          </a>
          <p className="nota">Si ya la tienes, ábrela desde la pantalla de inicio de tu iPhone.</p>
        </section>
      </main>
    </div>
  );
}
