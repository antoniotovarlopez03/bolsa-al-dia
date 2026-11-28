// Histórico de adjudicaciones de una bolsa (desde 2018, PDF oficiales de SIPRI): por curso, hasta qué
// número de orden se adjudicó y cuándo se llegó al número del docente. Solo cifras, sin nombres.
import { useEffect, useMemo, useState } from 'react';
import { BASE_DATOS } from '../nativo';
import { fechaCorta, num } from '../utilidades';

const PROVINCIAS = ['Almería', 'Cádiz', 'Córdoba', 'Granada', 'Huelva', 'Jaén', 'Málaga', 'Sevilla'];

interface Historico {
  puesto: string;
  fechas: string[];
  filas: Array<[number, number, number]>; // [índice de fecha, orden, índice de provincia]
}

const cursoDe = (iso: string) => {
  const [a, m] = iso.split('-').map(Number);
  const ini = m >= 9 ? a : a - 1;
  return `${ini}/${String((ini + 1) % 100).padStart(2, '0')}`;
};

export function HistoricoBolsa({ puesto, provincias, ordenPropio }: { puesto: string; provincias: string[]; ordenPropio?: number }) {
  const [datos, setDatos] = useState<Historico | null | undefined>(undefined);
  const [soloMias, setSoloMias] = useState(true);
  const [orden, setOrden] = useState(ordenPropio ? String(ordenPropio) : '');

  useEffect(() => {
    let vivo = true;
    setDatos(undefined);
    fetch(`${BASE_DATOS()}/datos/and/historico/puestos/${puesto}.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((d) => vivo && setDatos(d));
    return () => {
      vivo = false;
    };
  }, [puesto]);

  const miOrden = Number(orden) || 0;
  const cursos = useMemo(() => {
    if (!datos) return [];
    const idxProv = new Set(provincias.map((p) => PROVINCIAS.indexOf(p)));
    const porCurso = new Map<string, { adjudicados: number; maximo: number; llegada?: string; convocatorias: Set<number> }>();
    for (const [fi, o, pi] of datos.filas) {
      if (soloMias && provincias.length && !idxProv.has(pi)) continue;
      const fecha = datos.fechas[fi];
      const c = cursoDe(fecha);
      const r = porCurso.get(c) ?? { adjudicados: 0, maximo: 0, convocatorias: new Set<number>() };
      r.adjudicados++;
      r.maximo = Math.max(r.maximo, o);
      r.convocatorias.add(fi);
      if (miOrden && o >= miOrden && (!r.llegada || fecha < r.llegada)) r.llegada = fecha;
      porCurso.set(c, r);
    }
    return [...porCurso.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [datos, soloMias, provincias, miOrden]);

  return (
    <section className="tarjeta">
      <h2>Histórico desde 2018</h2>
      <p className="nota">Hasta qué número de orden se adjudicaron plazas en cada curso, según los PDF oficiales de SIPRI. Orientativo: las bolsas cambian de un año a otro.</p>
      {datos === undefined && <p className="nota">Cargando…</p>}
      {datos === null && <p className="vacio">Todavía no hay histórico de esta especialidad. Se está recopilando poco a poco: vuelve en unos días.</p>}
      {datos && (
        <>
          <label className="campo compacto">
            Tu número de orden
            <input type="number" inputMode="numeric" min={1} value={orden} onChange={(e) => setOrden(e.target.value)} placeholder="Por ejemplo, 603" />
          </label>
          {provincias.length > 0 && (
            <label className="interruptor">
              <input type="checkbox" checked={soloMias} onChange={(e) => setSoloMias(e.target.checked)} /> Solo mis provincias
            </label>
          )}
          {cursos.length ? (
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr><th>Curso</th><th>Adjudicadas</th><th>Nº de orden más alto</th>{miOrden > 0 && <th>Se llegó a tu nº</th>}</tr>
                </thead>
                <tbody>
                  {cursos.map(([c, r]) => (
                    <tr key={c}>
                      <td>{c}</td>
                      <td>{num(r.adjudicados)}</td>
                      <td>{num(r.maximo)}</td>
                      {miOrden > 0 && <td>{r.llegada ? fechaCorta(r.llegada) : 'No'}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="vacio">Sin adjudicaciones registradas{soloMias ? ' en tus provincias' : ''}.</p>
          )}
          <p className="nota">{datos.fechas.length} convocatorias con adjudicaciones de esta especialidad. Fuente: SIPRI (Junta de Andalucía), sin nombres.</p>
        </>
      )}
    </section>
  );
}
