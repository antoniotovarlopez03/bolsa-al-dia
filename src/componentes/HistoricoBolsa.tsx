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
      <p className="nota">Orientativo: entre medias hay personas trabajando, inactivas o no adjudicadas aún. Fuente: PDF oficiales de SIPRI, sin nombres.</p>
    </section>
  );
}

/** «La bolsa va por ≈» (Nerea, 14-12-2026): mediana del nº más alto de las 5 últimas convocatorias (fecha → máximo). */
function vaPor(maxConv: Map<number, number>) {
  const v = [...maxConv.entries()].sort((a, b) => a[0] - b[0]).slice(-5).map(([, m]) => m).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fechaDia = (iso: string) => { const [, m, d] = iso.split('-').map(Number); return `${d} de ${MESES[m - 1]}`; };

export function HistoricoBolsa({ puesto, provincias, ordenPropio }: { puesto: string; provincias: string[]; ordenPropio?: number }) {
  const datos = useHistorico(puesto);
  const progreso = useProgreso();
  const [soloMias, setSoloMias] = useState(true);
  const incompleto = (c: string) => {
    const x = progreso?.porCurso[c];
    return x ? x.leidas < x.total : false;
  };

  const cursos = useMemo(() => {
    if (!datos) return [];
    const idxProv = new Set(provincias.map((p) => PROVINCIAS.indexOf(p)));
    const porCurso = new Map<string, { adjudicados: number; maximo: number; convocatorias: Set<number>; maxConv: Map<number, number> }>();
    for (const [fi, o, pi] of datos.filas) {
      if (soloMias && provincias.length && !idxProv.has(pi)) continue;
      const fecha = datos.fechas[fi];
      const c = cursoDe(fecha);
      const r = porCurso.get(c) ?? { adjudicados: 0, maximo: 0, convocatorias: new Set<number>(), maxConv: new Map<number, number>() };
      r.adjudicados++;
      r.maximo = Math.max(r.maximo, o);
      r.convocatorias.add(fi);
      r.maxConv.set(fi, Math.max(r.maxConv.get(fi) ?? 0, o));
      porCurso.set(c, r);
    }
    return [...porCurso.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([c, r]) => [c, { ...r, vaPor: vaPor(r.maxConv) }] as const);
  }, [datos, soloMias, provincias]);

  // «¿Cuándo se adjudicó tu número en otros cursos?» (idea de Nerea, 08-12-2026): fecha en que se adjudicó
  // EXACTAMENTE ese nº de orden en cada curso (no cuando se pasó por encima: la bolsa da saltos). Si ese nº se
  // adjudicó varias veces en el curso, la primera (y cuántas más). Solo lo que pasó: no es una previsión.
  const llegadas = useMemo(() => {
    if (!datos || !ordenPropio) return [];
    const porCurso = new Map<string, { fecha: string; provincia: string; veces: number } | null>();
    for (const [fi, o, pi] of datos.filas) {
      const c = cursoDe(datos.fechas[fi]);
      if (!porCurso.has(c)) porCurso.set(c, null);
      if (o !== ordenPropio) continue;
      const fecha = datos.fechas[fi];
      const previa = porCurso.get(c);
      if (!previa) porCurso.set(c, { fecha, provincia: PROVINCIAS[pi] ?? '', veces: 1 });
      else porCurso.set(c, fecha < previa.fecha ? { fecha, provincia: PROVINCIAS[pi] ?? '', veces: previa.veces + 1 } : { ...previa, veces: previa.veces + 1 });
    }
    return [...porCurso.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [datos, ordenPropio]);
  const mesesLlegada = llegadas.filter(([c, l]) => l && !incompleto(c)).map(([, l]) => Number(l!.fecha.slice(5, 7)));
  // Mes de inicio de curso = septiembre: se ordenan sep → ago.
  const orden = (m: number) => (m + 3) % 12;
  const resumenMeses = mesesLlegada.length >= 2
    ? (() => {
        const ords = mesesLlegada.map(orden).sort((a, b) => a - b);
        const mes = (o: number) => MESES[(o + 8) % 12];
        return ords[0] === ords.at(-1) ? `en ${mes(ords[0])}` : `entre ${mes(ords[0])} y ${mes(ords.at(-1)!)}`;
      })()
    : null;

  return (
    <section className="tarjeta">
      <h2>Histórico de adjudicaciones</h2>
      <p className="nota">Hasta qué número de orden se adjudicaron plazas en cada curso, según los PDF oficiales de SIPRI. Orientativo: las bolsas cambian de un año a otro.</p>
      {datos === undefined && <p className="nota">Cargando…</p>}
      {datos === null && <p className="vacio">Todavía no hay histórico de esta especialidad. Se está recopilando poco a poco: vuelve en unos días.</p>}
      {datos && (
        <>
          {provincias.length > 0 && provincias.length < PROVINCIAS.length && (
            <label className="interruptor">
              <input type="checkbox" checked={soloMias} onChange={(e) => setSoloMias(e.target.checked)} /> Solo mis provincias ({provincias.join(', ')})
            </label>
          )}
          {cursos.length ? (
            <div className="tabla-scroll">
              <table className="tabla">
                <thead>
                  <tr><th>Curso</th><th>Plazas adjudicadas **</th><th>Nº de orden más alto</th><th>La bolsa va por ≈ ***</th></tr>
                </thead>
                <tbody>
                  {cursos.map(([c, r]) => (
                    <tr key={c}>
                      <td>{c}{incompleto(c) ? ' *' : ''}</td>
                      <td>{num(r.adjudicados)}</td>
                      <td>{num(r.maximo)}</td>
                      <td>{r.vaPor ? num(r.vaPor) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="vacio">Sin adjudicaciones registradas{soloMias ? ' en tus provincias' : ''}.</p>
          )}
          {cursos.some(([c]) => incompleto(c)) && <p className="nota">* Curso incompleto: todavía no están leídas todas sus adjudicaciones.</p>}
          {/* Petición de Nerea (03-12): solo esta nota, sin más explicaciones. */}
          <p className="nota">** No se tienen en cuenta las vacantes informatizadas de agosto.</p>
          <p className="nota">*** Aproximado: mediana del nº más alto de las 5 últimas convocatorias del curso, para que un salto puntual (un puesto específico o voluntario) no lo mueva.</p>
          {ordenPropio ? (
            <div className="llegadas">
              <h3>¿Cuándo se adjudicó el nº <span className="num-propio">{num(ordenPropio)}</span> en otros cursos?</h3>
              {resumenMeses && <p className="resumen-llegadas">📅 Normalmente se adjudicó <strong>{resumenMeses}</strong></p>}
              {/* Lista por curso. Sin dato = raya (Nerea, 08-12): pudo tener vacante en agosto, estar inactiva o no llegar. */}
              <ul className="lista-llegadas">
                {llegadas.map(([c, l]) => (
                  <li key={c} className={l ? 'con-dato' : 'sin-dato'}>
                    <span className="ll-curso">{c}{incompleto(c) ? ' *' : ''}</span>
                    <span className="ll-fecha">
                      {l ? fechaDia(l.fecha) : '—'}
                      {l && l.veces > 1 && <small>y {l.veces - 1} {l.veces === 2 ? 'vez' : 'veces'} más</small>}
                    </span>
                    <span className="ll-prov">{l?.provincia ?? ''}</span>
                  </li>
                ))}
              </ul>
              <p className="nota">Solo lo que pasó, no es una previsión: cada curso la bolsa es distinta y tu número no es el mismo puesto que otros años.</p>
            </div>
          ) : (
            <p className="nota">Apunta tu número de orden en «Mis bolsas» para ver cuándo se adjudicó tu número en otros cursos.</p>
          )}
          <p className="nota">Fuente: SIPRI (Junta de Andalucía).</p>
        </>
      )}
    </section>
  );
}
