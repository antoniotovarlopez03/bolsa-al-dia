// Insignias oficiales de App Store y Google Play (petición de Antonio, 21-12-2026).
// La app solo se descarga desde las tiendas: en el móvil, la web lleva a la tienda que toca.
export const ENLACE_APP_STORE = 'https://apps.apple.com/es/app/bolsa-sur/id6840082105';
export const ENLACE_GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=es.bolsasur.app';
/** En Android abre directamente la app de Google Play (si no puede, la página web de Play). */
export const INTENT_GOOGLE_PLAY = `intent://details?id=es.bolsasur.app#Intent;scheme=market;package=com.android.vending;S.browser_fallback_url=${encodeURIComponent(ENLACE_GOOGLE_PLAY)};end`;

export const esAndroid = () => /Android/i.test(navigator.userAgent);

export function InsigniaAppStore() {
  return (
    <a className="insignia-tienda" href={ENLACE_APP_STORE} target="_blank" rel="noopener noreferrer">
      <img src="/insignias/app-store.svg" alt="Descárgalo en el App Store" width={150} height={50} />
    </a>
  );
}

export function InsigniaGooglePlay() {
  return (
    <a className="insignia-tienda insignia-play" href={esAndroid() ? INTENT_GOOGLE_PLAY : ENLACE_GOOGLE_PLAY} target="_blank" rel="noopener noreferrer">
      <img src="/insignias/google-play.png" alt="Disponible en Google Play" width={168} height={65} />
    </a>
  );
}

/** Las dos insignias; en Android va primero la de Google Play. */
export function InsigniasTiendas() {
  const android = esAndroid();
  return (
    <div className="insignias-tiendas">
      {android && <InsigniaGooglePlay />}
      <InsigniaAppStore />
      {!android && <InsigniaGooglePlay />}
    </div>
  );
}
