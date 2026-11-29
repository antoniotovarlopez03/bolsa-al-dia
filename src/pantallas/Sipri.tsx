import { useState } from 'react';
import type { SeccionSipri } from '../App';
import type { Convocatoria, FilaPlazas, Perfil } from '../datos/tipos';
import { Aviso, Fuente } from '../componentes/Comunes';
import { Icono } from '../componentes/Iconos';
import { ListaPlazas } from '../componentes/ListaPlazas';
import { esNueva } from '../vistos';
import { useDetalle } from '../datos/cargar';
import { GraficaBarras } from '../componentes/Graficas';
import { HistoricoBolsa } from '../componentes/HistoricoBolsa';
import {
  type Datos, baseDeZTS, esZTS, fechaLarga, num, puestoDe, puestosDeBolsa, sumarPlazas,
} from '../utilidades';

interface Props {
  perfil: Perfil;
  datos: Datos;
  seccion: SeccionSipri;
  setSeccion: (s: SeccionSipri) => void;
}

const SECCIONES: Array<[SeccionSipri, string]> = [
  ['convocatorias', 'Convocatorias'],
  ['adjudicaciones', 'Adjudicaciones'],
  ['historico', 'Histórico'],
  ['estadisticas', 'Estadísticas'],
];
type Listado = 'plazas' | 'adjudicados' | 'noCubiertas';
const MAX_FILAS = 60;
const LISTADOS_PLAZAS: Array<['plazas' | 'adjudicados' | 'noCubiertas', string]> = [
  ['plazas', 'Plazas convocadas'],
  ['adjudicados', 'Plazas adjudicadas'],
  ['noCubiertas', 'Plazas sin cubrir'],
];

export default function Sipri({ perfil, datos, seccion, setSeccion }: Props) {
  return (
    <>
      <header className="cabecera">
        <h1>Convocatorias</h1>
        <p className="sub">Plazas, adjudicaciones e histórico de SIPRI. Datos públicos, sin nombres de personas.</p>
      </header>
      <div className="pildoras" role="tablist">
        {SECCIONES.map(([id, t]) => (
          <button key={id} role="tab" aria-selected={seccion === id} className={seccion === id ? 'activa' : ''} onClick={() => setSeccion(id)}>{t}</button>
        ))}
      </div>
      {seccion === 'convocatorias' && <Convocatorias perfil={perfil} datos={datos} modo="convocatorias" />}
      {seccion === 'adjudicaciones' && <Convocatorias perfil={perfil} datos={datos} modo="adjudicaciones" />}
      {seccion === 'historico' && <Historicos perfil={perfil} datos={datos} />}
      {seccion === 'estadisticas' && <Estadisticas perfil={perfil} datos={datos} />}
    </>
  );
}

/** Histórico desde 2018 de cada especialidad seguida (sin las Z.T.S., que van con su especialidad). */
function Historicos({ perfil, datos }: { perfil: Perfil; datos: Datos }) {
  const bolsas = perfil.bolsas.filter((b) => !esZTS(puestoDe(b.bolsaId)));
  const [abierta, setAbierta] = useState(bolsas[0]?.bolsaId);
  const b = bolsas.find((x) => x.bolsaId === abierta) ?? bolsas[0];
  if (!b) return <p className="vacio">Elige tus especialidades en «Más».</p>;
  return (
    <>
      {bolsas.length > 1 && (
        <div className="pildoras pequenas" role="tablist">
          {bolsas.map((x) => (
            <button key={x.bolsaId} role="tab" aria-selected={b.bolsaId === x.bolsaId} className={b.bolsaId === x.bolsaId ? 'activa' : ''} onClick={() => setAbierta(x.bolsaId)}>
              {datos.bolsa(x.bolsaId)?.nombre ?? x.bolsaId}
            </button>
          ))}
        </div>
      )}
      <HistoricoBolsa key={b.bolsaId} puesto={puestoDe(b.bolsaId)} provincias={b.provincias} ordenPropio={[...b.registros].reverse().find((r) => r.ordenEnBolsa)?.ordenEnBolsa} />
    </>
  );
}

function Convocatorias({ perfil, datos, modo }: { perfil: Perfil; datos: Datos; modo: 'convocatorias' | 'adjudicaciones' }) {
  const [soloMias, setSoloMias] = useState(true);
  const listados: Listado[] = modo === 'convocatorias' ? ['plazas'] : ['adjudicados'];
  const lista = datos.convocatorias.slice().reverse().filter((c) => modo === 'convocatorias' || c.secciones.adjudicados);
  const [abierta, setAbierta] = useState<string | null>(lista[0]?.id ?? null);
  // Incluye las variantes Z.T.S. de cada especialidad (misma bolsa)
  const puestos = soloMias ? perfil.bolsas.flatMap((b) => puestosDeBolsa(baseDeZTS(puestoDe(b.bolsaId)))) : undefined;
  const prov = soloMias ? perfil.bolsas[0]?.provincias : undefined;

  if (!lista.length) return <p className="vacio">{modo === 'convocatorias' ? 'Todavía no hay convocatorias leídas.' : 'Todavía no hay adjudicaciones leídas.'}</p>;

  return (
    <>
      <label className="interruptor">
        <input type="checkbox" checked={soloMias} onChange={(e) => setSoloMias(e.target.checked)} />
        Solo mis especialidades y provincias
      </label>
      {lista.map((c) => (
        <article key={c.id} className="tarjeta">
          <button className="cabecera-plegable" aria-expanded={abierta === c.id} onClick={() => setAbierta(abierta === c.id ? null : c.id)}>
            <span>
              <strong>{modo === 'convocatorias' ? 'Convocatoria' : 'Adjudicación'} del {fechaLarga(c.fecha)}{modo === 'convocatorias' && esNueva(c.id) && <span className="etiqueta nueva">Nueva</span>}</strong>
              <small>{resumenLinea(c, listados, puestos, prov)}</small>
            </span>
            <Icono nombre="abajo" />
          </button>
          {abierta === c.id && <DetalleConvocatoria c={c} datos={datos} puestos={puestos} prov={prov} listados={listados} />}
        </article>
      ))}
    </>
  );
}

function resumenLinea(c: Convocatoria, listados: Listado[], puestos?: string[], prov?: string[]) {
  const s = c.secciones;
  const textos: Record<Listado, string> = { plazas: 'plazas', adjudicados: 'adjudicadas', noCubiertas: 'sin cubrir' };
  return listados
    .filter((k) => s[k])
    .map((k) => `${num(sumarPlazas(s[k]!.filas, puestos, prov).plazas)} ${textos[k]}`)
    .join(' · ') || 'Listado aún no publicado';
}

function DetalleConvocatoria({ c, datos, puestos, prov, listados }: { c: Convocatoria; datos: Datos; puestos?: string[]; prov?: string[]; listados: Listado[] }) {
  const nombre = (p: string) => datos.bolsa(`AND-${p}`)?.nombre ?? p;
  const s = c.secciones;
  const det = useDetalle(c.id);
  const convocados = s.convocados
    ? Object.entries(s.convocados.porPuesto).filter(([p]) => !puestos || puestos.includes(p)).sort((a, b) => b[1].convocados - a[1].convocados)
    : [];

  const TablaPlazas = ({ titulo, filas }: { titulo: string; filas?: FilaPlazas[] }) => {
    if (!filas) return null;
    const f = sumarPlazas(filas, puestos, prov).filas;
    return (
      <>
        <h3>{titulo}</h3>
        {f.length ? (
          <div className="tabla-scroll">
            <table className="tabla">
              <thead><tr><th>Especialidad</th><th>Provincia</th><th>Nº</th></tr></thead>
              <tbody>
                {f.slice(0, MAX_FILAS).map((r) => (
                  <tr key={r.puesto + r.provincia}><td>{nombre(r.puesto)}</td><td>{r.provincia}</td><td>{r.plazas}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="vacio">Ninguna.</p>}
        {f.length > MAX_FILAS && <p className="nota">Mostrando {MAX_FILAS} de {f.length} filas.</p>}
      </>
    );
  };

  return (
    <div className="detalle">
      {listados.includes('plazas') && s.convocados && (
        <>
          <h3>Números de orden convocados</h3>
          {convocados.length ? (
            <div className="tabla-scroll">
              <table className="tabla">
                <thead><tr><th>Especialidad</th><th>Del nº</th><th>Al nº</th></tr></thead>
                <tbody>
                  {convocados.slice(0, MAX_FILAS).map(([p, r]) => (
                    <tr key={p}><td>{nombre(p)}</td><td>{num(r.ordenMin)}</td><td>{num(r.ordenMax)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="vacio">No se convocó a nadie de tus bolsas.</p>}
        </>
      )}
      {LISTADOS_PLAZAS.filter(([k]) => listados.includes(k)).map(([k, titulo]) => {
        if (!s[k]) return null;
        const filasDet = det?.secciones[k]?.filas.filter(
          (p) => (!puestos || puestos.includes(p.puesto)) && (!prov?.length || (p.provincia && prov.includes(p.provincia))),
        );
        return filasDet ? (
          <div key={k}>
            <h3>{titulo}</h3>
            <ListaPlazas filas={filasDet} nombrePuesto={nombre} conEspecialidad={!puestos || puestos.length > 1} nueva={k === 'plazas' && esNueva(c.id)} />
          </div>
        ) : (
          <TablaPlazas key={k} titulo={titulo} filas={s[k]!.filas} />
        );
      })}
      {det === undefined && <p className="nota">Cargando el detalle de las plazas…</p>}
      {det === null && <p className="nota">De esta convocatoria solo hay totales: el detalle plaza a plaza se guarda desde el 26-11-2026.</p>}
      <Fuente fecha={c.fecha} />
    </div>
  );
}

function Estadisticas({ perfil, datos }: { perfil: Perfil; datos: Datos }) {
  const prov = perfil.bolsas[0]?.provincias;
  const conPlazas = datos.convocatorias.filter((c) => c.secciones.plazas);
  const conConv = datos.convocatorias.filter((c) => c.secciones.convocados);
  return (
    <>
      {conPlazas.length + conConv.length < 4 && (
        <Aviso tipo="info">
          Aún hay pocos datos: el robot empezó a guardar convocatorias el 24-11-2026. Las estadísticas mejorarán cada semana.
        </Aviso>
      )}
      {perfil.bolsas.map((s) => {
        const p = puestoDe(s.bolsaId);
        const plazas = conPlazas.map((c) => ({ fecha: c.fecha, valor: sumarPlazas(c.secciones.plazas!.filas, [p], prov).plazas }));
        const convocados = conConv.map((c) => ({ fecha: c.fecha, valor: c.secciones.convocados!.porPuesto[p]?.convocados ?? 0 }));
        const total = plazas.reduce((a, b) => a + b.valor, 0);
        return (
          <section key={s.bolsaId} className="tarjeta">
            <h2>{datos.bolsa(s.bolsaId)?.nombre ?? p}</h2>
            <GraficaBarras titulo="Plazas por convocatoria en tus provincias" datos={plazas} />
            <GraficaBarras titulo="Personas convocadas de esta bolsa" datos={convocados} />
            <div className="cifras">
              <div><span className="etq">Plazas en el periodo</span><span className="valor">{total}</span></div>
              <div>
                <span className="etq">Media por convocatoria</span>
                <span className="valor">{plazas.length ? (total / plazas.length).toLocaleString('es-ES', { maximumFractionDigits: 1 }) : '—'}</span>
              </div>
            </div>
            <Aviso>
              Estas cifras describen lo ocurrido. <strong>No son una previsión oficial</strong> ni indican cuándo te llamarán.
            </Aviso>
            <Fuente />
          </section>
        );
      })}
    </>
  );
}

