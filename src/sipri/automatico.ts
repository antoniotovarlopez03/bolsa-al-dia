// Actualización AUTOMÁTICA desde SIPRI (solo app de iPhone/Android, decisión de la clienta 27-11 y 29-11-2026).
// · El NIF y el localizador se guardan CIFRADOS solo en este móvil (llavero del iPhone / Keystore de Android).
//   Nunca se envían a ningún servidor de Bolsa Sur: solo se escriben en el formulario oficial de SIPRI.
// · Al abrir la app: navegador interno OCULTO → acceso con localizador → «Situación provisional en bolsa»
//   → «Situación tiempo real en bolsa» → se leen los números en el móvil y se cierra.
import { Capacitor } from '@capacitor/core';
import { SecureStoragePlugin } from 'capacitor-secure-storage-plugin';
import { EXTRACTOR, leerConsulta, sinBolsaActiva, type BolsaLeida } from './leer';

const CLAVE = 'bolsasur-acceso-sipri-v2';
const URL_LOCALIZADOR = 'https://sipri.juntadeandalucia.es/sipri/acceso/localizador';
const ESPERA_MAX_MS = 45000;

export interface Acceso {
  nif: string;
  localizador: string;
}

export type ResultadoAuto = BolsaLeida[] | 'trabajando' | 'credenciales' | 'sin-respuesta';

/** Complemento del llavero (capacitor-secure-storage-plugin) desde la versión 1.0 (7) de la app. El anterior
 *  (@aparajita) reiniciaba la app al leer en el iPhone (30-11-2026). Con versiones anteriores, no se ofrece. */
export const automaticoDisponible = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('SecureStoragePlugin');

export async function guardarAcceso(a: Acceso) {
  await SecureStoragePlugin.set({ key: CLAVE, value: JSON.stringify(a) });
}

export async function leerAcceso(): Promise<Acceso | null> {
  if (!automaticoDisponible()) return null;
  try {
    const { value } = await SecureStoragePlugin.get({ key: CLAVE });
    return value ? (JSON.parse(value) as Acceso) : null;
  } catch {
    return null; // no hay nada guardado
  }
}

export async function borrarAcceso() {
  try {
    await SecureStoragePlugin.remove({ key: CLAVE });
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

    // Se reconoce cada página por lo que muestra (no por el orden de los avisos de carga): el navegador del
    // iPhone avisa a veces dos veces de la misma página o da un «fallo de carga» al cambiar de página
    // (Nerea, 21-12-2026: había que pulsar «Actualizar ahora» 4 o 5 veces).
    let enviadoEn = 0;
    let objetivo: 'provisional' | 'real' = 'provisional';
    let yendoA = '';
    let noActivo = false;
    let terminado = false;
    let leidas: BolsaLeida[] = [];
    let relojFallo: number | undefined;
    const fin = (r: ResultadoAuto) => {
      if (terminado) return;
      terminado = true;
      clearTimeout(reloj);
      clearTimeout(relojFallo);
      try {
        nav.close();
      } catch {
        /* ya cerrado */
      }
      resolver(r);
    };
    const resultado = (): ResultadoAuto => (leidas.length ? leidas : noActivo ? 'trabajando' : 'sin-respuesta');
    const reloj = window.setTimeout(() => fin(resultado()), ESPERA_MAX_MS);
    const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

    const leerPagina = async () => {
      const { tokens } = JSON.parse((await ejecutar(nav, EXTRACTOR)) || '{}') as { tokens?: string[] };
      return tokens ?? [];
    };
    /** Busca el enlace (la página puede tardar en pintarlo) y va a él. */
    const ir = async (patron: string) => {
      for (let i = 0; i < 8 && !terminado; i++) {
        const url = await ejecutar(nav, BUSCAR_ENLACE(patron));
        if (url) {
          yendoA = patron;
          await ejecutar(nav, `location.href=${textoDe(url)};'ok'`);
          return true;
        }
        await esperar(500);
      }
      return false;
    };

    // Un fallo de carga suelto no corta la lectura: solo si no llega ninguna página en 12 s.
    nav.addEventListener('loaderror', () => {
      clearTimeout(relojFallo);
      relojFallo = window.setTimeout(() => fin(resultado()), 12000);
    });
    nav.addEventListener('exit', () => fin(resultado()));
    nav.addEventListener('loadstop', async () => {
      clearTimeout(relojFallo);
      if (terminado) return;
      try {
        const enLogin = (await ejecutar(nav, `(location.href.indexOf('acceso/localizador')>=0 && !!document.getElementById('nif'))+''`)) === 'true';
        if (enLogin) {
          if (!enviadoEn) {
            enviadoEn = Date.now();
            await ejecutar(
              nav,
              `(function(){document.getElementById('nif').value=${textoDe(acceso.nif)};document.getElementById('localizador').value=${textoDe(acceso.localizador)};
                var b=document.querySelector('button[name=boton]')||document.querySelector('form button[type=submit]');b.click();return 'ok';})()`,
            );
          } else if (Date.now() - enviadoEn > 2500) {
            // SIPRI ha vuelto a pedir los datos (no es un aviso repetido de la misma carga): NIF o localizador incorrectos.
            fin('credenciales');
          }
          return;
        }
        if (!enviadoEn) return;

        const tokens = await leerPagina();
        const lista = leerConsulta(tokens);
        const vacia = sinBolsaActiva(tokens);
        if (objetivo === 'provisional' && yendoA && (lista.length || vacia)) {
          leidas = lista;
          // Aunque la provisional diga «No está activo», se mira igual la de tiempo real (puede tener número).
          noActivo = !lista.length && vacia;
          objetivo = 'real';
          yendoA = '';
        } else if (objetivo === 'real' && yendoA && (lista.some((r) => r.situacionTiempoReal !== undefined) || vacia)) {
          for (const r of lista) {
            const b = leidas.find((x) => x.puesto === r.puesto);
            if (b) b.situacionTiempoReal = r.situacionTiempoReal ?? b.situacionTiempoReal;
            else leidas.push(r);
          }
          return fin(resultado());
        }
        if (yendoA) return; // ya se ha pedido la página: se espera a que cargue
        const fue = await ir(objetivo === 'provisional' ? 'situaci[oó]n provisional' : 'tiempo real');
        if (!fue && objetivo === 'real') fin(resultado());
      } catch {
        /* página a medio cargar: se espera al siguiente aviso de carga */
      }
    });
  });
}
