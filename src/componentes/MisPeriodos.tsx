// «Mis periodos» (petición de Nerea, 01-12-2026): apuntar cuándo has estado trabajando y cuándo parada en bolsa,
// para guardarlo de un curso a otro. Solo se guarda en este dispositivo.
import { useState } from 'react';
import type { Perfil, Periodo } from '../datos/tipos';
import { fechaCorta, hoyISO, num } from '../utilidades';
import { Icono } from './Iconos';

const DIA = 864e5;
const dias = (p: Periodo) => Math.max(1, Math.round((Date.parse(p.hasta || hoyISO()) - Date.parse(p.desde)) / DIA) + 1);

/** Curso escolar de una fecha: de septiembre a agosto («2026/27»). */
function curso(fecha: string) {
  const [a, m] = fecha.split('-').map(Number);
  const ini = m >= 9 ? a : a - 1;
  return `${ini}/${String(ini + 1).slice(2)}`;
}

/** Días de un periodo que caen en cada curso. */
function diasPorCurso(p: Periodo): Record<string, number> {
  const r: Record<string, number> = {};
  const fin = Date.parse(p.hasta || hoyISO());
  for (let t = Date.parse(p.desde); t <= fin; t += DIA) {
    const c = curso(new Date(t).toISOString().slice(0, 10));
    r[c] = (r[c] ?? 0) + 1;
  }
  return r;
}

export function MisPeriodos({ perfil, setPerfil }: { perfil: Perfil; setPerfil: (p: Perfil) => void }) {
  const periodos = [...(perfil.periodos ?? [])].sort((a, b) => b.desde.localeCompare(a.desde));
  const [tipo, setTipo] = useState<Periodo['tipo']>('trabajando');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [nota, setNota] = useState('');
  const [error, setError] = useState('');

  const guardar = () => {
    if (!desde) return setError('Pon al menos la fecha de inicio.');
    if (hasta && hasta < desde) return setError('La fecha de fin no puede ser anterior a la de inicio.');
    setError('');
    const nuevo: Periodo = { id: `${Date.now()}`, tipo, desde, ...(hasta ? { hasta } : {}), ...(nota.trim() ? { nota: nota.trim().slice(0, 80) } : {}) };
    setPerfil({ ...perfil, periodos: [...(perfil.periodos ?? []), nuevo] });
    setDesde('');
    setHasta('');
    setNota('');
  };
  const borrar = (id: string) => setPerfil({ ...perfil, periodos: (perfil.periodos ?? []).filter((p) => p.id !== id) });

  // Resumen por curso: días trabajando y días parada.
  const resumen: Record<string, { trabajando: number; parada: number }> = {};
  for (const p of periodos)
    for (const [c, d] of Object.entries(diasPorCurso(p))) {
      resumen[c] ??= { trabajando: 0, parada: 0 };
      resumen[c][p.tipo] += d;
    }
  const cursos = Object.keys(resumen).sort().reverse();
  const actual = curso(hoyISO());
  const totalActual = resumen[actual] ?? { trabajando: 0, parada: 0 };
  // Cada periodo se enseña en el curso en el que empieza (línea temporal, del más reciente al más antiguo).
  const delCurso = (c: string) => periodos.filter((p) => curso(p.desde) === c);

  // Línea temporal por cursos (petición de Nerea, 07-12-2026, con su maqueta).
  return (
    <section className="tarjeta historial-laboral">
      <h2>Mi historial laboral</h2>
      <p className="nota">Todos tus periodos en bolsa. Se guardan solo en este dispositivo.</p>

      {cursos.length > 0 && (
        <>
          <div className="totales-laboral">
            <div><span>Trabajando</span><strong className="verde">{num(totalActual.trabajando)} días</strong></div>
            <div><span>Parada</span><strong>{num(totalActual.parada)} días</strong></div>
          </div>
          <p className="nota centro">Curso {actual.replace('/', '/20')}</p>

          <div className="cursos-cab"><h3>Cursos registrados</h3><span>{cursos.length} {cursos.length === 1 ? 'curso' : 'cursos'}</span></div>
          {cursos.map((c) => (
            <details key={c} className="curso-laboral" open={c === actual}>
              <summary>
                <span className="curso-nombre">{c.replace('/', '/20')}</span>
                {c === actual && <span className="etiqueta periodo-trabajo">En curso</span>}
                <span className="curso-dias"><span>{num(resumen[c].trabajando)} días trabajando</span><span>{num(resumen[c].parada)} días parada</span></span>
              </summary>
              <p className="cursos-cab-mini">Historial del curso</p>
              <ol className="linea-tiempo">
                {delCurso(c).map((p) => (
                  <li key={p.id} className={p.tipo}>
                    <div className="lt-texto">
                      <strong>{fechaCorta(p.desde)} – {p.hasta ? fechaCorta(p.hasta) : 'Actualmente'}</strong>
                      <small>{p.nota ? `${p.nota} · ` : ''}{num(dias(p))} días</small>
                    </div>
                    <span className={`etiqueta ${p.tipo === 'trabajando' ? 'periodo-trabajo' : 'periodo-parada'}`}>{p.tipo === 'trabajando' ? 'Trabajando' : 'Parada'}</span>
                    <button className="icono-boton" aria-label={`Borrar periodo desde ${fechaCorta(p.desde)}`} onClick={() => borrar(p.id)}><Icono nombre="cerrar" tam={16} /></button>
                  </li>
                ))}
                {!delCurso(c).length && <li className="vacio-lt"><small>Periodos que vienen del curso anterior.</small></li>}
              </ol>
            </details>
          ))}
        </>
      )}

      <details className="plegable" open={!periodos.length}>
        <summary>➕ Añadir nuevo periodo</summary>
        <div className="pildoras pequenas" role="tablist" aria-label="Tipo de periodo">
          {(['trabajando', 'parada'] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tipo === t} className={tipo === t ? 'activa' : ''} onClick={() => setTipo(t)}>
              {t === 'trabajando' ? 'Trabajando' : 'Parada en bolsa'}
            </button>
          ))}
        </div>
        <label className="campo">
          Desde
          <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </label>
        <label className="campo">
          Hasta <span className="opcional">(en blanco si sigue hoy)</span>
          <input type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} />
        </label>
        <label className="campo">
          Nota <span className="opcional">(opcional: centro, especialidad…)</span>
          <input value={nota} maxLength={80} onChange={(e) => setNota(e.target.value)} placeholder="Ej.: IES de Marchena, sustitución" />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="boton principal" onClick={guardar}>Guardar periodo</button>
      </details>
    </section>
  );
}
