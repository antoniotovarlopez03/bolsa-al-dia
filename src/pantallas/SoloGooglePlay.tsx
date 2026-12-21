// En Android, Bolsa Sur se usa desde la app de Google Play (petición de Antonio, 21-12-2026).
// Quien la tenía instalada desde la web (pantalla de inicio) va directo a Google Play al abrirla.
// Dentro de la app de Android (Capacitor) esta pantalla no sale.
import { useEffect } from 'react';
import { BarraSuperior } from '../componentes/Comunes';
import { esAndroid, INTENT_GOOGLE_PLAY, InsigniaGooglePlay } from '../componentes/Tiendas';
import { esAppNativa } from '../nativo';

export const debeUsarGooglePlay = () => !esAppNativa() && esAndroid();
const instaladaDesdeWeb = () => window.matchMedia?.('(display-mode: standalone)').matches === true;

export default function SoloGooglePlay() {
  useEffect(() => {
    if (instaladaDesdeWeb()) window.location.href = INTENT_GOOGLE_PLAY;
  }, []);

  return (
    <div className="app bienvenida">
      <BarraSuperior />
      <main className="contenido">
        <section>
          <p className="sello-gratis">100 % GRATUITA · sin anuncios · sin pagos</p>
          <h1>Descarga Bolsa Sur en Google Play</h1>
          <p className="grande">En Android, Bolsa Sur se usa desde su app. Descárgala gratis en Google Play.</p>
          <InsigniaGooglePlay />
          <p className="nota">
            Si la tenías instalada desde la web, bórrala de la pantalla de inicio y usa la de Google Play. Entra con tu mismo correo y
            pulsa «Actualizar desde SIPRI» para recuperar tus números.
          </p>
        </section>
      </main>
    </div>
  );
}
