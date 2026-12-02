import type { Bolsa, Convocatoria, FilaPlazas, Indice, NotaSipri, RegistroPosicion } from './datos/tipos';

/** Todo lo que las pantallas necesitan de los datos públicos. */
export interface Datos {
  indice: Indice;
  convocatorias: Convocatoria[]; // ordenadas por fecha, de antigua a reciente
  novedades: NotaSipri[]; // notas de la portada de SIPRI, de reciente a antigua
  catalogo: Bolsa[];
  bolsa: (id: string) => Bolsa | undefined;
}

/** Fecha local AAAA-MM-DD (toISOString usa la hora UTC y de madrugada daba el día anterior). */
export const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const hoyISO = () => isoLocal(new Date());
/** Pausa de Navidad: SIPRI no convoca desde el 4 de diciembre hasta pasado Reyes. */
export const enPausaNavidad = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number);
  return (m === 12 && d >= 4) || (m === 1 && d <= 7);
};
const aFecha = (iso: string) => new Date(iso + (iso.length === 10 ? 'T12:00:00' : ''));

export const fechaLarga = (iso: string) =>
  aFecha(iso).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
export const fechaCorta = (iso: string) =>
  aFecha(iso).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit' });
export const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export const num = (n?: number | null) => (n === undefined || n === null ? '—' : n.toLocaleString('es-ES'));

export function saludo() {
  const h = new Date().getHours();
  return h < 14 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
}

/** Días transcurridos desde una fecha ISO. */
export const diasDesde = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);

/** Quita tildes y pasa a minúsculas para buscar ("ingles" encuentra "Inglés"). */
export const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export type LectorValor = (r: RegistroPosicion) => number | undefined;

export const valorOrden: LectorValor = (r) => r.ordenEnBolsa;
/** Situación principal: la de "tras la última adjudicación" (la que SIPRI da con incorporaciones); si no, tiempo real. */
/** Situación principal: la de TIEMPO REAL (la que prefieren los docentes); si no se tiene, la de la última adjudicación. */
export const valorSituacion: LectorValor = (r) => r.situacionTiempoReal ?? r.situacionTrasAdjudicacion;
export const valorProvincia = (p: string): LectorValor => (r) => r.porProvincia?.[p as keyof typeof r.porProvincia];

/** Último y penúltimo valor apuntados (y la fecha del último). */
/** Añade un registro: si ya hay uno del mismo día, lo COMPLETA (los números que no traiga el nuevo se conservan).
 *  Antes se sustituía entero y se perdía, p. ej., el orden en bolsa al leer después la situación (01-12-2026). */
export function fusionarRegistro(regs: RegistroPosicion[], nuevo: RegistroPosicion): RegistroPosicion[] {
  const previo = regs.find((r) => r.fecha === nuevo.fecha);
  const definidos = Object.fromEntries(Object.entries(nuevo).filter(([, v]) => v !== undefined)) as RegistroPosicion;
  const fusion: RegistroPosicion = previo
    ? { ...previo, ...definidos, ...(previo.porProvincia || nuevo.porProvincia ? { porProvincia: { ...previo.porProvincia, ...nuevo.porProvincia } } : {}) }
    : nuevo;
  return [...regs.filter((r) => r.fecha !== nuevo.fecha), fusion];
}

export function ultimosDos(regs: RegistroPosicion[], valor: LectorValor) {
  const v = regs.filter((r) => valor(r) !== undefined).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const a = v.at(-1), b = v.at(-2);
  return { actual: a && valor(a), anterior: b && valor(b), fecha: a?.fecha };
}

/** Serie temporal de un valor, para las gráficas. */
export function serie(regs: RegistroPosicion[], valor: LectorValor) {
  return regs
    .filter((r) => valor(r) !== undefined)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map((r) => ({ etiqueta: fechaCorta(r.fecha), valor: valor(r)! }));
}

/** Suma plazas de unas filas, filtrando por especialidades y provincias (vacío = todas). */
export function sumarPlazas(filas: FilaPlazas[] | undefined, puestos?: string[], provincias?: string[]) {
  const f = (filas ?? []).filter(
    (r) => (!puestos?.length || puestos.includes(r.puesto)) && (!provincias?.length || provincias.includes(r.provincia)),
  );
  return { plazas: f.reduce((s, r) => s + r.plazas, 0), filas: f };
}

/** Convocatoria más reciente que tenga publicada la sección indicada. */
export function ultimaCon(convs: Convocatoria[], seccion: keyof Convocatoria['secciones']) {
  return [...convs].reverse().find((c) => c.secciones[seccion]);
}

export const puestoDe = (bolsaId: string) => bolsaId.replace(/^AND-/, '');
/** Variantes SIN bolsa propia (Z.T.S., salud mental, ed. inclusiva, acompañamiento, PROA, apoyo, FP dual…):
 *  se cubren con la bolsa de su especialidad (ZT590018 → 00590018). Solo las bilingües (10…, 11…, 12…, 13…, 15…)
 *  tienen bolsa propia. Información de la clienta (docente interina). */
const esPrefijoVariante = (puesto: string) => /^[0-9A-Z]{2}59/.test(puesto) && !puesto.startsWith('00') && !/^1\d/.test(puesto);
/** Puestos «00…» que tampoco tienen bolsa propia: tiran de otra (Nerea, 01-12-2026): PT ESO → Pedagogía Terapéutica,
 *  AL ESO → Audición y Lenguaje, E. Física (secundaria, cuerpo 597) → E. Física. Igual en robot/historico.mjs. */
const MISMA_BOLSA: Record<string, string> = { '00597060': '00597036', '00597061': '00597037', '00597027': '00597034' };
export const baseDe = (puesto: string) => {
  const b = esPrefijoVariante(puesto) ? '00' + puesto.slice(2) : puesto;
  return MISMA_BOLSA[b] ?? b;
};
export const esVariante = (puesto: string) => baseDe(puesto) !== puesto;
/** Puestos que se cubren con la bolsa de una especialidad: ella misma y sus variantes conocidas. */
/** Puestos de APOYO (área de lengua y CCSS, científica o tecnológica, compensación y sus variantes): no son una
 *  bolsa, se cubren con varias. Sus plazas salen en convocatorias, pero no hay estadísticas fiables (Nerea, 30-11). */
export const esApoyo = (puesto: string) => ['00590058', '00590059', '00597APO'].includes(baseDe(puesto));
export const puestosDeBolsa = (base: string, codigos: string[] = []) => [base, ...codigos.filter((c) => c !== base && baseDe(c) === base)];

export interface EventoCalendario {
  fecha: string;
  titulo: string;
  tipo: 'convocatoria' | 'adjudicacion' | 'habitual';
}

/** Exporta eventos a un archivo .ics (Google Calendar, Apple, Outlook). */
export function descargarICS(eventos: EventoCalendario[]) {
  const lineas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BOLSA SUR//ES'];
  eventos.forEach((e, i) => {
    const d = e.fecha.replace(/-/g, '');
    lineas.push('BEGIN:VEVENT', `UID:${d}-${i}@bolsa-sur`, `DTSTART;VALUE=DATE:${d}`, `SUMMARY:${e.titulo}`, 'END:VEVENT');
  });
  lineas.push('END:VCALENDAR');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lineas.join('\r\n')], { type: 'text/calendar' }));
  a.download = 'bolsa-sur-calendario.ics';
  a.click();
  URL.revokeObjectURL(a.href);
}

export interface AvanceMes {
  mes: string; // AAAA-MM
  desde: number; // valor al empezar el mes (último del mes anterior, o primero del mes)
  hasta: number; // último valor del mes
  avance: number; // desde - hasta: positivo = has subido puestos (tienes menos gente delante)
}

/** Avance mes a mes de un valor (situación general o de una provincia), de más reciente a más antiguo. */
export function avancePorMes(regs: RegistroPosicion[], valor: LectorValor): AvanceMes[] {
  const v = regs
    .filter((r) => valor(r) !== undefined)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map((r) => ({ mes: r.fecha.slice(0, 7), n: valor(r)! }));
  const meses = [...new Set(v.map((x) => x.mes))];
  const res: AvanceMes[] = [];
  meses.forEach((mes, i) => {
    const delMes = v.filter((x) => x.mes === mes);
    const anterior = i > 0 ? v.filter((x) => x.mes === meses[i - 1]).at(-1)!.n : delMes[0].n;
    const hasta = delMes.at(-1)!.n;
    res.push({ mes, desde: anterior, hasta, avance: anterior - hasta });
  });
  return res.reverse();
}

export const nombreMes = (aaaamm: string) =>
  new Date(`${aaaamm}-15T12:00:00`).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
