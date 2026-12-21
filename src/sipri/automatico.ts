// Actualización AUTOMÁTICA desde SIPRI (solo app de iPhone/Android, decisión de la clienta 27-11 y 29-11-2026).
// · El NIF y el localizador se guardan CIFRADOS solo en este móvil (llavero del iPhone / Keystore de Android).
//   Nunca se envían a ningún servidor de Bolsa Sur: solo se escriben en el formulario oficial de SIPRI.
// · Al abrir la app: navegador interno OCULTO → acceso con localizador → «Situación provisional en bolsa»
//   → «Situación tiempo real en bolsa» → se leen los números en el móvil y se cierra.
import { Capacitor } from '@capacitor/core';
import { SecureStoragePlugin } from 'capacitor-secure-storage-plugin';
import { paso } from '../diag';
import { EXTRACTOR, leerConsulta, sinBolsaActiva, type BolsaLeida } from './leer';

const CLAVE = 'bolsasur-acceso-sipri-v2';
const URL_LOCALIZADOR = 'https://sipri.juntadeandalucia.es/sipri/acceso/localizador';
/** «Situación Tiempo Real en Bolsa» (dirección que pasó Nerea el 21-12-2026): se descarga sin cambiar de página. */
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

/** Descarga, desde la propia página de SIPRI (con la sesión ya abierta) y SIN cambiar de página, «Situación Tiempo
 *  Real» y «Situación Provisional» y deja sus textos en window.__bsLect. Cambiar de página reiniciaba la app en el
 *  iPhone (Nerea, 21-12-2026). */
const DESCARGAR_CONSULTAS = (urlReal: string) => `(function(){
  window.__bsLect='';
  function toks(doc){ var out=[]; (function walk(n){
    if(!n) return;
    if(n.nodeType===3){ var t=n.textContent.replace(/\\s+/g,' ').trim(); if(t) out.push(t); return; }
    if(n.nodeType!==1) return;
    var tag=n.tagName; if(tag==='SCRIPT'||tag==='STYLE'||tag==='NOSCRIPT'||tag==='SVG'||tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT') return;
    for(var c=n.firstChild;c;c=c.nextSibling) walk(c);
  })(doc.body); return out.slice(0,8000); }
  // «Tiempo Real» rellena los números con su propio código DESPUÉS de cargar (sale una ruedita): se abre en un
  // marco oculto dentro de esta misma página y se espera a que aparezcan (o a «No está activo»), hasta 15 s.
  var real=new Promise(function(ok){
    var fr=document.createElement('iframe'); fr.style.cssText='position:absolute;left:-9999px;width:400px;height:800px;border:0';
    var n=0, t=setInterval(function(){
      n++; var tk=[]; try{ tk=toks(fr.contentDocument); }catch(e){}
      var txt=tk.join(' ');
      if(/orden en bolsa\\s*\\d|no est[aá] activo en ninguna bolsa/i.test(txt) || n>30){ clearInterval(t); ok(tk); try{ fr.remove(); }catch(e){} }
    },500);
    fr.src=${textoDe(urlReal)}; document.body.appendChild(fr);
  });
  var a=[].slice.call(document.querySelectorAll('a[href]')).find(function(x){ var h=x.getAttribute('href')||''; return h.length>1 && h.indexOf('javascript')!==0 && /situaci[oó]n provisional/i.test(x.textContent||''); });
  var prov=a ? fetch(a.href,{credentials:'include'}).then(function(r){ return r.text(); })
    .then(function(h){ return toks(new DOMParser().parseFromString(h,'text/html')); }).catch(function(){ return []; }) : Promise.resolve([]);
  Promise.all([real, prov]).then(function(ps){ window.__bsLect=JSON.stringify({ paginas: ps }); });
  return 'ok';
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
    let vuelta = 0;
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
    /** Reconoce la página por su frase propia (el menú, presente en todas, nombra las dos) y guarda lo leído. */
    const clasificar = (tokens: string[]) => {
      const texto = tokens.join(' ');
      const tipo = /se muestra su situaci[oó]n provisional/i.test(texto) ? 'provisional' : /se muestra la situaci[oó]n real/i.test(texto) ? 'real' : '';
      const lista = leerConsulta(tokens);
      const vacia = sinBolsaActiva(tokens);
      if (tipo && (lista.length || vacia)) paginas[tipo] = { lista, vacia };
    };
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

        // Ya dentro (en la página que abra SIPRI): se lee esa y se DESCARGAN las consultas sin cambiar de página.
        const mia = ++vuelta;
        paso('SIPRI: dentro, leyendo');
        clasificar(await leerPagina());
        await ejecutar(nav, DESCARGAR_CONSULTAS(URL_TIEMPO_REAL));
        for (let i = 0; i < 40 && !terminado && mia === vuelta; i++) {
          await esperar(500);
          const r = await ejecutar(nav, `window.__bsLect||''`);
          if (!r) continue;
          (JSON.parse(r) as { paginas: string[][] }).paginas.forEach(clasificar);
          combinar();
          paso(`SIPRI: leído (real ${paginas.real ? 'sí' : 'no'}, provisional ${paginas.provisional ? 'sí' : 'no'}, ${leidas.length} bolsas)`);
          return fin(resultado());
        }
        if (mia === vuelta && !terminado) {
          combinar();
          paso('SIPRI: sin respuesta de las consultas');
          if (paginas.provisional || paginas.real) fin(resultado());
        }
      } catch {
        /* página a medio cargar: se espera al siguiente aviso de carga */
      }
    });
  });
}
