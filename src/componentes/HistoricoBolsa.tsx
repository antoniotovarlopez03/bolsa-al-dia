// Histórico de adjudicaciones de una bolsa (desde 2018, PDF oficiales de SIPRI): por curso, hasta qué
// número de orden se adjudicó y cuándo se llegó al número del docente. Solo cifras, sin nombres.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { BASE_DATOS } from '../nativo';
import { paso } from '../diag';
import { fechaCorta, num } from '../utilidades';
import { GraficaLinea } from './Graficas';

export const PROVINCIAS = ['Almería', 'Cádiz', 'Córdoba', 'Granada', 'Huelva', 'Jaén', 'Málaga', 'Sevilla'];

interface Historico {
  puesto: string;
  fechas: string[];
  filas: Array<[number, number, number]>; // [índice de fecha, orden, índice de provincia]
}

export const cursoDe = (iso: string) => {
  const [a, m] = iso.split('-').map(Number);
  const ini = m >= 9 ? a : a - 1;
  return `${ini}/${String((ini + 1) % 100).padStart(2, '0')}`;
};

// Se descarga una vez por especialidad y se comparte entre la gráfica y la tabla.
const cache = new Map<string, Promise<Historico | null>>();
function cargarHistorico(puesto: string) {
  if (!cache.has(puesto))
    cache.set(
      puesto,
      fetch(`${BASE_DATOS()}/datos/and/historico/puestos/${puesto}.json`, { cache: 'no-cache' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    );
  return cache.get(puesto)!;
}

/** undefined = cargando · null = sin histórico todavía. */
export function useHistorico(puesto: string) {
  const [datos, setDatos] = useState<Historico | null | undefined>(undefined);
  useEffect(() => {
    let vivo = true;
    setDatos(undefined);
    cargarHistorico(puesto).then((d) => vivo && setDatos(d));
    return () => {
      vivo = false;
    };
  }, [puesto]);
  return datos;
}

const MAX_PUNTOS = 20;

/** Progreso de la recopilación por curso (de estado.json del robot): { '2025/26': { leidas, total } } */
interface Progreso { porCurso: Record<string, { leidas: number; total: number }>; leidas: number; total: number }
let progresoPromesa: Promise<Progreso | null> | null = null;
function cargarProgreso() {
  progresoPromesa ??= fetch(`${BASE_DATOS()}/datos/and/historico/estado.json`, { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .then((e: { convocatorias: Array<{ n: number; fecha: string }>; hechas: number[]; sinDatos: number[] } | null) => {
      if (!e) return null;
      const hechas = new Set([...e.hechas, ...e.sinDatos]);
      const porCurso: Progreso['porCurso'] = {};
      for (const c of e.convocatorias) {
        const k = cursoDe(c.fecha);
        porCurso[k] ??= { leidas: 0, total: 0 };
        porCurso[k].total++;
        if (hechas.has(c.n)) porCurso[k].leidas++;
      }
      return { porCurso, leidas: hechas.size, total: e.convocatorias.length };
    })
    .catch(() => null);
  return progresoPromesa;
}
function useProgreso() {
  const [p, setP] = useState<Progreso | null>(null);
  useEffect(() => {
    cargarProgreso().then(setP);
  }, []);
  return p;
}

/** «Evolución de la bolsa»: número de orden más alto ADJUDICADO en cada convocatoria (lo que de verdad
 *  dice por dónde va la bolsa; los convocados van muy por delante porque se convoca a varias personas por plaza). */
export function EvolucionAdjudicados({ puesto, provincias, ordenPropio, nombre, selector }: { puesto: string; provincias: string[]; ordenPropio?: number; nombre?: string; selector?: ReactNode }) {
  const datos = useHistorico(puesto);
  useEffect(() => paso(`evolución ${puesto}: ${datos === undefined ? 'cargando' : datos ? datos.fechas.length + ' conv.' : 'sin datos'}`), [puesto, datos]);
  const [soloMias, setSoloMias] = useState(true);
  const puntos = useMemo(() => {
    if (!datos) return [];
    const idxProv = new Set(provincias.map((p) => PROVINCIAS.indexOf(p)));
    const max = new Map<number, number>();
    for (const [fi, o, pi] of datos.filas) {
      if (soloMias && provincias.length && !idxProv.has(pi)) continue;
      max.set(fi, Math.max(max.get(fi) ?? 0, o));
    }
    // Solo el curso actual (el de la última convocatoria): al empezar curso la bolsa se reordena.
    const curso = datos.fechas.length ? cursoDe(datos.fechas.at(-1)!) : '';
    return [...max.entries()]
      .filter(([fi]) => cursoDe(datos.fechas[fi]) === curso)
      .sort((a, b) => a[0] - b[0])
      .slice(-MAX_PUNTOS)
      .map(([fi, v]) => ({ etiqueta: fechaCorta(datos.fechas[fi]), valor: v }));
  }, [datos, soloMias, provincias]);
  const curso = datos?.fechas.length ? cursoDe(datos.fechas.at(-1)!) : '';
  const ultimo = puntos.at(-1);

  return (
    <section className="tarjeta">
      <h2>Evolución de mis bolsas</h2>
      {nombre && <p className="bolsa-vista">{nombre}</p>}
      {selector}
      <p className="nota">Número de orden más alto <strong>adjudicado</strong> en cada convocatoria{curso ? ` del curso ${curso}` : ''}{soloMias && provincias.length ? ', en tus provincias' : ''}. Es lo que indica por dónde va la bolsa. Los cursos anteriores, en «Seguimiento → Histórico».</p>
      {provincias.length > 0 && provincias.length < PROVINCIAS.length && (
        <label className="interruptor">
          <input type="checkbox" checked={soloMias} onChange={(e) => setSoloMias(e.target.checked)} /> Solo mis provincias ({provincias.join(', ')})
        </label>
      )}
      {datos === undefined ? (
        <p className="nota">Cargando…</p>
      ) : (
        <GraficaLinea
          titulo="Nº de orden más alto adjudicado"
          invertida={false}
          puntos={puntos}
          referencia={ordenPropio ? { valor: ordenPropio, etiqueta: `Tu nº ${num(ordenPropio)}` } : undefined}
          textoVacio="Todavía no hay adjudicaciones suficientes de esta especialidad. El histórico se completa estos días."
        />
      )}
      {ultimo && ordenPropio ? (
        <p className="nota">
          Última adjudicación: hasta el nº <strong>{num(ultimo.valor)}</strong> ({ultimo.etiqueta}).{' '}
          {ultimo.valor >= ordenPropio ? 'Ya se ha llegado a tu número.' : `Faltan ${num(ordenPropio - ultimo.valor)} puestos hasta tu número.`}
        </p>
      ) : null}
      <p className="nota">Orientativo: entre medias hay personas trabajando, no disponibles o inactivas. Fuente: PDF oficiales de SIPRI, sin nombres.</p>
    </section>
  );
}

export function HistoricoBolsa({ puesto, provincias, ordenPropio }: { puesto: string; provincias: string[]; ordenPropio?: number }) {
  const datos = useHistorico(puesto);
  const progreso = useProgreso();
  const [soloMias, setSoloMias] = useState(true);
  const [orden, setOrden] = useState(ordenPropio ? String(ordenPropio) : '');
  const incompleto = (c: string) => {
    const x = progreso?.porCurso[c];
    return x ? x.leidas < x.total : false;
  };

  const desdeCurso = progreso ? Object.keys(progreso.porCurso).filter((c) => progreso.porCurso[c].leidas > 0).sort()[0] : undefined;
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
      <h2>Histórico de adjudicaciones</h2>
      {progreso && progreso.leidas < progreso.total && (
        <p className="aviso-caja"><span>{desdeCurso ? <>Por ahora solo hay datos desde el curso <strong>{desdeCurso}</strong>.</> : <>Todavía no hay datos.</>} Los cursos anteriores (hasta el 2018/19) se irán añadiendo solos en los próximos días. Los cursos con * aún están incompletos.</span></p>
      )}
      <p className="nota">Hasta qué número de orden se adjudicaron plazas en cada curso, según los PDF oficiales de SIPRI. Orientativo: las bolsas cambian de un año a otro.</p>
      {datos === undefined && <p className="nota">Cargando…</p>}
      {datos === null && <p className="vacio">Todavía no hay histórico de esta especialidad. Se está recopilando poco a poco: vuelve en unos días.</p>}
      {datos && (
        <>
          <label className="campo compacto">
            Tu número de orden
            <input type="number" inputMode="numeric" min={1} value={orden} onChange={(e) => setOrden(e.target.value)} placeholder="Por ejemplo, 603" />
          </label>
          {provincias.length > 0 && provincias.length < PROVINCIAS.length && (
            <label className="interruptor">
              <input type="checkbox" checked={soloMias} onChange={(e) => setSoloMias(e.target.checked)} /> Solo mis provincias ({provincias.join(', ')})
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
                      <td>{c}{incompleto(c) ? ' *' : ''}</td>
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
