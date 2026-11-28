import type { CapacitorConfig } from '@capacitor/cli';

/* App de iPhone/Android de Bolsa Sur. Desde la versión 1.0 (3) CARGA LAS PANTALLAS EN DIRECTO de
   https://www.bolsasur.es: los cambios de la web llegan a la app sin compilar ni pasar por Apple.
   Lo nativo va en la app: navegador interno de SIPRI («Actualizar desde SIPRI», lee los números en
   el móvil) y avisos de Apple (Push). Sin conexión se muestra sin-conexion.html (incluido en la app). */
const config: CapacitorConfig = {
  appId: 'es.bolsasur.app',
  appName: 'Bolsa Sur',
  webDir: 'dist',
  server: {
    url: 'https://www.bolsasur.es',
    errorPath: 'sin-conexion.html',
  },
  ios: {
    contentInset: 'automatic',
    backgroundColor: '#f4f6f4',
  },
  plugins: {
    PushNotifications: { presentationOptions: ['banner', 'sound', 'list'] },
    // Las peticiones de la app (datos de Vercel) salen por el sistema nativo: sin problemas de CORS.
    CapacitorHttp: { enabled: true },
  },
};

export default config;
