// En iPhone/iPad, la web no se usa: hay que descargar la app de App Store (decisión de Antonio, 01-12-2026).
// Dentro de la app de iPhone (Capacitor) esta pantalla no sale.
import { BarraSuperior } from '../componentes/Comunes';
import { esAppNativa } from '../nativo';

export const ENLACE_APP_STORE = 'https://apps.apple.com/es/app/bolsa-sur/id6840082105';

export const debeUsarAppStore = () => {
  if (esAppNativa()) return false;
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
          <a className="boton principal" href={ENLACE_APP_STORE}>
            Descargar en App Store
          </a>
          <p className="nota">Si ya la tienes, ábrela desde la pantalla de inicio de tu iPhone.</p>
        </section>
      </main>
    </div>
  );
}
