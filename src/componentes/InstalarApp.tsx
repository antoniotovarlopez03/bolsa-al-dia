// «Descarga Bolsa Sur» con las insignias oficiales de App Store y Google Play (petición de Antonio, 21-12-2026).
// Siempre visible en la portada de la web (27-12-2026); dentro de la app no hace falta.
import { esAppNativa } from '../nativo';
import { Icono } from './Iconos';
import { InsigniasTiendas } from './Tiendas';

export function InstalarApp() {
  if (esAppNativa()) return null;

  return (
    <section className="tarjeta tarjeta-aviso-activar instalar-app" aria-labelledby="t-instalar">
      <h2 id="t-instalar"><Icono nombre="descargar" tam={20} /> Descarga Bolsa Sur en tu móvil</h2>
      <p>Gratis en App Store (iPhone) y Google Play (Android).</p>
      <InsigniasTiendas />
    </section>
  );
}
