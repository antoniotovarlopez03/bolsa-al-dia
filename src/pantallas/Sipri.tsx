import { useState } from 'react';
import type { SeccionSipri } from '../App';
import { PROVINCIAS_AND, type Convocatoria, type DetallePlaza, type FilaPlazas, type Perfil } from '../datos/tipos';
import { Aviso, Fuente } from '../componentes/Comunes';
import { Icono } from '../componentes/Iconos';
import { ListaPlazas } from '../componentes/ListaPlazas';
import { esNueva } from '../vistos';
import { useDetalle } from '../datos/cargar';
import { GraficaBarras, GraficaHorizontal } from '../componentes/Graficas';
import { HistoricoBolsa } from '../componentes/HistoricoBolsa';
import { ResumenTrimestre } from '../componentes/ResumenTrimestre';
import { GlobitoPedir, PosibleAdjudicacion, bolsaDePlaza } from '../componentes/PosibleAdjudicacion';
import { useMisListas } from '../peticiones';
import {
  type Datos, baseDe, esApoyo, esVariante, fechaLarga, num, puestoDe, puestosDeBolsa, sumarPlazas,
} from '../utilidades';

interface Props {
  perfil: Perfil;
  datos: Datos;
  seccion: SeccionSipri;
  setSeccion: (s: SeccionSipri) => void;
}

const SECCIONES: Array<[SeccionSipri, string]> = [
  ['convocatorias', 'Convocatorias'],
  ['convocados', 'Convocados'],
  ['adjudicacion', 'Posible adjudicación'],
  ['historico', 'Histórico'],
  ['estadisticas', 'Estadísticas'],
  ['resumen', 'Resumen del trimestre'],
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
        <h1>Seguimiento</h1>
        <p className="sub">Convocatorias, convocados, histórico y estadísticas de SIPRI. Datos públicos, sin nombres de personas.</p>
      </header>
      <div className="pildoras" role="tablist">
        {SECCIONES.map(([id, t]) => (
          <button
            key={id}
            role="tab"
            aria-selected={seccion === id}
            className={seccion === id ? 'activa' : ''}
            // Con 5 pestañas no caben en el móvil: la elegida se desplaza a la vista.
            ref={seccion === id ? (el) => el?.parentElement?.scrollTo({ left: el.offsetLeft - 40, behavior: 'smooth' }) : undefined}
            onClick={() => setSeccion(id)}
          >{t}</button>
        ))}
      </div>
      {seccion === 'convocatorias' && <Convocatorias perfil={perfil} datos={datos} modo="convocatorias" verAdjudicacion={() => { setSeccion('adjudicacion'); window.scrollTo(0, 0); }} />}
      {seccion === 'adjudicacion' && <PosibleAdjudicacion perfil={perfil} datos={datos} irAConvocatorias={() => { setSeccion('convocatorias'); window.scrollTo(0, 0); }} />}
      {seccion === 'convocados' && <Convocados perfil={perfil} datos={datos} />}
      {seccion === 'historico' && (
        <>
          <Historicos perfil={perfil} datos={datos} />
          <HistorialConvocatorias perfil={perfil} datos={datos} />
        </>
      )}
      {seccion === 'estadisticas' && <Estadisticas perfil={perfil} datos={datos} />}
      {seccion === 'resumen' && <ResumenTrimestre perfil={perfil} datos={datos} />}
    </>
  );
}

/** Convocados: solo la convocatoria más reciente, con los números de orden convocados (sin recuento ni histórico). */
function Convocados({ perfil, datos }: { perfil: Perfil; datos: Datos }) {
  const [soloMias, setSoloMias] = useState(true);
  const conv = [...datos.convocatorias].reverse().find((c) => c.secciones.convocados);
  if (!conv) return <p className="vacio">Todavía no hay convocados leídos.</p>;
  const puestos = soloMias ? perfil.bolsas.flatMap((b) => puestosDeBolsa(baseDe(puestoDe(b.bolsaId)), datos.catalogo.map((x) => x.puesto))) : undefined;
  const filas = Object.entries(conv.secciones.convocados!.porPuesto)
    .filter(([p]) => !puestos || puestos.includes(p))
    .sort((a, b) => (datos.bolsa(`AND-${a[0]}`)?.nombre ?? a[0]).localeCompare(datos.bolsa(`AND-${b[0]}`)?.nombre ?? b[0], 'es'));
  return (
    <>
      <label className="interruptor">
        <input type="checkbox" checked={soloMias} onChange={(e) => setSoloMias(e.target.checked)} />
        Solo mis especialidades
      </label>
      <section className="tarjeta">
        <h2>Convocados del {fechaLarga(conv.fecha)}</h2>
        <p className="nota">Números de orden convocados en la última convocatoria.</p>
        {filas.length ? (
          <div className="tabla-scroll">
            <table className="tabla">
              {/* Convocatorias recuperadas del histórico: el PDF no trae el nº de orden, solo cuántas personas. */}
              {filas.every(([, f]) => f.ordenMin == null) ? (
                <>
                  <thead><tr><th>Especialidad</th><th>Convocados</th></tr></thead>
                  <tbody>
                    {filas.map(([p, f]) => (
                      <tr key={p}><td>{datos.bolsa(`AND-${p}`)?.nombre ?? p}</td><td>{num(f.convocados)}</td></tr>
                    ))}
                  </tbody>
                </>
              ) : (
              <>
              <thead><tr><th>Especialidad</th><th>Del nº</th><th>Al nº</th></tr></thead>
              <tbody>
                {filas.map(([p, f]) => (
                  <tr key={p}><td>{datos.bolsa(`AND-${p}`)?.nombre ?? p}</td><td>{num(f.ordenMin)}</td><td>{num(f.ordenMax)}</td></tr>
                ))}
              </tbody>
              </>
              )}
            </table>
          </div>
        ) : <p className="vacio">No se convocó a nadie de tus especialidades.</p>}
        <Fuente fecha={conv.fecha} />
      </section>
    </>
  );
}

/** Historial de convocatorias: por fecha, plazas convocadas y adjudicadas en tus especialidades y provincias. */
// Filtro por especialidad y provincia (petición de Nerea, 30-11): por defecto las tuyas, pero se puede
// elegir cualquier especialidad del catálogo o todas, y cualquier provincia o todas.
function useFiltro(perfil: Perfil, datos: Datos) {
  const primera = perfil.bolsas.find((b) => !esVariante(puestoDe(b.bolsaId)))?.bolsaId ?? 'mias';
  const [esp, setEsp] = useState<string>(primera);
  const [pro, setPro] = useState<string>('mias');
  const todosPuestos = datos.catalogo.map((x) => x.puesto);
  const puestos =
    esp === 'todas' ? undefined
    : esp === 'mias' ? perfil.bolsas.flatMap((b) => puestosDeBolsa(baseDe(puestoDe(b.bolsaId)), todosPuestos))
    : puestosDeBolsa(baseDe(puestoDe(esp)), todosPuestos);
  const misProv = perfil.bolsas[0]?.provincias ?? [];
  const prov = pro === 'todas' ? undefined : pro === 'mias' ? (misProv.length ? misProv : undefined) : [pro];
  const mias = perfil.bolsas.filter((b) => !esVariante(puestoDe(b.bolsaId)));
  const otras = datos.catalogo.filter((b) => !esVariante(b.puesto) && !mias.some((m) => m.bolsaId === b.id)).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const controles = (
    <div className="filtros">
      <label className="campo compacto">
        Especialidad
        <select value={esp} onChange={(e) => setEsp(e.target.value)}>
          {mias.length > 1 && <option value="mias">Todas mis especialidades</option>}
          {mias.map((b) => <option key={b.bolsaId} value={b.bolsaId}>{datos.bolsa(b.bolsaId)?.nombre ?? b.bolsaId}</option>)}
          <option value="todas">Todas las especialidades</option>
          <optgroup label="Otras especialidades">
            {otras.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}
          </optgroup>
        </select>
      </label>
      <label className="campo compacto">
        Provincia
        <select value={pro} onChange={(e) => setPro(e.target.value)}>
          <option value="mias">Mis provincias</option>
          <option value="todas">Todas las provincias</option>
          {PROVINCIAS_AND.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
      </label>
    </div>
  );
  return { puestos, prov, controles };
}

function HistorialConvocatorias({ perfil, datos }: { perfil: Perfil; datos: Datos }) {
  const { puestos, prov, controles } = useFiltro(perfil, datos);
  const celda = (c: Convocatoria, k: 'plazas' | 'adjudicados') => (c.secciones[k] ? num(sumarPlazas(c.secciones[k]!.filas, puestos, prov).plazas) : '—');
  return (
    <section className="tarjeta">
      <h2>Historial de convocatorias</h2>
      {controles}
      <div className="tabla-scroll">
        <table className="tabla">
          <thead><tr><th>Fecha</th><th>Plazas*</th><th>Adjudicadas*</th></tr></thead>
          <tbody>
            {[...datos.convocatorias].reverse().map((c) => (
              <tr key={c.id}><td>{fechaLarga(c.fecha)}</td><td>{celda(c, 'plazas')}</td><td>{celda(c, 'adjudicados')}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="nota">* De la especialidad y provincia elegidas. «—» = aún no publicado.</p>
    </section>
  );
}

/** Histórico desde 2018 de cada especialidad seguida (sin las Z.T.S., que van con su especialidad). */
function Historicos({ perfil, datos }: { perfil: Perfil; datos: Datos }) {
  const bolsas = perfil.bolsas.filter((b) => !esVariante(puestoDe(b.bolsaId)) && !esApoyo(puestoDe(b.bolsaId)));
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
      <HistoricoBolsa key={b.bolsaId} puesto={puestoDe(b.bolsaId)} provincias={b.provincias} ordenPropio={[...b.registros].sort((x, y) => x.fecha.localeCompare(y.fecha)).reverse().find((r) => r.ordenEnBolsa)?.ordenEnBolsa} />
    </>
  );
}

function Convocatorias({ perfil, datos, modo, verAdjudicacion }: { perfil: Perfil; datos: Datos; modo: 'convocatorias'; verAdjudicacion: () => void }) {
  const { puestos, prov, controles } = useFiltro(perfil, datos);
  const listados: Listado[] = modo === 'convocatorias' ? ['plazas'] : ['adjudicados'];
  const lista = datos.convocatorias.slice().reverse().filter((c) => modo === 'convocatorias' || c.secciones.adjudicados);
  const [abierta, setAbierta] = useState<string | null>(lista[0]?.id ?? null);

  if (!lista.length) return <p className="vacio">{modo === 'convocatorias' ? 'Todavía no hay convocatorias leídas.' : 'Todavía no hay adjudicaciones leídas.'}</p>;

  return (
    <>
      {controles}
      {lista.map((c) => (
        <article key={c.id} className="tarjeta">
          <button className="cabecera-plegable" aria-expanded={abierta === c.id} onClick={() => setAbierta(abierta === c.id ? null : c.id)}>
            <span>
              <strong className="titulo-conv">{modo === 'convocatorias' ? 'Convocatoria' : 'Adjudicación'} del {fechaLarga(c.fecha)}{modo === 'convocatorias' && esNueva(c.id) && <span className="etiqueta nueva">Nueva</span>}</strong>
              <small>{resumenLinea(c, listados, puestos, prov)}</small>
            </span>
            <Icono nombre="abajo" />
          </button>
          {abierta === c.id && <DetalleConvocatoria perfil={perfil} c={c} datos={datos} puestos={puestos} prov={prov} listados={listados} verAdjudicacion={verAdjudicacion} />}
        </article>
      ))}
    </>
  );
}

function resumenLinea(c: Convocatoria, listados: Listado[], puestos?: string[], prov?: string[]) {
  const s = c.secciones;
  // «1 plaza» / «1 adjudicada» en singular.
  const textos: Record<Listado, [string, string]> = { plazas: ['plaza', 'plazas'], adjudicados: ['adjudicada', 'adjudicadas'], noCubiertas: ['sin cubrir', 'sin cubrir'] };
  return listados
    .filter((k) => s[k])
    .map((k) => {
      const n = sumarPlazas(s[k]!.filas, puestos, prov).plazas;
      return `${num(n)} ${textos[k][n === 1 ? 0 : 1]}`;
    })
    .join(' · ') || 'Listado aún no publicado';
}

function DetalleConvocatoria({ perfil, c, datos, puestos, prov, listados, verAdjudicacion }: { perfil: Perfil; c: Convocatoria; datos: Datos; puestos?: string[]; prov?: string[]; listados: Listado[]; verAdjudicacion: () => void }) {
  const nombre = (p: string) => datos.bolsa(`AND-${p}`)?.nombre ?? p;
  const s = c.secciones;
  const det = useDetalle(c.id);
  const miLista = useMisListas();
  // «¿Qué vas a pedir?»: solo mientras la convocatoria no está adjudicada.
  const sePuedePedir = listados.includes('plazas') && !s.adjudicados;
  const enMiLista = (p: DetallePlaza) => {
    const b = bolsaDePlaza(perfil, p.puesto);
    return b ? miLista(c.id, puestoDe(b.bolsaId)).plazas.indexOf(p.id) + 1 : 0;
  };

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
      {LISTADOS_PLAZAS.filter(([k]) => listados.includes(k)).map(([k, titulo]) => {
        if (!s[k]) return null;
        const filasDet = det?.secciones[k]?.filas.filter(
          (p) => (!puestos || puestos.includes(p.puesto)) && (!prov?.length || (p.provincia && prov.includes(p.provincia))),
        );
        return filasDet ? (
          <div key={k}>
            <h3>{titulo}</h3>
            {k === 'plazas' && sePuedePedir && filasDet.length > 0 && <p className="nota">Toca una plaza para añadirla a lo que vas a pedir.</p>}
            <ListaPlazas
              filas={filasDet}
              nombrePuesto={nombre}
              conEspecialidad={!puestos || puestos.length > 1}
              nueva={k === 'plazas' && esNueva(c.id)}
              globito={k === 'plazas' && sePuedePedir ? (p, cerrar) => <GlobitoPedir c={c} plaza={p} perfil={perfil} cerrar={cerrar} verAdjudicacion={verAdjudicacion} /> : undefined}
              enMiLista={k === 'plazas' && sePuedePedir ? enMiLista : undefined}
            />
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
      {perfil.bolsas.filter((s) => esApoyo(puestoDe(s.bolsaId))).length > 0 && (
        <Aviso tipo="info">
          Los puestos de <strong>apoyo</strong> no tienen bolsa propia (se cubren con varias bolsas), así que no tienen estadísticas. Sus plazas sí salen en «Convocatorias».
        </Aviso>
      )}
      {perfil.bolsas.filter((s) => !esApoyo(puestoDe(s.bolsaId))).map((s) => {
        const p = puestoDe(s.bolsaId);
        const plazas = conPlazas.map((c) => ({ fecha: c.fecha, valor: sumarPlazas(c.secciones.plazas!.filas, [p], prov).plazas }));
        // Dónde han salido las plazas, por provincia (petición de Nerea, 30-11); sin la barra de personas convocadas.
        const porProvincia = PROVINCIAS_AND.map((pr) => ({
          etiqueta: pr,
          valor: conPlazas.reduce((a, c) => a + sumarPlazas(c.secciones.plazas!.filas, [p], [pr]).plazas, 0),
        })).sort((a, b) => b.valor - a.valor);
        const total = plazas.reduce((a, b) => a + b.valor, 0);
        return (
          <section key={s.bolsaId} className="tarjeta">
            <h2>{datos.bolsa(s.bolsaId)?.nombre ?? p}</h2>
            <GraficaBarras titulo="Plazas por convocatoria en tus provincias" datos={plazas} />
            <GraficaHorizontal titulo="Plazas por provincia (todas las convocatorias)" datos={porProvincia} marcadas={prov ?? []} />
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

