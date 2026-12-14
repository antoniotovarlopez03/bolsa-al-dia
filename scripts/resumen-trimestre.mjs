// Resumen de un periodo (p. ej. el 1.er trimestre) para la sección «Resumen del trimestre» y las imágenes de redes.
// Solo cifras: plazas adjudicadas (tablas «Adjudicados» de cada convocatoria) y último número adjudicado
// (histórico de SIPRI), agrupadas por bolsa como en la app (las variantes suman en su especialidad).
// Uso: node scripts/resumen-trimestre.mjs 2026-t1 "Primer trimestre 2026/27" 2026-09-01 2026-12-31
import fs from 'node:fs';
import path from 'node:path';

const [id, titulo, desde, hasta] = process.argv.slice(2);
if (!id || !titulo || !desde || !hasta) throw new Error('Uso: id titulo desde hasta');
const BASE = 'public/datos/and';
const PROV = ['Almería', 'Cádiz', 'Córdoba', 'Granada', 'Huelva', 'Jaén', 'Málaga', 'Sevilla'];

// Igual que baseDe() y esApoyo() de src/utilidades.ts.
const esPrefijoVariante = (p) => /^[0-9A-Z]{2}59/.test(p) && !p.startsWith('00') && !/^1\d/.test(p);
const MISMA_BOLSA = { '00597060': '00597036', '00597061': '00597037', '00597027': '00597034' };
const baseDe = (p) => { const b = esPrefijoVariante(p) ? '00' + p.slice(2) : p; return MISMA_BOLSA[b] ?? b; };
const esApoyo = (p) => ['00590058', '00590059', '00597APO'].includes(baseDe(p));

const bolsas = {}; // base → { n, porProv: {prov: n} }
const porMes = {}, porProv = {};
let total = 0, primera = null, ultima = null, nConv = 0;
for (const f of fs.readdirSync(path.join(BASE, 'convocatorias')).filter((f) => /^\d{4}-\d\d-\d\d\.json$/.test(f)).sort()) {
  const fecha = f.slice(0, 10);
  if (fecha < desde || fecha > hasta) continue;
  const filas = JSON.parse(fs.readFileSync(path.join(BASE, 'convocatorias', f))).secciones.adjudicados?.filas ?? [];
  if (!filas.length) continue;
  nConv++; primera ??= fecha; ultima = fecha;
  for (const r of filas) {
    total += r.plazas;
    porMes[fecha.slice(0, 7)] = (porMes[fecha.slice(0, 7)] || 0) + r.plazas;
    porProv[r.provincia] = (porProv[r.provincia] || 0) + r.plazas;
    if (esApoyo(r.puesto)) continue;
    const b = (bolsas[baseDe(r.puesto)] ??= { n: 0, porProv: {} });
    b.n += r.plazas;
    b.porProv[r.provincia] = (b.porProv[r.provincia] || 0) + r.plazas;
  }
}
// Último número adjudicado en el periodo, por provincia (histórico de SIPRI de la bolsa).
for (const [base, b] of Object.entries(bolsas)) {
  const f = path.join(BASE, 'historico/puestos', base + '.json');
  b.ultimo = null; b.ultimoProv = {};
  if (!fs.existsSync(f)) continue;
  const h = JSON.parse(fs.readFileSync(f));
  const maxConv = {}, maxConvProv = {}; // número más alto de cada convocatoria (y por provincia)
  for (const [i, orden, p] of h.filas) {
    const d = h.fechas[i];
    if (d < desde || d > hasta) continue;
    b.ultimo = Math.max(b.ultimo ?? 0, orden);
    b.ultimoProv[PROV[p]] = Math.max(b.ultimoProv[PROV[p]] ?? 0, orden);
    maxConv[d] = Math.max(maxConv[d] ?? 0, orden);
    const mp = (maxConvProv[PROV[p]] ??= {});
    mp[d] = Math.max(mp[d] ?? 0, orden);
  }
  // «La bolsa va por ≈»: mediana del número más alto de las 5 últimas convocatorias con adjudicaciones,
  // para que un puesto específico raro (un salto puntual) no la mueva.
  b.vaPor = vaPor(maxConv);
  b.vaPorProv = Object.fromEntries(Object.entries(maxConvProv).map(([pr, m]) => [pr, vaPor(m)]));
}
function vaPor(maxPorFecha) {
  const v = Object.keys(maxPorFecha).sort().slice(-5).map((d) => maxPorFecha[d]).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
}
const salida = { id, titulo, desde: primera, hasta: ultima, convocatorias: nConv, total, porMes, porProvincia: porProv, bolsas };
fs.mkdirSync(path.join(BASE, 'resumenes'), { recursive: true });
fs.writeFileSync(path.join(BASE, 'resumenes', id + '.json'), JSON.stringify(salida));
console.log(id, total, 'plazas,', nConv, 'convocatorias,', Object.keys(bolsas).length, 'bolsas');
