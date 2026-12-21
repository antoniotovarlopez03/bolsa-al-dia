// En iPhone/iPad, la web no se usa: hay que descargar la app de App Store (decisión de Antonio, 01-12-2026).
// Dentro de la app de iPhone (Capacitor) esta pantalla no sale.
import { BarraSuperior } from '../componentes/Comunes';
import { ENLACE_APP_STORE, InsigniaAppStore } from '../componentes/Tiendas';
import { esAppNativa } from '../nativo';

export { ENLACE_APP_STORE };

// Reactivado el 02-12-2026 con la 1.1.1 (arreglo del cierre en iOS 27).
const OBLIGAR_APP_STORE = true as boolean;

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
          <InsigniaAppStore />
          <p className="nota">Si ya la tienes, ábrela desde la pantalla de inicio de tu iPhone.</p>
        </section>
      </main>
    </div>
  );
}
