// Actualización AUTOMÁTICA desde SIPRI (solo app de iPhone/Android, decisión de la clienta 27-11 y 29-11-2026).
// · El NIF y el localizador se guardan CIFRADOS solo en este móvil (llavero del iPhone / Keystore de Android).
//   Nunca se envían a ningún servidor de Bolsa Sur: solo se escriben en el formulario oficial de SIPRI.
// · Al abrir la app: navegador interno OCULTO → acceso con localizador → «Situación provisional en bolsa»
//   → «Situación tiempo real en bolsa» → se leen los números en el móvil y se cierra.
import { Capacitor } from '@capacitor/core';
import { SecureStorage, KeychainAccess } from '@aparajita/capacitor-secure-storage';
import { EXTRACTOR, leerConsulta, sinBolsaActiva, type BolsaLeida } from './leer';

const CLAVE = 'bolsasur-acceso-sipri';
const URL_LOCALIZADOR = 'https://sipri.juntadeandalucia.es/sipri/acceso/localizador';
const ESPERA_MAX_MS = 45000;

export interface Acceso {
  nif: string;
  localizador: string;
}

export type ResultadoAuto = BolsaLeida[] | 'trabajando' | 'credenciales' | 'sin-respuesta';

/** El complemento del llavero solo existe desde la versión 1.0 (4) de la app. */
export const automaticoDisponible = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('SecureStorage');

export async function guardarAcceso(a: Acceso) {
  try {
    await SecureStorage.setSynchronize(false); // no se copia a iCloud
  } catch {
    /* si no se puede cambiar, se guarda igualmente en este dispositivo */
  }
  try {
    await SecureStorage.set(CLAVE, JSON.stringify(a), false, false, KeychainAccess.whenUnlockedThisDeviceOnly);
  } catch {
    // Segundo intento con las opciones por defecto del llavero
    await SecureStorage.setItem(CLAVE, JSON.stringify(a));
  }
}

export async function leerAcceso(): Promise<Acceso | null> {
  if (!automaticoDisponible()) return null;
  try {
    const v = (await SecureStorage.get(CLAVE, false, false).catch(() => null)) ?? (await SecureStorage.getItem(CLAVE).catch(() => null));
    return typeof v === 'string' ? (JSON.parse(v) as Acceso) : null;
  } catch {
    return null;
  }
}

export async function borrarAcceso() {
  try {
    await SecureStorage.remove(CLAVE, false).catch(() => SecureStorage.removeItem(CLAVE));
  } catch {
    /* no había nada */
  }
}

interface Navegador {
  executeScript(d: { code: string }, cb: (r: unknown[]) => void): void;
  addEventListener(evento: 'exit' | 'loadstop' | 'loaderror', cb: () => void): void;
  close(): void;
}

const ejecutar = (nav: Navegador, code: string) =>
  new Promise<string>((ok) => nav.executeScript({ code }, (r) => ok(String(r?.[0] ?? ''))));

const textoDe = (s: string) => JSON.stringify(s);

/** Busca en la página un enlace cuyo texto cumpla el patrón y devuelve su dirección (o ''). */
const BUSCAR_ENLACE = (patron: string) => `(function(){
  var re=new RegExp(${textoDe(patron)},'i');
  var a=[].slice.call(document.querySelectorAll('a[href]')).find(function(x){
    var h=x.getAttribute('href')||''; return h && h!=='#' && h.indexOf('javascript')!==0 && re.test(x.textContent||'');
  });
  return a ? a.href : '';
})()`;

/** Entra en SIPRI con el localizador guardado y lee los números. Se ve el navegador (con «Cerrar»):
 *  oculto (hidden=yes) bloqueaba la pantalla del iPhone. */
export function actualizarAutomatico(acceso: Acceso): Promise<ResultadoAuto> {
  return new Promise((resolver) => {
    const c = (window as unknown as { cordova?: { InAppBrowser?: { open: (u: string, t: string, o: string) => Navegador } } }).cordova;
    const nav = c?.InAppBrowser?.open(URL_LOCALIZADOR, '_blank', 'location=no,toolbar=yes,toolbarposition=top,closebuttoncaption=Cerrar,toolbarcolor=#007a33,closebuttoncolor=#ffffff');
    if (!nav) return resolver('sin-respuesta');

    let fase: 'login' | 'enviado' | 'provisional' | 'real' = 'login';
    let terminado = false;
    let leidas: BolsaLeida[] = [];
    const fin = (r: ResultadoAuto) => {
      if (terminado) return;
      terminado = true;
      clearTimeout(reloj);
      try {
        nav.close();
      } catch {
        /* ya cerrado */
      }
      resolver(r);
    };
    const reloj = window.setTimeout(() => fin(leidas.length ? leidas : 'sin-respuesta'), ESPERA_MAX_MS);

    const leerPagina = async () => {
      const { tokens } = JSON.parse((await ejecutar(nav, EXTRACTOR)) || '{}') as { tokens?: string[] };
      return tokens ?? [];
    };
    const ir = async (patron: string) => {
      const url = await ejecutar(nav, BUSCAR_ENLACE(patron));
      if (url) await ejecutar(nav, `location.href=${textoDe(url)};'ok'`);
      return Boolean(url);
    };

    nav.addEventListener('loaderror', () => fin('sin-respuesta'));
    nav.addEventListener('exit', () => fin(leidas.length ? leidas : 'sin-respuesta'));
    nav.addEventListener('loadstop', async () => {
      if (terminado) return;
      try {
        const enLogin = (await ejecutar(nav, `(location.href.indexOf('acceso/localizador')>=0 && !!document.getElementById('nif'))+''`)) === 'true';
        if (fase === 'login' && enLogin) {
          fase = 'enviado';
          await ejecutar(
            nav,
            `(function(){document.getElementById('nif').value=${textoDe(acceso.nif)};document.getElementById('localizador').value=${textoDe(acceso.localizador)};
              var b=document.querySelector('button[name=boton]')||document.querySelector('form button[type=submit]');b.click();return 'ok';})()`,
          );
          return;
        }
        if (fase === 'enviado') {
          if (enLogin) return fin('credenciales'); // SIPRI ha vuelto a pedir los datos: NIF o localizador incorrectos
          fase = 'provisional';
          if (await ir('situaci[oó]n provisional')) return;
        }
        if (fase === 'provisional') {
          const tokens = await leerPagina();
          leidas = leerConsulta(tokens);
          if (!leidas.length && sinBolsaActiva(tokens)) return fin('trabajando');
          fase = 'real';
          if (await ir('tiempo real')) return;
          return fin(leidas.length ? leidas : 'sin-respuesta');
        }
        if (fase === 'real') {
          const reales = leerConsulta(await leerPagina());
          for (const r of reales) {
            const b = leidas.find((x) => x.puesto === r.puesto);
            if (b) b.situacionTiempoReal = r.situacionTiempoReal ?? b.situacionTiempoReal;
            else leidas.push(r);
          }
          return fin(leidas.length ? leidas : 'sin-respuesta');
        }
      } catch {
        /* página a medio cargar: se espera al siguiente loadstop */
      }
    });
  });
}
