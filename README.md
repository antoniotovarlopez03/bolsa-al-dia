# Bolsa Sur

App gratuita para que el profesorado interino de Andalucía siga sus bolsas de trabajo y las convocatorias diarias de SIPRI desde el móvil.

**Web:** [www.bolsasur.es](https://www.bolsasur.es) · **iPhone:** [App Store](https://apps.apple.com/es/app/bolsa-sur/id6840082105) · **Android:** [Google Play](https://play.google.com/store/apps/details?id=es.bolsasur.app)

> Herramienta independiente y **no oficial**. No está vinculada a la Junta de Andalucía. Usa solo información pública de SIPRI y nunca pide usuario, contraseña, NIF ni certificados de SIPRI.

<p>
  <img src="docs/capturas/escritorio.webp" alt="Bolsa Sur en escritorio" width="560">
  <img src="docs/capturas/movil-mis-bolsas.webp" alt="Pantalla Mis bolsas en el móvil" width="200">
  <img src="docs/capturas/movil-sipri.webp" alt="Convocatorias de SIPRI en el móvil" width="200">
</p>

## Qué hace

El problema: las convocatorias de SIPRI salen varias veces por semana en páginas pensadas para escritorio, y saber si te toca o cuánto avanza tu bolsa obliga a entrar y comparar números a mano.

- **Robot de datos públicos**: lee las convocatorias, plazas, adjudicaciones y plazas no cubiertas de SIPRI y las convierte en JSON con cifras (nunca nombres de personas).
- **Mis bolsas**: el docente apunta su número de orden y la app le dice si su tramo ha sido convocado, con evolución e histórico por especialidad y provincia.
- **Plazas en lista y en mapa**: centro, localidad, tipo de plaza y ubicación (Leaflet), con filtro por especialidad y provincia.
- **Avisos**: notificaciones cuando sale una convocatoria que afecta a tus bolsas (Web Push en navegador y push nativo en iPhone y Android).
- **Funciona sin conexión**: los últimos datos quedan guardados en el dispositivo.

## Cómo está hecho

| Parte | Tecnología |
| --- | --- |
| Interfaz | React 18 + TypeScript + Vite, PWA con `vite-plugin-pwa` (instalable y offline) |
| Apps nativas | Capacitor 7 (iOS y Android) sobre el mismo código; compilación y firma en Codemagic |
| Robot | Node.js en GitHub Actions (`robot/`), programado de lunes a viernes |
| API | Funciones serverless en Vercel (`api/`): registro, suscripción a avisos y envío |
| Datos de usuario | Upstash Redis (cuentas y suscripciones a avisos) |
| Avisos | Web Push (VAPID), APNs (iPhone) y FCM (Android) |
| Despliegue | Vercel, se publica con cada commit de `main` |
| Pruebas | `node:test` sobre el procesado del robot y el histórico |

Decisiones técnicas:

- **Lista blanca de campos en el robot**: los listados oficiales incluyen nombres; el procesado (`robot/procesar.mjs`, funciones puras con pruebas) solo copia los campos permitidos, así que los datos personales no llegan nunca a disco.
- **Datos como ficheros estáticos**: el robot genera JSON en `public/datos/` y la app los sirve desde la CDN; no hay base de datos para la información pública, lo que mantiene el coste en cero.
- **Respeto a la fuente**: pocas lecturas, solo en las franjas en que SIPRI publica, y sin tocar las rutas que su `robots.txt` excluye.
- **Una base de código, tres plataformas**: la misma app React se publica como web, en App Store y en Google Play con Capacitor.
- **Privacidad por diseño**: los números de bolsa del docente se guardan solo en su dispositivo; la cuenta guarda el correo y una huella `scrypt` de la contraseña, con opción de borrar la cuenta.

## Estructura

```
src/          app React: pantallas/, componentes/, datos/, sipri/
api/          funciones serverless de Vercel (registro, avisos)
robot/        lector de SIPRI, procesado y pruebas
public/datos/ JSON generados por el robot (cifras, sin nombres)
.github/      tareas programadas del robot
android/ ios/ proyectos nativos de Capacitor
scripts/      iconos, capturas de tienda y utilidades
docs/         análisis inicial, avisos, app de iPhone, fichas de tiendas
```

## Ejecutar en local

```bash
npm install
npm run dev          # app en http://localhost:5173 con los datos de public/datos/
npm run build        # comprueba tipos y genera dist/
npm run test:robot   # pruebas del procesado de SIPRI
```

`npm run robot` hace peticiones reales a SIPRI: úsalo solo cuando haga falta.

Las funciones de `api/` y los avisos necesitan estas variables de entorno (solo nombres): `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `APNS_KEY`, `APNS_KEY_ID`, `APNS_TEAM_ID`, `FCM_SERVICE_ACCOUNT`, `AVISOS_SECRET`, `ADMIN_CLAVE`.

---

Hecho por Antonio Tovar · AT Desarrollo Web — [www.atdesarrolloweb.es](https://www.atdesarrolloweb.es)
