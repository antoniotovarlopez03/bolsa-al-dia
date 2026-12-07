// «Instala Bolsa Sur en tu móvil» (Android, hasta que salga en Google Play): botón «Instalar» con la ventana
// oficial de Chrome o, si no la ofrece, los 3 pasos. Solo en la web, en Android y si aún no está instalada.
import { useEffect, useState } from 'react';
import { esAppNativa } from '../nativo';
import { Icono } from './Iconos';

interface EventoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

// Android/Chrome lanza este evento muy pronto: se guarda al cargar el módulo.
let eventoInstalar: EventoInstalar | null = null;
const avisos = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    eventoInstalar = e as EventoInstalar;
    avisos.forEach((f) => f());
  });
  window.addEventListener('appinstalled', () => {
    eventoInstalar = null;
    avisos.forEach((f) => f());
  });
}

const CLAVE = 'bolsa-al-dia:instalar-oculto';
const esAndroid = () => /Android/i.test(navigator.userAgent);
const instalada = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

function leerOculto() {
  try {
    return localStorage.getItem(CLAVE) === '1';
  } catch {
    return false;
  }
}

/** compacta: en la bienvenida (sin botón de ocultar). */
export function InstalarApp({ compacta = false }: { compacta?: boolean }) {
  const [, refrescar] = useState(0);
  const [oculto, setOculto] = useState(leerOculto);

  useEffect(() => {
    const f = () => refrescar((n) => n + 1);
    avisos.add(f);
    return () => {
      avisos.delete(f);
    };
  }, []);

  // Solo en Android desde el navegador (petición de Antonio, 07-12-2026). iPhone ya va a la App Store.
  if (esAppNativa() || instalada() || !esAndroid() || (!compacta && oculto)) return null;

  const ocultar = () => {
    try {
      localStorage.setItem(CLAVE, '1');
    } catch {
      /* modo privado */
    }
    setOculto(true);
  };

  const instalarAhora = async () => {
    if (!eventoInstalar) return;
    await eventoInstalar.prompt();
    await eventoInstalar.userChoice.catch(() => null);
    eventoInstalar = null;
    refrescar((n) => n + 1);
  };

  return (
    <section className="tarjeta tarjeta-aviso-activar instalar-app" aria-labelledby="t-instalar">
      <h2 id="t-instalar"><Icono nombre="descargar" tam={20} /> Instala Bolsa Sur en tu móvil</h2>
      <p>Tenla como una app más en tu pantalla de inicio. <strong>Próximamente en Google Play.</strong></p>
      {eventoInstalar ? (
        <button className="boton principal" onClick={instalarAhora}>
          <Icono nombre="descargar" tam={20} /> Instalar Bolsa Sur
        </button>
      ) : (
        <ol className="lista-pasos">
          <li>Abre esta página en <strong>Chrome</strong>.</li>
          <li>Pulsa el menú <strong>⋮</strong> (arriba a la derecha).</li>
          <li>Elige <strong>«Instalar aplicación»</strong> o <strong>«Añadir a pantalla de inicio»</strong>.</li>
        </ol>
      )}
      {!compacta && (
        <button className="boton" onClick={ocultar}>
          Ahora no
        </button>
      )}
    </section>
  );
}
