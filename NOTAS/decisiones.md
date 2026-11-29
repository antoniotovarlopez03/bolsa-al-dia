# Decisiones

- 2026-11-24 — Arquitectura sin servidor ni cuentas: PWA estática + robot en GitHub Actions + datos del usuario solo en el móvil (coste 0 € y menos riesgo RGPD).
- 2026-11-24 — Antonio aprueba: Cloudflare Pages + código público en GitHub + avisos por Telegram.
- 2026-11-24 — Gráficas en SVG propio (sin librería) y localStorage en vez de IndexedDB en v0.1: menos dependencias; perfil < 1 MB.
- 2026-11-24 — Antonio elige repo **público** (sabiendo que se ve su usuario) y publicar en **Vercel** (como sus otras webs) en vez de Cloudflare.
- 2026-11-24 — Antonio pide verde Junta y nada de emojis: iconos SVG propios. Para no parecer web oficial: "no oficial" visible y sin escudo ni logotipo de la Junta.
- 2026-11-27 — App de tiendas (decidido con la clienta): localizador guardado SOLO en el móvil (llavero); al abrir la app se conecta a SIPRI y actualiza orden, situación y provincias (el número cambia en cualquier momento, no solo con adjudicaciones). SIN avisos de "has subido/bajado un puesto" (salud mental) y sin trabajo en segundo plano. Avisos solo de convocatoria, adjudicación y notas de SIPRI. Sin servidor que guarde contraseñas.
- 2026-11-27 — Nuevo nombre: Bolsa Sur. Logo «Lista de clase». Notificaciones con el mismo sistema que Repasa FP.
- 2026-11-26 — Sin colaborar con Radar Docente (decisión de Antonio): el histórico se construye desde la fuente oficial (`/sipri/normativa/historico`, ~477 convocatorias desde 2018), nunca copiando su web.
- 2026-11-26 — Prioridad del cliente: app personal, que se actualice y notifique → app nativa (Antonio ya tiene cuentas Apple y Google) con acceso a SIPRI dentro de la app; credenciales solo en el móvil.
- 2026-11-24 — Fuente principal del robot: `POST /sipri/convocados/buscar` (JSON con `orden` por bolsa). El campo `apellidoNombreNif` se descarta al leer.
- 2026-11-24 — No guardar nombres/NIF de los listados de SIPRI; solo cifras agregadas.
- 28-11-2026: Excepción al coste 0 €: Antonio compra bolsasur.es (≈8,50 €/año) para correo y tiendas. Play bajo «AT Desarrollo Web»; App Store con su cuenta individual (como Repasa).
- 2026-11-29 — Actualización automática al abrir la app (aprobada por Antonio y la clienta): NIF + localizador guardados cifrados SOLO en el llavero del móvil (@aparajita/capacitor-secure-storage, whenUnlockedThisDeviceOnly, sin iCloud), nunca en servidor; se escriben en el formulario oficial de SIPRI en un navegador interno oculto. Como mucho una lectura cada 30 min. Solo localizador (IdEA y certificado, más adelante si hace falta).
- 2026-11-29 — Registro OBLIGATORIO con correo para entrar (decisión de Antonio): solo correo + consentimiento, sin contraseña; guardado en Upstash (hash bolsasur:registros); GET /api/registro da solo el total. «Borrar mi registro» en Más (exigencia de Apple/Google). Cambia la regla «sin cuentas» del proyecto.
- 2026-11-29 — Cuenta con correo Y CONTRASEÑA (cambio de Antonio sobre el registro solo con correo): huella scrypt con sal, freno de 10 intentos/hora, «Cerrar sesión» y «Borrar mi cuenta» (pide contraseña). Recuperar contraseña: de momento escribiendo a hola@bolsasur.es (falta servicio de correo). Apple pedirá cuenta de prueba.
- 2026-11-29 — En iPhone, la entrada automática en SIPRI al abrir la app (navegador oculto, hidden=yes) BLOQUEABA la pantalla: desactivada (AUTO_AL_ABRIR=false en App.tsx). «Actualizar ahora» usa navegador visible con «Cerrar». Las peticiones a la propia web no pasan por CapacitorHttp.
