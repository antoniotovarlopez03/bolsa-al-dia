// Carga los datos públicos que genera el robot (public/datos/and/).
// El service worker los guarda para poder verlos sin conexión.
import { BASE_DATOS } from '../nativo';
import { useEffect, useState } from 'react';
import type { Convocatoria, DetalleConvocatoria, Indice, NotaSipri } from './tipos';

// En la app de iPhone/Android los datos se piden a la web publicada.
const RUTA = BASE_DATOS() + '/datos/and/';
/** Se descargan todas las convocatorias del curso actual (desde el 1 de septiembre), como mucho estas.
 *  Cada una pesa ≈ 12 KB comprimida (08-12-2026: antes eran 16 y no salía septiembre). */
export const MAX_CONVOCATORIAS = 80;
const inicioCurso = () => {
  const h = new Date();
  const a = h.getMonth() + 1 >= 9 ? h.getFullYear() : h.getFullYear() - 1;
  return `${a}-09-01`;
};

export type EstadoCarga =
  | { tipo: 'cargando' }
  | { tipo: 'error'; mensaje: string }
  | { tipo: 'listo'; indice: Indice; convocatorias: Convocatoria[]; novedades: NotaSipri[] };

// Cada petición tiene un límite de tiempo y hasta 3 intentos: en el iPhone alguna petición puede quedarse
// colgada (p. ej. mientras se instala una versión nueva) y la pantalla se quedaba en «Cargando…».
async function json<T>(url: string): Promise<T> {
  for (let intento = 0; ; intento++) {
    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), 6000);
    try {
      const r = await fetch(intento ? `${url}?r=${Date.now()}` : url, { cache: 'no-cache', signal: corte.signal });
      if (!r.ok) throw Object.assign(new Error(`${r.status}`), { definitivo: true });
      return (await r.json()) as T;
    } catch (e) {
      if ((e as { definitivo?: boolean }).definitivo || intento >= 1) throw e;
    } finally {
      clearTimeout(reloj);
    }
  }
}

// ── Detalle de plazas: se descarga solo cuando se abre (y se recuerda mientras la app está abierta) ──
const cacheDetalle = new Map<string, Promise<DetalleConvocatoria | null>>();

function cargarDetalle(id: string) {
  if (!cacheDetalle.has(id))
    cacheDetalle.set(id, json<DetalleConvocatoria>(`${RUTA}convocatorias/${id}.plazas.json`).catch(() => null));
  return cacheDetalle.get(id)!;
}

/** undefined = cargando · null = no hay detalle para esta convocatoria. */
export function useDetalle(id: string | undefined): DetalleConvocatoria | null | undefined {
  const [det, setDet] = useState<DetalleConvocatoria | null | undefined>(undefined);
  useEffect(() => {
    if (!id) return setDet(null);
    let vivo = true;
    setDet(undefined);
    cargarDetalle(id).then((d) => vivo && setDet(d));
    return () => {
      vivo = false;
    };
  }, [id]);
  return det;
}

export function useDatosPublicos(): EstadoCarga {
  const [estado, setEstado] = useState<EstadoCarga>({ tipo: 'cargando' });

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const indice = await json<Indice>(RUTA + 'indice.json');
        const desde = inicioCurso();
        const delCurso = indice.convocatorias.filter((c) => c.fecha >= desde);
        // Al empezar el curso (pocas o ninguna), se completan con las últimas del curso anterior.
        const ultimas = (delCurso.length >= 16 ? delCurso : indice.convocatorias.slice(-16)).slice(-MAX_CONVOCATORIAS);
        const convocatorias = (
          await Promise.all(ultimas.map((c) => json<Convocatoria>(`${RUTA}convocatorias/${c.id}.json`).catch(() => null)))
        ).filter((c): c is Convocatoria => c !== null);
        // Las novedades son opcionales: si faltan, la app funciona igual.
        const novedades = (await json<{ notas: NotaSipri[] }>(RUTA + 'novedades.json').catch(() => ({ notas: [] }))).notas;
        // Especialidades vistas en los PDF del histórico (desde 2018) que no salen en las convocatorias
        // recientes: se añaden al catálogo (la lista ya muestra el código al lado del nombre).
        const historicas = await json<Record<string, string>>(RUTA + 'historico/puestos.json').catch(() => ({}));
        const puestos = { ...indice.puestos };
        for (const [codigo, nombre] of Object.entries(historicas))
          if (!puestos[codigo] && /^[0-9A-Z]{8}$/.test(codigo)) puestos[codigo] = nombre;
        indice.puestos = puestos;
        if (vivo) setEstado({ tipo: 'listo', indice, convocatorias, novedades });
      } catch {
        if (vivo) setEstado({ tipo: 'error', mensaje: 'No se han podido cargar los datos de SIPRI. Comprueba tu conexión.' });
      }
    })();
    return () => {
      vivo = false;
    };
  }, []);

  return estado;
}
