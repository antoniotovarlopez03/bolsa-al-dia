// «Descarga Bolsa Sur» con las insignias oficiales de App Store y Google Play (petición de Antonio, 21-12-2026).
// Solo en la web (ordenador): en el móvil la web ya lleva a la tienda, y dentro de la app no hace falta.
import { useState } from 'react';
import { esAppNativa } from '../nativo';
import { Icono } from './Iconos';
import { InsigniasTiendas } from './Tiendas';

const CLAVE = 'bolsa-al-dia:instalar-oculto';

function leerOculto() {
  try {
    return localStorage.getItem(CLAVE) === '1';
  } catch {
    return false;
  }
}

/** compacta: en la bienvenida (sin botón de ocultar). */
export function InstalarApp({ compacta = false }: { compacta?: boolean }) {
  const [oculto, setOculto] = useState(leerOculto);
  if (esAppNativa() || (!compacta && oculto)) return null;

  const ocultar = () => {
    try {
      localStorage.setItem(CLAVE, '1');
    } catch {
      /* modo privado */
    }
    setOculto(true);
  };

  return (
    <section className="tarjeta tarjeta-aviso-activar instalar-app" aria-labelledby="t-instalar">
      <h2 id="t-instalar"><Icono nombre="descargar" tam={20} /> Descarga Bolsa Sur en tu móvil</h2>
      <p>Gratis en App Store (iPhone) y Google Play (Android).</p>
      <InsigniasTiendas />
      {!compacta && (
        <button className="boton" onClick={ocultar}>
          Ahora no
        </button>
      )}
    </section>
  );
}
