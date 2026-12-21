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
/** «Situación Tiempo Real en Bolsa» (dirección que pasó Nerea el 21-12-2026): se va directo, sin tocar el menú. */
const URL_TIEMPO_REAL = 'https://sipri.juntadeandalucia.es/sipri/consultas/situacionbolsas';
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

/** Busca en la página (también en el menú «Consultas») la opción cuyo texto cumpla el patrón. Si es un enlace
 *  con dirección, la devuelve; si no, ''. NUNCA se pulsa: en el iPhone, pulsar «Situación Tiempo Real» del menú
 *  reinició la app (Nerea, 21-12-2026, abre otra ventana). */
const BUSCAR_ENLACE = (patron: string) => `(function(){
  var re=new RegExp(${textoDe(patron)},'i');
  var els=[].slice.call(document.querySelectorAll('a,button,[onclick],[role=menuitem]')).filter(function(x){
    var t=(x.textContent||'').replace(/\\s+/g,' ').trim(); return t.length<90 && re.test(t);
  });
  var conHref=els.find(function(x){ var h=x.getAttribute('href')||''; return h && h!=='#' && h.indexOf('javascript')!==0; });
  return conHref ? conHref.href : '';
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
    let yendoA = '';
    let yendoEn = 0;
    let directo = false;
    let noActivo = false;
    const paginas: { provisional?: { lista: BolsaLeida[]; vacia: boolean }; real?: { lista: BolsaLeida[]; vacia: boolean } } = {};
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
    /** Provisional como base; de la de tiempo real, la situación en tiempo real (y las bolsas que solo salen ahí). */
    const combinar = () => {
      const base = (paginas.provisional?.lista ?? []).map((b) => ({ ...b, porProvincia: { ...b.porProvincia } }));
      for (const r of paginas.real?.lista ?? []) {
        const b = base.find((x) => x.puesto === r.puesto);
        if (b) b.situacionTiempoReal = r.situacionTiempoReal ?? b.situacionTiempoReal;
        else base.push(r);
      }
      leidas = base;
      noActivo = !base.length && Boolean(paginas.provisional?.vacia || paginas.real?.vacia);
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
          yendoEn = Date.now();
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

        // Se lee la página en la que esté (desde dic. 2026 SIPRI abre directamente «Situación tiempo real»)
        // y luego se va a la otra. Se reconoce por su texto, no por el orden de llegada.
        const tokens = await leerPagina();
        const texto = tokens.join(' ');
        // Ojo: el menú de SIPRI (en todas las páginas) dice «Situación Provisional en Bolsa a fecha de…» y «Situación
        // Tiempo Real en Bolsa»: se usa la frase propia de cada página.
        const tipo = /se muestra su situaci[oó]n provisional/i.test(texto) ? 'provisional' : /se muestra la situaci[oó]n real/i.test(texto) ? 'real' : '';
        const lista = leerConsulta(tokens);
        const vacia = sinBolsaActiva(tokens);
        if (tipo && (lista.length || vacia)) paginas[tipo] = { lista, vacia };
        combinar();
        if (paginas.provisional && paginas.real) return fin(resultado());
        if (yendoA && Date.now() - yendoEn < 8000) return; // ya se ha pedido la otra página: se espera
        const falta = paginas.provisional ? 'real' : 'provisional';
        if (falta === 'real' && !directo) {
          directo = true;
          yendoA = 'tiempo real';
          yendoEn = Date.now();
          await ejecutar(nav, `location.href=${textoDe(URL_TIEMPO_REAL)};'ok'`);
          return;
        }
        const fue = await ir(falta === 'provisional' ? 'situaci[oó]n provisional' : 'tiempo real');
        if (!fue && (paginas.provisional || paginas.real)) fin(resultado());
      } catch {
        /* página a medio cargar: se espera al siguiente aviso de carga */
      }
    });
  });
}
