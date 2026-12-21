// Lectura de la consulta personal de SIPRI DENTRO del móvil del docente.
// 1) EXTRACTOR: código que se ejecuta en la página de SIPRI (navegador interno de la app) y devuelve
//    los textos visibles y los valores de las casillas, en orden. Nunca lee contraseñas.
// 2) leerConsulta(): busca en esos textos «Bolsa: código – nombre», «Orden en Bolsa», «Sit. tras la
//    última adjudicación», «tiempo real» y la situación por provincias. Solo se quedan los números.
import { PROVINCIAS_AND, type Provincia } from '../datos/tipos';

export const EXTRACTOR = `(function(){
  var out=[];
  function walk(n){
    if(!n) return;
    if(n.nodeType===3){ var t=n.textContent.replace(/\\s+/g,' ').trim(); if(t) out.push(t); return; }
    if(n.nodeType!==1) return;
    var tag=n.tagName;
    if(tag==='SCRIPT'||tag==='STYLE'||tag==='NOSCRIPT'||tag==='SVG') return;
    if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'){
      var ty=(n.type||'').toLowerCase();
      if(ty!=='password'&&ty!=='hidden'){ var v=String(n.value||'').trim(); if(v) out.push('\\u27e6'+v+'\\u27e7'); }
      return;
    }
    for(var c=n.firstChild;c;c=c.nextSibling) walk(c);
  }
  walk(document.body);
  return JSON.stringify({ url: location.href, tokens: out.slice(0, 8000) });
})()`;

export interface BolsaLeida {
  puesto: string;
  nombre: string;
  ordenEnBolsa?: number;
  situacionTrasAdjudicacion?: number;
  situacionTiempoReal?: number;
  /** Fecha de la «Situación Provisional en Bolsa a fecha de dd/mm/aaaa» (AAAA-MM-DD). */
  fechaProvisional?: string;
  porProvincia: Partial<Record<Provincia, number>>;
}

const sinTildes = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const valor = (t?: string) => (t ?? '').replace(/^⟦|⟧$/g, '').trim();
const esNumero = (t?: string) => /^\d{1,6}$/.test(valor(t).replace(/\./g, ''));
const aNumero = (t: string) => Number(valor(t).replace(/\./g, ''));

/** Busca el valor (número o «-») que sigue a una etiqueta, en los 3 textos siguientes. */
function siguienteValor(tokens: string[], i: number): number | undefined {
  for (let k = i + 1; k <= i + 3 && k < tokens.length; k++) {
    const v = valor(tokens[k]);
    if (esNumero(tokens[k])) return aNumero(tokens[k]);
    if (v === '-' || v === '—') return undefined;
    if (/:$/.test(v)) return undefined; // empieza otra etiqueta
  }
  return undefined;
}

/** Formato nuevo de SIPRI (dic. 2026): «Sit. Provisional 1039», «Almería764» pueden llegar en un solo texto. */
function separarEtiquetaValor(tokens: string[]): string[] {
  const out: string[] = [];
  for (const t of tokens) {
    const m = /^([^\d⟦⟧]*[a-zñáéíóú.)])\s*:?\s*([\d.]{1,7}|-|—)$/i.exec(valor(t));
    if (m && !/^bolsa/i.test(m[1])) out.push(m[1], m[2]);
    else out.push(t);
  }
  return out;
}

export function leerConsulta(entrada: string[]): BolsaLeida[] {
  const tokens = separarEtiquetaValor(entrada);
  const bolsas: BolsaLeida[] = [];
  let actual: BolsaLeida | null = null;
  let modoProvincias: 'adj' | 'real' | null = null;

  for (let i = 0; i < tokens.length; i++) {
    const t = valor(tokens[i]);
    const n = sinTildes(t);

    // «Bolsa: 00590018 - ORIENTACIÓN EDUCATIVA P.E.S.» (a veces partido en dos textos)
    const mb = /^bolsa:?\s*([0-9a-z]{6,10})\s*-\s*(.+)$/i.exec(t) ?? (/^bolsa:?$/i.test(t) ? /^([0-9A-Z]{6,10})\s*-\s*(.+)$/.exec(valor(tokens[i + 1])) : null);
    if (mb) {
      actual = bolsas.find((b) => b.puesto === mb[1].toUpperCase()) ?? null;
      if (!actual) {
        actual = { puesto: mb[1].toUpperCase(), nombre: mb[2].trim(), porProvincia: {} };
        bolsas.push(actual);
      }
      modoProvincias = null;
      continue;
    }
    // Otro bloque «Bolsa…» sin código (p. ej. «Ordenado según el apartado tercero del Acuerdo de 18/07/2023»):
    // sus números NO son de la bolsa anterior (Nerea, 21-12-2026: le salía orden 2235 en Orientación). Se ignora.
    if (/^bolsa/i.test(t)) {
      actual = null;
      modoProvincias = null;
      continue;
    }
    if (!actual) continue;

    if (/^orden en bolsa:?$/.test(n)) actual.ordenEnBolsa = siguienteValor(tokens, i) ?? actual.ordenEnBolsa;
    else if (/provincias:?$/.test(n)) modoProvincias = n.includes('tiempo real') && !n.includes('adjudicacion') ? 'real' : 'adj';
    else if (/^sit(\.|uacion)? tras la ultima adjudicacion:?$/.test(n) || /^sit(\.|uacion)? provisional/.test(n)) {
      actual.situacionTrasAdjudicacion = siguienteValor(tokens, i) ?? actual.situacionTrasAdjudicacion;
      // Formato nuevo: las provincias van justo después, sin título «…por provincias».
      if (/provisional/.test(n)) modoProvincias = 'adj';
    } else if (/^sit(\.|uacion)? (en )?tiempo real:?$/.test(n)) {
      actual.situacionTiempoReal = siguienteValor(tokens, i) ?? actual.situacionTiempoReal;
      modoProvincias = 'real';
    }
    else if (modoProvincias) {
      const prov = PROVINCIAS_AND.find((p) => sinTildes(p) + ':' === n || sinTildes(p) === n);
      if (prov) {
        const v = siguienteValor(tokens, i);
        // En tiempo real también se guardan (sirven si la provisional no trae esa bolsa); si hay provisional, manda la provisional.
        if (v !== undefined && (modoProvincias === 'adj' || actual.porProvincia[prov] === undefined)) actual.porProvincia[prov] = v;
      }
    }
  }
  // «Situación Provisional en Bolsa a fecha de 08/12/2026»: se guarda la fecha junto a la situación provisional.
  const mf = /a fecha de\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/i.exec(tokens.map(valor).join(' '));
  if (mf) for (const b of bolsas) if (b.situacionTrasAdjudicacion !== undefined) b.fechaProvisional = `${mf[3]}-${mf[2].padStart(2, '0')}-${mf[1].padStart(2, '0')}`;
  return bolsas.filter((b) => b.ordenEnBolsa !== undefined || b.situacionTrasAdjudicacion !== undefined || b.situacionTiempoReal !== undefined);
}

/** «Pegar desde SIPRI» (web): convierte el texto copiado de la consulta en la misma lista de textos.
 *  Separa líneas, tabuladores y «Etiqueta: valor», y también «6 Cádiz:» → «6», «Cádiz:». */
export function tokensDeTexto(texto: string): string[] {
  const out: string[] = [];
  for (const linea of texto.split(/\r?\n|\t/)) {
    for (let trozo of linea.replace(/\s+/g, ' ').trim().split(/(?<=:)\s+(?!\d{6,10}\s*-)/)) {
      trozo = trozo.trim();
      if (!trozo) continue;
      const m = /^([\d.]{1,7}|-|—)\s+(.+)$/.exec(trozo);
      if (m) out.push(m[1], m[2]);
      else out.push(trozo);
    }
  }
  return out;
}

/** Lee el texto pegado. Nada sale del dispositivo. */
export const leerTextoPegado = (texto: string) => leerConsulta(tokensDeTexto(texto));

/** SIPRI no muestra el número de bolsa a quien está trabajando: «No está activo en ninguna bolsa.
 *  Recuerde que, si está actualmente ocupando una plaza…». */
export const sinBolsaActiva = (textos: string[] | string) =>
  /no est[aá] activo en ninguna bolsa/i.test(Array.isArray(textos) ? textos.join(' ') : textos);
