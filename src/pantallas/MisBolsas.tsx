import { ConectarSipri } from '../componentes/ConectarSipri';
import { ResumenBolsa } from '../componentes/ResumenBolsa';
import { useEffect, useState, type ReactNode } from 'react';
import { paso } from '../diag';
import { URL_SIPRI } from '../datos/catalogo';
import { PROVINCIAS_AND, type BolsaSeguida, type Disponibilidad, type Perfil, type RegistroPosicion } from '../datos/tipos';
import {
  Ayuda, Cambio, TEXTO_ORDEN, TEXTO_PROVINCIAS, TEXTO_TIEMPO_REAL, TEXTO_TRAS_ADJ,
} from '../componentes/Comunes';
import { GraficaLinea } from '../componentes/Graficas';
import { Icono } from '../componentes/Iconos';
import { EvolucionAdjudicados } from '../componentes/HistoricoBolsa';
import {
  type Datos, avancePorMes, fechaCorta, hoyISO, nombreMes, num, puestoDe, serie, ultimosDos, valorOrden,
  valorProvincia,
  valorSituacion, baseDe, esVariante,
} from '../utilidades';

const DISPONIBILIDAD: Record<Disponibilidad, string> = {
  'no-indicado': 'Sin indicar',
  activo: 'Activo (puedo ser convocado)',
  trabajando: 'Trabajando ahora',
  'activo-no-disponible': 'Activo no disponible',
  inactivo: 'Inactivo',
};

interface Props {
  perfil: Perfil;
  datos: Datos;
  setPerfil: (p: Perfil) => void;
}

export default function MisBolsas({ perfil, datos, setPerfil }: Props) {
  useEffect(() => paso('Mis bolsas: montada'), []);
  const [abierta, setAbierta] = useState(perfil.bolsas[0]?.bolsaId);

  const actualizar = (id: string, cambio: (s: BolsaSeguida) => BolsaSeguida) =>
    setPerfil({ ...perfil, bolsas: perfil.bolsas.map((s) => (s.bolsaId === id ? cambio(s) : s)) });

  // Pestañas para elegir bolsa (se repiten dentro de cada tarjeta para cambiar sin subir).
  const selector =
    perfil.bolsas.length > 1 ? (
      <div className="pildoras apiladas" role="tablist" aria-label="Elegir bolsa">
        {perfil.bolsas.map((s) => (
          <button key={s.bolsaId} role="tab" aria-selected={abierta === s.bolsaId} className={abierta === s.bolsaId ? 'activa' : ''} onClick={() => setAbierta(s.bolsaId)}>
            {datos.bolsa(s.bolsaId)?.nombre ?? s.bolsaId}
          </button>
        ))}
      </div>
    ) : null;
  return (
    <>
      <header className="cabecera">
        <h1>Mis bolsas</h1>
        <p className="sub">Tu posición en cada bolsa y por dónde va.</p>
      </header>

      {perfil.bolsas.filter((s) => s.bolsaId === abierta).map((s) => (
        <ResumenBolsa key={s.bolsaId} s={s} datos={datos} selector={selector} />
      ))}


      <ConectarSipri perfil={perfil} setPerfil={setPerfil} />

      <section className="tarjeta">
        <h2>Situación actual</h2>
        <div className="tabla-scroll">
          <table className="tabla">
            <thead><tr><th>Especialidad</th><th>Orden</th><th>Situación hoy</th><th>Provincias</th></tr></thead>
            <tbody>
              {perfil.bolsas.map((s) => {
                const o = ultimosDos(s.registros, valorOrden);
                const t = ultimosDos(s.registros, valorSituacion);
                const ult = [...s.registros].reverse().find((r) => r.porProvincia && Object.keys(r.porProvincia).length);
                const provs = ult ? Object.entries(ult.porProvincia!).map(([k, v]) => `${k} ${num(v)}`).join(' · ') : '—';
                return (
                  <tr key={s.bolsaId} onClick={() => setAbierta(s.bolsaId)} style={{ cursor: 'pointer' }}>
                    <td>{datos.bolsa(s.bolsaId)?.nombre ?? s.bolsaId}</td>
                    <td>{num(o.actual)}</td>
                    <td>{num(t.actual)} <Cambio actual={t.actual} anterior={t.anterior} /></td>
                    <td className="celda-provincias">{provs}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="nota">«Situación hoy» es tu situación en tiempo real (o, si no la tienes, la de la última adjudicación).</p>
        {perfil.bolsas.every((s) => !s.registros.length) && <p className="nota">Aún no tienes tus números: usa el botón de arriba.</p>}
      </section>


      {perfil.bolsas.filter((s) => s.bolsaId === abierta).map((s) => (
        <DetalleBolsa key={s.bolsaId} s={s} datos={datos} actualizar={(c) => actualizar(s.bolsaId, c)} selector={selector} />
      ))}
    </>
  );
}

function DetalleBolsa({ s, datos, actualizar, selector }: { s: BolsaSeguida; datos: Datos; actualizar: (c: (s: BolsaSeguida) => BolsaSeguida) => void; selector?: ReactNode }) {
  const nombreBolsa = datos.bolsa(s.bolsaId)?.nombre ?? s.bolsaId;
  useEffect(() => paso(`detalle ${s.bolsaId}`), [s.bolsaId]);
  const [orden, setOrden] = useState('');
  const [trasAdj, setTrasAdj] = useState('');
  const [real, setReal] = useState('');
  const [provs, setProvs] = useState<Record<string, string>>({});
  const [fecha, setFecha] = useState(hoyISO());
  const [error, setError] = useState('');
  const [guardado, setGuardado] = useState(false);
  const [serieVista, setSerieVista] = useState('general');

  const regs = [...s.registros].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const provinciasForm: string[] = s.provincias.length ? s.provincias : [...PROVINCIAS_AND];
  const soloDigitos = (v: string) => v.replace(/\D/g, '').slice(0, 6);

  const guardar = () => {
    const aNum = (v: string) => (v ? Number(v) : undefined);
    const o = aNum(orden), t = aNum(trasAdj), r = aNum(real);
    const porProvincia = Object.fromEntries(
      Object.entries(provs).filter(([, v]) => v).map(([p, v]) => [p, Number(v)]),
    ) as RegistroPosicion['porProvincia'];
    const todos = [o, t, r, ...Object.values(porProvincia ?? {})];
    if (todos.every((n) => n === undefined)) return setError('Escribe al menos un número.');
    if (todos.some((n) => n !== undefined && (!Number.isInteger(n) || n < 1 || n > 200000)))
      return setError('Los números deben ser enteros positivos.');
    setError('');
    const nuevo: RegistroPosicion = { fecha, ordenEnBolsa: o, situacionTrasAdjudicacion: t, situacionTiempoReal: r };
    if (Object.keys(porProvincia ?? {}).length) nuevo.porProvincia = porProvincia;
    actualizar((x) => ({ ...x, registros: [...x.registros.filter((g) => g.fecha !== fecha), nuevo] }));
    setOrden('');
    setTrasAdj('');
    setReal('');
    setProvs({});
    setGuardado(true);
  };

  // Provincias con algún número apuntado (para la gráfica y el historial).
  const provConDatos = PROVINCIAS_AND.filter((p) => regs.some((r) => r.porProvincia?.[p] !== undefined));
  const lectorSerie = serieVista === 'general' ? valorSituacion : valorProvincia(serieVista);
  const mesesGeneral = avancePorMes(regs, valorSituacion);

  const borrarRegistro = (f: string) => actualizar((x) => ({ ...x, registros: x.registros.filter((g) => g.fecha !== f) }));

  const puesto = puestoDe(s.bolsaId);

  return (
    <>
      {esVariante(puesto) && datos.bolsa(`AND-${baseDe(puesto)}`) && (
        <p className="aviso-caja bloque">Este puesto no tiene bolsa propia: se cubre con la bolsa de «{datos.bolsa(`AND-${baseDe(puesto)}`)?.nombre}». Te recomendamos seguir esa especialidad (en «Más» → «Cambiar especialidades»): verás también estas plazas y tu número de orden.</p>
      )}


      <section className="tarjeta">
        <h2>Evolución de mi situación</h2>
        <p className="bolsa-vista">{nombreBolsa}</p>
        {selector}
        {provConDatos.length > 0 && (
          <div className="pildoras pequenas" role="tablist" aria-label="Elegir qué situación ver">
            {['general', ...provConDatos].map((p) => (
              <button key={p} role="tab" aria-selected={serieVista === p} className={serieVista === p ? 'activa' : ''} onClick={() => setSerieVista(p)}>
                {p === 'general' ? 'General' : p}
              </button>
            ))}
          </div>
        )}
        <GraficaLinea
          titulo={`Personas por delante${serieVista === 'general' ? '' : ` en ${serieVista}`} (cuanto más bajo, más cerca)`}
          puntos={serie(regs, lectorSerie)}
        />
      </section>

      {mesesGeneral.length > 0 && (
        <details className="tarjeta plegable-tarjeta">
          <summary>Ver avance por meses</summary>
          {mesesGeneral[0].avance > 0 && (
            <p className="destacado-mes">
              En {nombreMes(mesesGeneral[0].mes).split(' ')[0]} has bajado <strong>{num(mesesGeneral[0].avance)} {mesesGeneral[0].avance === 1 ? 'puesto' : 'puestos'}</strong>
              {provConDatos.length > 0 && (() => {
                const p = provConDatos.map((pr) => ({ pr, a: avancePorMes(regs, valorProvincia(pr)).find((m) => m.mes === mesesGeneral[0].mes)?.avance ?? 0 }))
                  .filter((x) => x.a > 0).map((x) => `${x.a} en ${x.pr}`);
                return p.length ? ` (${p.join(', ')})` : '';
              })()}
              .
            </p>
          )}
          <div className="tabla-scroll">
            <table className="tabla">
              <thead>
                <tr><th>Mes</th><th>General</th>{provConDatos.map((p) => <th key={p}>{p}</th>)}</tr>
              </thead>
              <tbody>
                {mesesGeneral.map((m) => (
                  <tr key={m.mes}>
                    <td>{nombreMes(m.mes)}</td>
                    <td><CeldaAvance a={m.avance} /></td>
                    {provConDatos.map((p) => (
                      <td key={p}><CeldaAvance a={avancePorMes(regs, valorProvincia(p)).find((x) => x.mes === m.mes)?.avance} /></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="nota">Puestos que has bajado cada mes (por ejemplo, del 100 al 50 son 50 puestos), según los números que apuntas. Cuantas más veces los apuntes, más exacto.</p>
        </details>
      )}

      {regs.length > 0 && (
        <details className="tarjeta plegable-tarjeta">
          <summary>Ver historial de mis posiciones</summary>
          <div className="tabla-scroll">
            <table className="tabla">
              <thead>
                <tr><th>Fecha</th><th>Orden</th><th>Situación</th><th>Provincias</th><th><span className="oculto">Borrar</span></th></tr>
              </thead>
              <tbody>
                {regs.slice().reverse().map((r) => {
                  const prev = regs.filter((x) => x.fecha < r.fecha && valorSituacion(x) !== undefined).at(-1);
                  const textoProv = Object.entries(r.porProvincia ?? {}).map(([p, v]) => `${p} ${v}`).join(' · ');
                  return (
                    <tr key={r.fecha}>
                      <td>{fechaCorta(r.fecha)}</td>
                      <td>{num(r.ordenEnBolsa)}</td>
                      <td>
                        {num(valorSituacion(r))} <Cambio actual={valorSituacion(r)} anterior={prev && valorSituacion(prev)} />
                      </td>
                      <td className="celda-provincias">{textoProv || '—'}</td>
                      <td><button className="icono-boton" aria-label={`Borrar registro del ${fechaCorta(r.fecha)}`} onClick={() => borrarRegistro(r.fecha)}><Icono nombre="cerrar" tam={18} /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      )}

      <section className="tarjeta">
        <h2>Mi disponibilidad</h2>
        <select className="selector" value={s.disponibilidad} onChange={(e) => actualizar((x) => ({ ...x, disponibilidad: e.target.value as Disponibilidad }))}>
          {Object.entries(DISPONIBILIDAD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <p className="nota">Solo para tu referencia. Los cambios oficiales se solicitan en SIPRI.</p>
      </section>

      <EvolucionAdjudicados nombre={nombreBolsa} selector={selector} puesto={puesto} provincias={s.provincias} ordenPropio={[...s.registros].reverse().find((r) => r.ordenEnBolsa)?.ordenEnBolsa} />

      <details className="tarjeta plegable-tarjeta">
        <summary>Prefiero escribir mis números a mano — {nombreBolsa}</summary>
        {selector && <p className="nota">Para escribir los de otra bolsa, elígela aquí:</p>}
        {selector}
        <p className="nota">
          Míralos en <a href={URL_SIPRI} target="_blank" rel="noopener noreferrer">SIPRI</a> → acceso con tu usuario → consulta de bolsas y escríbelos aquí. Bolsa Sur nunca conoce tu usuario ni tu contraseña.
        </p>
        <p className="nota">Escríbelos tal cual aparecen en SIPRI. Puedes dejar en blanco los que no veas.</p>

        <label className="campo">
          Orden en bolsa
          <input inputMode="numeric" value={orden} onChange={(e) => setOrden(soloDigitos(e.target.value))} placeholder="Ej.: 603" />
        </label>
        <Ayuda titulo="¿Qué es el orden en bolsa?">{TEXTO_ORDEN}</Ayuda>

        <label className="campo">
          Situación en tiempo real
          <input inputMode="numeric" value={real} onChange={(e) => setReal(soloDigitos(e.target.value))} placeholder="Ej.: 40" />
        </label>
        <Ayuda titulo="¿Qué es la situación en tiempo real?">{TEXTO_TIEMPO_REAL}</Ayuda>

        <label className="campo">
          Situación tras la última adjudicación <span className="opcional">(opcional)</span>
          <input inputMode="numeric" value={trasAdj} onChange={(e) => setTrasAdj(soloDigitos(e.target.value))} placeholder="Ej.: 37" />
        </label>
        <Ayuda titulo="¿Qué es la situación tras la última adjudicación?">{TEXTO_TRAS_ADJ}</Ayuda>

        <fieldset className="grupo">
          <legend>Situación por provincias</legend>
          <div className="rejilla-provincias">
            {provinciasForm.map((p) => (
              <label key={p} className="campo-provincia">
                <span>{p}</span>
                <input
                  inputMode="numeric"
                  value={provs[p] ?? ''}
                  onChange={(e) => setProvs({ ...provs, [p]: soloDigitos(e.target.value) })}
                  placeholder="—"
                  aria-label={`Situación en ${p}`}
                />
              </label>
            ))}
          </div>
          <Ayuda titulo="¿De dónde saco estos números?">{TEXTO_PROVINCIAS}</Ayuda>
        </fieldset>

        <label className="campo">
          Fecha de la consulta
          <input type="date" value={fecha} max={hoyISO()} onChange={(e) => setFecha(e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        {guardado && !error && <p className="exito" role="status"><Icono nombre="check" tam={18} /> Guardado en este dispositivo.</p>}
        <button className="boton principal" onClick={guardar}>Guardar</button>
      </details>

    </>
  );
}


/** «bajas 24 puestos» en verde (mejor: menos gente delante); «subes» en rojo. */
function CeldaAvance({ a }: { a?: number }) {
  if (a === undefined) return <span className="nota">—</span>;
  if (a === 0) return <span className="nota">sin cambios</span>;
  return (
    <span className={`cambio ${a > 0 ? 'bueno' : 'malo'}`}>
      {a > 0 ? `bajas ${num(a)} ${a === 1 ? 'puesto' : 'puestos'}` : `subes ${num(-a)} ${a === -1 ? 'puesto' : 'puestos'}`}
    </span>
  );
}
