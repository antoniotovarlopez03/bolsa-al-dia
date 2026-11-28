// ¿Estamos dentro de la app de iPhone/Android (Capacitor) o en la web?
import { Capacitor } from '@capacitor/core';

export const esAppNativa = () => Capacitor.isNativePlatform();
export const esIOSNativa = () => Capacitor.getPlatform() === 'ios';

/** Las apps 1.0 (1) y (2) llevan la web dentro (capacitor://localhost) y piden los datos a la web
 *  publicada. Desde la 1.0 (3) la app carga www.bolsasur.es y los datos son de la misma dirección. */
export const BASE_DATOS = () => (esAppNativa() && !location.protocol.startsWith('http') ? 'https://bolsa-al-dia.vercel.app' : '');
