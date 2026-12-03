// Ventana oficial de «Valora esta app» (estrellas) de Apple y Google, dentro de la app (petición de Nerea, 03-12-2026).
// Solo en la app nativa que ya lleva el plugin (1.2 o posterior): la web se carga en directo también en las
// apps antiguas, así que se comprueba que el plugin exista antes de llamarlo.
// Se pide en un buen momento: tras al menos 5 días distintos de uso y 3 días desde la primera vez,
// y como mucho una vez cada 4 meses. Además, Apple y Google deciden si la muestran (Apple, máx. 3 veces al año).
import { Capacitor } from '@capacitor/core';

const CLAVE = 'bolsasur:valorar';
const DIAS_USO = 5;
const DIAS_DESDE_INICIO = 3;
const ESPERA_ENTRE_PETICIONES = 120 * 864e5;

type Estado = { primera: number; dias: string[]; ultimaPeticion?: number };

function leer(): Estado {
  try {
    const e = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Estado | null;
    if (e && typeof e.primera === 'number' && Array.isArray(e.dias)) return e;
  } catch {
    /* sin almacenamiento */
  }
  return { primera: Date.now(), dias: [] };
}

function guardar(e: Estado) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(e));
  } catch {
    /* modo privado */
  }
}

/** Apunta que hoy se ha usado la app y, si toca, pide la valoración al cabo de unos segundos. */
export function apuntarUsoYQuizaValorar() {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('InAppReview')) return;
  const e = leer();
  const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
  if (!e.dias.includes(hoy)) e.dias = [...e.dias, hoy].slice(-10);
  const toca =
    e.dias.length >= DIAS_USO &&
    Date.now() - e.primera >= DIAS_DESDE_INICIO * 864e5 &&
    (!e.ultimaPeticion || Date.now() - e.ultimaPeticion >= ESPERA_ENTRE_PETICIONES);
  if (toca) e.ultimaPeticion = Date.now();
  guardar(e);
  if (!toca) return;
  // Unos segundos después de abrir, cuando ya ha visto sus datos (no nada más arrancar).
  setTimeout(() => {
    import('@capacitor-community/in-app-review')
      .then(({ InAppReview }) => InAppReview.requestReview())
      .catch(() => {});
  }, 8000);
}
