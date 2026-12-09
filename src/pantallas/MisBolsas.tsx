import { ConectarSipri } from '../componentes/ConectarSipri';
import { useEffect, useState, type ReactNode, Fragment } from 'react';
import { paso } from '../diag';
import { URL_SIPRI } from '../datos/catalogo';
import { PROVINCIAS_AND, type BolsaSeguida, type Disponibilidad, type Perfil, type RegistroPosicion } from '../datos/tipos';
import {
  Ayuda, Cambio, TEXTO_ORDEN, TEXTO_PROVINCIAS, TEXTO_TIEMPO_REAL,
} from '../componentes/Comunes';
import { GraficaLinea } from '../componentes/Graficas';
import { Icono } from '../componentes/Iconos';
import { EvolucionAdjudicados } from '../componentes/HistoricoBolsa';
import {
  type Datos, avancePorMes, fechaCorta, hoyISO, nombreMes, num, puestoDe, serie, fusionarRegistro,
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
      </header>


      <ConectarSipri perfil={perfil} setPerfil={setPerfil} />

      {/* «Situación actual» quitada (petición de Nerea, 01-12): ya está en «Mis datos». */}
      {perfil.bolsas.every((s) => !s.registros.length) && <p className="nota">Aún no tienes tus números: usa el botón de arriba.</p>}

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
    const nuevo: RegistroPosicion = { fecha, ordenEnBolsa: o, situacionTrasAdjudicacion: t, situacionTiempoReal: r, ...(o !== undefined ? { deSipri: false } : {}) }; // número escrito a mano: ya no cuenta como «comprobado con SIPRI»
    if (Object.keys(porProvincia ?? {}).length) nuevo.porProvincia = porProvincia;
    actualizar((x) => ({ ...x, registros: fusionarRegistro(x.registros, nuevo) }));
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


      {/* Petición de Nerea (06-12): la situación provisional «a fecha de…» de SIPRI, solo para verla.
          Las gráficas y «Mis datos» usan la de tiempo real. */}
      {(() => {
        const ult = [...regs].reverse().find((r) => r.situacionTrasAdjudicacion !== undefined);
        if (!ult) return null;
        const provs = Object.entries(ult.porProvincia ?? {});
        return (
          <section className="tarjeta">
            <h2>Situación en bolsa a fecha de {fechaCorta(ult.fechaProvisional ?? ult.fecha)}</h2>
            <p className="bolsa-vista">{nombreBolsa}</p>
            <p style={{ fontSize: '2rem', fontWeight: 700, margin: '4px 0' }}>{num(ult.situacionTrasAdjudicacion)}</p>
            {provs.length > 0 && <p className="nota">{provs.map(([p, v]) => `${p} ${num(v)}`).join(' · ')}</p>}
          </section>
        );
      })()}

      <section className="tarjeta">
        <h2>Mi disponibilidad</h2>
        <select className="selector" value={s.disponibilidad} onChange={(e) => actualizar((x) => ({ ...x, disponibilidad: e.target.value as Disponibilidad }))}>
          {Object.entries(DISPONIBILIDAD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <p className="nota">Solo para tu referencia. Los cambios oficiales se solicitan en SIPRI.</p>
      </section>

      {/* Todo agrupado en «Evolución de mi situación» (petición de Nerea, 01-12): gráfica, meses y posiciones. */}
      <section className="tarjeta">
        <h2 className="titulo-grande">Evolución de mi situación</h2>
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
          titulo={`Evolución en bolsa por fecha desde que hay registros${serieVista === 'general' ? '' : ` (${serieVista})`}`}
          puntos={serie(regs, lectorSerie)}
          invertida={false}
          desdeCero
        />

      {mesesGeneral.length > 0 && (
        <details className="plegable">
          <summary>Avance por meses</summary>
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
        </details>
      )}

      {regs.length > 0 && (
        <details className="plegable">
          <summary>Historial de mis posiciones</summary>
          <div className="tabla-scroll">
            <table className="tabla">
              <thead>
                <tr><th>Fecha</th><th>Orden</th><th>Situación</th><th><span className="oculto">Borrar</span></th></tr>
              </thead>
              <tbody>
                {regs.slice().reverse().map((r) => {
                  const prev = regs.filter((x) => x.fecha < r.fecha && valorSituacion(x) !== undefined).at(-1);
                  // Mini tabla de provincias en el orden de siempre (petición de Nerea, 06-12).
                  const provsFila = PROVINCIAS_AND.filter((p) => r.porProvincia?.[p] !== undefined);
                  return (
                    <Fragment key={r.fecha}>
                    <tr className={provsFila.length ? 'sin-linea' : undefined}>
                      <td>{fechaCorta(r.fecha)}</td>
                      <td>{num(r.ordenEnBolsa)}</td>
                      <td>
                        {num(valorSituacion(r))} <Cambio actual={valorSituacion(r)} anterior={prev && valorSituacion(prev)} />
                      </td>
                      <td><button className="icono-boton" aria-label={`Borrar registro del ${fechaCorta(r.fecha)}`} onClick={() => borrarRegistro(r.fecha)}><Icono nombre="cerrar" tam={18} /></button></td>
                    </tr>
                    {provsFila.length > 0 && (
                      <tr className="fila-provincias">
                        <td colSpan={4}>
                          <div className="mini-provincias">
                            {provsFila.map((p) => (
                              <span key={p}><span>{p}</span><b>{num(r.porProvincia![p])}</b></span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      )}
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
          Situación provisional a fecha <span className="opcional">(opcional)</span>
          <input inputMode="numeric" value={trasAdj} onChange={(e) => setTrasAdj(soloDigitos(e.target.value))} placeholder="Ej.: 37" />
        </label>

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


/** ↓ 24 en verde (mejor: menos gente delante); ↑ en rojo. Sin «bajas/subes» (petición de Nerea, 06-12). */
function CeldaAvance({ a }: { a?: number }) {
  if (a === undefined) return <span className="nota">—</span>;
  if (a === 0) return <span className="nota">sin cambios</span>;
  return (
    <span className={`cambio ${a > 0 ? 'bueno' : 'malo'}`}>
      <Icono nombre={a > 0 ? 'bajar' : 'subir'} tam={14} /> {num(Math.abs(a))}
    </span>
  );
}
