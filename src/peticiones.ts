// «¿Qué vas a pedir?» / «Posible adjudicación» (peticiones de Nerea, 09-12-2026). Cada docente toca en la lista de
// plazas de una convocatoria las que piensa pedir y elige compartirlas con sus compañeros o guardarlas solo para sí.
// Lo compartido es número de orden + plazas, sin nombres; el servidor guarda solo la huella del correo y caduca a los
// 21 días. Solo se puede compartir si el número de orden está entre los convocados de esa convocatoria.
import { useEffect, useState } from 'react';
import type { Convocatoria } from './datos/tipos';
import { leerRegistro } from './registro';
import { baseDe } from './utilidades';

export interface Peticion {
  orden: number;
  comprobado: boolean;
  plazas: number[];
  fecha: string;
  /** Convocado que no va a pedir plazas (Nerea, 10-12-2026). */
  estado?: EstadoNoPide;
}

export type EstadoNoPide = 'no-participa' | 'no-disponible';
export const TEXTO_ESTADO: Record<EstadoNoPide, string> = {
  'no-participa': 'No participa en esta convocatoria',
  'no-disponible': 'Se declara activo no disponible',
};

/** Mi lista de una convocatoria y especialidad, guardada en este dispositivo. */
export interface MiLista {
  plazas: number[];
  compartida: boolean;
  orden?: number;
  estado?: EstadoNoPide;
}

const CLAVE_SECRETO = 'bolsa-al-dia:secreto-peticiones';
const CLAVE_MIAS = 'bolsa-al-dia:mis-peticiones';
const EVENTO = 'bolsa-al-dia:mis-peticiones';

/** Código aleatorio de este dispositivo: solo quien lo tiene puede cambiar o quitar su lista compartida. */
function secreto(): string {
  let s = localStorage.getItem(CLAVE_SECRETO);
  if (!s) {
    const b = new Uint8Array(16);
    crypto.getRandomValues(b);
    s = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(CLAVE_SECRETO, s);
  }
  return s;
}

type Mias = Record<string, MiLista>;
const leerMias = (): Mias => {
  try {
    const m = JSON.parse(localStorage.getItem(CLAVE_MIAS) ?? '{}') as Record<string, Partial<MiLista>>;
    // Las primeras versiones (sin publicar) guardaban solo las compartidas, sin «compartida».
    return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { plazas: v.plazas ?? [], compartida: v.compartida ?? true, orden: v.orden, estado: v.estado }]));
  } catch {
    return {};
  }
};
const clave = (conv: string, puesto: string) => `${conv}:${puesto}`;
export const miLista = (conv: string, puesto: string): MiLista => leerMias()[clave(conv, puesto)] ?? { plazas: [], compartida: false };

function guardarLocal(conv: string, puesto: string, v: MiLista) {
  const m = leerMias();
  if (v.plazas.length || v.estado) m[clave(conv, puesto)] = v;
  else delete m[clave(conv, puesto)];
  try {
    localStorage.setItem(CLAVE_MIAS, JSON.stringify(m));
  } catch {
    /* sin espacio */
  }
  window.dispatchEvent(new Event(EVENTO));
}

/** Se vuelve a pintar cuando cambia cualquiera de mis listas (desde el globito o desde «Posible adjudicación»). */
export function useMisListas() {
  const [, setN] = useState(0);
  useEffect(() => {
    const f = () => setN((n) => n + 1);
    window.addEventListener(EVENTO, f);
    return () => window.removeEventListener(EVENTO, f);
  }, []);
  return miLista;
}

async function llamar(metodo: 'POST' | 'DELETE', cuerpo: object) {
  let r: Response;
  try {
    r = await fetch('/api/peticiones', { method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
  } catch {
    throw new Error('No hay conexión. Inténtalo de nuevo.');
  }
  if (!r.ok) {
    const e = (await r.json().catch(() => ({}))) as { error?: string };
    throw new Error(e.error ?? 'No se ha podido completar. Inténtalo de nuevo.');
  }
}

export async function leerPeticiones(conv: string, puesto: string): Promise<Peticion[]> {
  const r = await fetch(`/api/peticiones?conv=${encodeURIComponent(conv)}&puesto=${encodeURIComponent(puesto)}`);
  if (!r.ok) throw new Error('No se ha podido cargar la lista.');
  const d = (await r.json()) as unknown;
  return Array.isArray(d) ? (d as Peticion[]) : [];
}

/** Guarda mi lista. Si es compartida, la publica (o la quita del servidor si se queda vacía).
 *  Con «estado» (no participo / activo no disponible) se comparte sin plazas. */
export async function guardarLista(conv: string, puesto: string, plazas: number[], compartida: boolean, orden?: number, comprobado = false, estado?: EstadoNoPide) {
  const antes = miLista(conv, puesto);
  if (estado) plazas = [];
  const hayAlgo = plazas.length > 0 || !!estado;
  if (compartida && hayAlgo) {
    const reg = leerRegistro();
    if (!reg) throw new Error('Entra con tu cuenta para compartir.');
    if (!orden) throw new Error('Para compartir necesitas tu número de orden.');
    await llamar('POST', { conv, puesto, correo: reg.correo, secreto: secreto(), orden, comprobado, ...(estado ? { estado } : { plazas }) });
  } else if (antes.compartida) {
    const reg = leerRegistro();
    if (reg) await llamar('DELETE', { conv, puesto, correo: reg.correo, secreto: secreto() });
  }
  guardarLocal(conv, puesto, { plazas, compartida: compartida && hayAlgo, orden, estado });
}

/** ¿Está este número de orden entre los convocados de la convocatoria para esta especialidad (o sus variantes)? */
export function estaConvocado(c: Convocatoria, puesto: string, orden?: number): 'si' | 'no' | 'sin-datos' {
  const porPuesto = c.secciones.convocados?.porPuesto;
  if (!porPuesto) return 'sin-datos';
  const base = baseDe(puesto);
  const filas = Object.entries(porPuesto).filter(([p]) => baseDe(p) === base).map(([, f]) => f);
  if (!filas.length) return 'no';
  if (filas.every((f) => !f.ordenes && f.ordenMin == null)) return 'sin-datos';
  if (!orden) return 'no';
  return filas.some((f) => (f.ordenes ? f.ordenes.includes(orden) : f.ordenMin != null && f.ordenMax != null && orden >= f.ordenMin && orden <= f.ordenMax)) ? 'si' : 'no';
}

/** Reparto orientativo: por orden de número, cada uno se lleva la primera plaza de su lista que quede libre.
 *  Devuelve la plaza que se llevaría cada petición (null si ninguna) y las plazas que quedan libres. */
export function simularReparto(peticiones: Peticion[], plazasN: Map<number, number>) {
  const libres = new Map(plazasN);
  const reparto = [...peticiones]
    .sort((a, b) => a.orden - b.orden)
    .map((p) => {
      const plaza = p.plazas.find((x) => (libres.get(x) ?? 0) > 0) ?? null;
      if (plaza !== null) libres.set(plaza, libres.get(plaza)! - 1);
      return { peticion: p, plaza };
    });
  return { reparto, libres };
}
