// Aviso de cookies (como en Repasa FP): aparece hasta que la persona elige; se puede volver a abrir desde «Más».
import { useEffect, useState } from 'react';
import { CLARITY_ID, EVENTO_COOKIES, GTM_ID, cargarMedicion, eleccionCookies, guardarEleccion } from '../medicion';

export function AvisoCookies() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!GTM_ID && !CLARITY_ID) return; // sin medición configurada no hay nada que preguntar
    const e = eleccionCookies();
    if (e === 'si') cargarMedicion();
    else if (e === null) setVisible(true);
    const abrir = () => setVisible(true);
    window.addEventListener(EVENTO_COOKIES, abrir);
    return () => window.removeEventListener(EVENTO_COOKIES, abrir);
  }, []);

  if (!visible) return null;
  const elegir = (acepta: boolean) => {
    guardarEleccion(acepta);
    setVisible(false);
  };
  return (
    <div role="dialog" aria-label="Cookies" className="aviso-cookies">
      <p>
        Usamos cookies de Google Analytics y Microsoft Clarity para saber cómo se usa Bolsa Sur y mejorarla. No hay publicidad
        y nunca se guardan tus números de bolsa. Solo se activan si aceptas.{' '}
        <a href="/privacidad.html#cookies" target="_blank" rel="noopener noreferrer">Más información</a>
      </p>
      <div className="botones">
        <button className="boton" onClick={() => elegir(false)}>Rechazar</button>
        <button className="boton" onClick={() => elegir(true)}>Aceptar</button>
      </div>
    </div>
  );
}
