// «¿Qué vas a pedir?» y «Posible adjudicación» (peticiones de Nerea, 09-12-2026).
// - GlobitoPedir: al tocar una plaza de una convocatoria aún sin adjudicar sale un globito para añadirla a lo que vas a
//   pedir y elegir «Compartir con mis compañeros» o «Guardar solo para mí».
// - PosibleAdjudicacion: pestaña con tu lista (ordenar, quitar, compartir) y lo que piensan pedir los convocados que
//   la han compartido, con lo que se llevaría cada uno y lo que te quedaría libre. Orientativo, no oficial.
// Solo puede compartir quien está convocado (su número está en la lista de convocados de esa convocatoria).
import { useEffect, useMemo, useState } from 'react';
import type { BolsaSeguida, Convocatoria, DetallePlaza, Perfil } from '../datos/tipos';
import { useDetalle } from '../datos/cargar';
import { TEXTO_ESTADO, estaConvocado, guardarLista, leerPeticiones, simularReparto, useMisListas, type EstadoNoPide, type Peticion } from '../peticiones';
import { type Datos, baseDe, esVariante, fechaLarga, num, puestoDe } from '../utilidades';
import { Icono } from './Iconos';

const centroDe = (p?: DetallePlaza) => (p?.centro ?? 'Centro no indicado').replace(/^\s*\d{8}\s*-\s*/, '');
const lugarDe = (p?: DetallePlaza) => [p?.localidad, p?.provincia].filter(Boolean).join(' · ');

/** Bolsa seguida a la que pertenece una plaza (las variantes van con su especialidad). */
export const bolsaDePlaza = (perfil: Perfil, puesto: string) =>
  perfil.bolsas.find((b) => !esVariante(puestoDe(b.bolsaId)) && baseDe(puestoDe(b.bolsaId)) === baseDe(puesto));

/** Último número de orden apuntado y si se leyó de SIPRI dentro de la app. */
function miNumero(b: BolsaSeguida) {
  const ult = b.registros.filter((r) => r.ordenEnBolsa).sort((x, y) => x.fecha.localeCompare(y.fecha)).at(-1);
  return { orden: ult?.ordenEnBolsa, comprobado: ult?.deSipri === true };
}

/** Por qué no se puede compartir (o null si se puede). */
function motivoNoCompartir(c: Convocatoria, puesto: string, orden?: number) {
  if (!orden) return 'Para compartir necesitas tu número de orden: pulsa «Actualizar desde SIPRI» en Mis datos.';
  const e = estaConvocado(c, puesto, orden);
  if (e === 'sin-datos') return 'Aún no está publicada la lista de convocados: de momento solo puedes guardarla para ti.';
  if (e === 'no') return `Tu nº ${num(orden)} no está entre los convocados de esta convocatoria: no puedes compartir, pero sí guardarla para ti.`;
  return null;
}

/** Compartir es voluntario: lo que se publica y la marca de «comprobado». */
const NotaCompartir = ({ orden, comprobado }: { orden: number; comprobado: boolean }) => (
  <p className="nota">
    Se comparte tu nº {num(orden)}{comprobado ? ' (comprobado con SIPRI)' : ' (escrito a mano: saldrá sin la marca de comprobado)'} y tus plazas, sin tu nombre.
    Con tu número y tu especialidad alguien podría reconocerte. <a href="/privacidad.html" target="_blank" rel="noopener noreferrer">Privacidad</a>.
  </p>
);

interface PropsGlobito {
  c: Convocatoria;
  plaza: DetallePlaza;
  perfil: Perfil;
  cerrar: () => void;
  verAdjudicacion: () => void;
}

export function GlobitoPedir({ c, plaza, perfil, cerrar, verAdjudicacion }: PropsGlobito) {
  const miLista = useMisListas();
  const [estado, setEstado] = useState<{ ocupado?: boolean; error?: string; hecho?: string }>({});
  const b = bolsaDePlaza(perfil, plaza.puesto);
  const parar = (e: React.MouseEvent) => e.stopPropagation();

  if (!b)
    return (
      <div className="globito" role="dialog" onClick={parar}>
        <p>Esta plaza no es de tus especialidades: solo puedes pedir plazas de las bolsas que sigues.</p>
        <div className="botones"><button className="boton" onClick={cerrar}>Cerrar</button></div>
      </div>
    );

  const puesto = puestoDe(b.bolsaId);
  const lista = miLista(c.id, puesto);
  const { orden, comprobado } = miNumero(b);
  const motivo = motivoNoCompartir(c, puesto, orden);
  const pos = lista.plazas.indexOf(plaza.id);

  const guardar = async (plazas: number[], compartida: boolean, hecho: string) => {
    setEstado({ ocupado: true });
    try {
      await guardarLista(c.id, puesto, plazas, compartida, orden, comprobado);
      setEstado({ hecho });
    } catch (e) {
      setEstado({ error: (e as Error).message });
    }
  };
  const anadir = (compartida: boolean) => {
    const plazas = [...lista.plazas, plaza.id];
    guardar(plazas, compartida, `Añadida como nº ${plazas.length} de tu lista, ${compartida ? 'compartida con tus compañeros' : 'guardada solo para ti'}.`);
  };

  return (
    <div className="globito" role="dialog" aria-label="Añadir a lo que vas a pedir" onClick={parar}>
      {estado.hecho ? (
        <>
          <p>{estado.hecho}</p>
          <div className="botones">
            <button className="boton principal" onClick={verAdjudicacion}>Ver posible adjudicación</button>
            <button className="boton" onClick={cerrar}>Cerrar</button>
          </div>
        </>
      ) : pos >= 0 ? (
        <>
          <p>Es la nº {pos + 1} de lo que vas a pedir ({lista.compartida ? 'compartida con tus compañeros' : 'solo para ti'}).</p>
          <div className="botones">
            <button className="boton peligro" disabled={estado.ocupado} onClick={() => guardar(lista.plazas.filter((x) => x !== plaza.id), lista.compartida, 'Quitada de tu lista.')}>Quitar de mi lista</button>
            <button className="boton" onClick={verAdjudicacion}>Ver posible adjudicación</button>
            <button className="boton" onClick={cerrar}>Cerrar</button>
          </div>
        </>
      ) : lista.compartida && !lista.estado ? (
        <>
          <p>¿La añades a lo que vas a pedir? Tu lista está compartida con tus compañeros.</p>
          <div className="botones">
            <button className="boton principal" disabled={estado.ocupado} onClick={() => anadir(true)}>Añadir a mi lista</button>
            <button className="boton" onClick={cerrar}>Cancelar</button>
          </div>
        </>
      ) : (
        <>
          <p>¿Quieres añadirla a lo que vas a pedir?{lista.plazas.length > 0 && ` Ya tienes ${lista.plazas.length} ${lista.plazas.length === 1 ? 'plaza' : 'plazas'} en tu lista.`}</p>
          {lista.estado && <p className="nota">Habías indicado «{TEXTO_ESTADO[lista.estado]}». Si la añades, se quita esa marca.</p>}
          <div className="botones">
            <button className="boton principal" disabled={estado.ocupado || !!motivo} onClick={() => anadir(true)}>Compartir con mis compañeros</button>
            <button className="boton" disabled={estado.ocupado} onClick={() => anadir(false)}>Guardar solo para mí</button>
          </div>
          {motivo ? <p className="nota">{motivo}</p> : <NotaCompartir orden={orden!} comprobado={comprobado} />}
        </>
      )}
      {estado.error && <p className="error" role="alert">{estado.error}</p>}
    </div>
  );
}

/** Convocatorias con plazas publicadas y aún sin adjudicar (la más reciente primero). */
export const pendientesDeAdjudicar = (datos: Datos) => datos.convocatorias.filter((c) => c.secciones.plazas && !c.secciones.adjudicados).reverse();

export function PosibleAdjudicacion({ perfil, datos, irAConvocatorias }: { perfil: Perfil; datos: Datos; irAConvocatorias: () => void }) {
  const pendientes = pendientesDeAdjudicar(datos);
  const [id, setId] = useState(pendientes[0]?.id);
  const c = pendientes.find((x) => x.id === id) ?? pendientes[0];
  const det = useDetalle(c?.id);
  if (!c) return <p className="vacio">Ahora no hay ninguna convocatoria pendiente de adjudicar.</p>;
  const bolsas = perfil.bolsas.filter((b) => !esVariante(puestoDe(b.bolsaId)));

  return (
    <>
      {pendientes.length > 1 && (
        <div className="pildoras pequenas" role="tablist">
          {pendientes.map((x) => (
            <button key={x.id} role="tab" aria-selected={x.id === c.id} className={x.id === c.id ? 'activa' : ''} onClick={() => setId(x.id)}>{fechaLarga(x.fecha)}</button>
          ))}
        </div>
      )}
      <p className="nota">
        Convocatoria del {fechaLarga(c.fecha)}. Lo que piensan pedir los convocados que lo han compartido, sin nombres, y qué se llevaría cada uno por orden de número.
        <strong> Es orientativo, no oficial:</strong> no todo el mundo lo comparte y cada uno puede cambiar su lista.
      </p>
      {det === undefined && <p className="nota">Cargando las plazas…</p>}
      {det === null && <p className="vacio">No hay detalle de plazas de esta convocatoria.</p>}
      {det && bolsas.map((b) => {
        const plazas = det.secciones.plazas?.filas.filter((p) => baseDe(p.puesto) === baseDe(puestoDe(b.bolsaId))) ?? [];
        if (!plazas.length) return null;
        return <TarjetaBolsa key={b.bolsaId} c={c} b={b} nombre={datos.bolsa(b.bolsaId)?.nombre ?? puestoDe(b.bolsaId)} plazas={plazas} irAConvocatorias={irAConvocatorias} />;
      })}
      {det && !bolsas.some((b) => det.secciones.plazas?.filas.some((p) => baseDe(p.puesto) === baseDe(puestoDe(b.bolsaId)))) && (
        <p className="vacio">En esta convocatoria no hay plazas de tus especialidades.</p>
      )}
    </>
  );
}

function TarjetaBolsa({ c, b, nombre, plazas, irAConvocatorias }: { c: Convocatoria; b: BolsaSeguida; nombre: string; plazas: DetallePlaza[]; irAConvocatorias: () => void }) {
  const puesto = puestoDe(b.bolsaId);
  const lista = useMisListas()(c.id, puesto);
  const { orden, comprobado } = miNumero(b);
  const motivo = motivoNoCompartir(c, puesto, orden);
  const [otras, setOtras] = useState<Peticion[] | null | 'error'>(null);
  const [estado, setEstado] = useState<{ ocupado?: boolean; error?: string }>({});
  const [abiertas, setAbiertas] = useState<number[]>([]);

  const cargar = () => {
    setOtras(null);
    leerPeticiones(c.id, puesto).then(setOtras, () => setOtras('error'));
  };
  useEffect(cargar, [c.id, puesto, lista.compartida]);

  const porId = useMemo(() => new Map(plazas.map((p) => [p.id, p])), [plazas]);
  const plazasN = useMemo(() => new Map(plazas.map((p) => [p.id, p.n || 1])), [plazas]);
  // Solo cuentan las listas de números convocados en esta convocatoria.
  const peticiones = (Array.isArray(otras) ? otras : []).filter((p) => estaConvocado(c, puesto, p.orden) === 'si');
  const esMia = (p: Peticion) => lista.compartida && p.orden === orden;
  const { reparto } = simularReparto(peticiones, plazasN);
  const delante = orden ? peticiones.filter((p) => p.orden < orden && !esMia(p)) : [];
  const libresParaMi = simularReparto(delante, plazasN).libres;

  const guardar = async (plazasNuevas: number[], compartida: boolean) => {
    setEstado({ ocupado: true });
    try {
      await guardarLista(c.id, puesto, plazasNuevas, compartida, orden, comprobado);
      setEstado({});
      if (lista.compartida || compartida) cargar();
    } catch (e) {
      setEstado({ error: (e as Error).message });
    }
  };
  const noPido = async (e: EstadoNoPide) => {
    setEstado({ ocupado: true });
    try {
      await guardarLista(c.id, puesto, [], true, orden, comprobado, e);
      setEstado({});
      cargar();
    } catch (err) {
      setEstado({ error: (err as Error).message });
    }
  };
  const mover = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= lista.plazas.length) return;
    const s = [...lista.plazas];
    [s[i], s[j]] = [s[j], s[i]];
    guardar(s, lista.compartida);
  };

  return (
    <section className="tarjeta que-pides">
      <h2>{nombre}</h2>
      {orden ? (
        <p className="pides-estado">
          Tu nº {num(orden)}:{' '}
          {estaConvocado(c, puesto, orden) === 'si' ? <span className="etiqueta comprobado">✔ Convocado en esta convocatoria</span>
            : estaConvocado(c, puesto, orden) === 'no' ? <span className="etiqueta">No está entre los convocados</span>
            : <span className="etiqueta">Convocados aún sin publicar</span>}
        </p>
      ) : <p className="nota">Apunta tu número de orden («Actualizar desde SIPRI» en Mis datos) para ver qué te quedaría.</p>}

      <h3>Lo que vas a pedir</h3>
      {lista.estado ? (
        <div className="aviso-caja info">
          <Icono nombre="info" />
          <div>
            Has indicado: <strong>{TEXTO_ESTADO[lista.estado]}</strong>. Lo ven tus compañeros (sin tu nombre), para saber que tu número no se llevará plaza.
            <div className="botones"><button className="boton" disabled={estado.ocupado} onClick={() => guardar([], false)}>Deshacer</button></div>
          </div>
        </div>
      ) : !lista.plazas.length ? (
        <>
          <p className="vacio">Aún no has elegido plazas. En «Convocatorias», toca una plaza para añadirla.</p>
          <button className="boton" onClick={irAConvocatorias}>Ir a Convocatorias</button>
        </>
      ) : (
        <>
          <p className="nota">{lista.compartida ? 'Compartida con tus compañeros.' : 'Guardada solo para ti (nadie más la ve).'}</p>
          <ol className="pides-orden elegidas">
            {lista.plazas.map((id, i) => (
              <li key={id}>
                <span>{centroDe(porId.get(id))} <small>{lugarDe(porId.get(id))}</small></span>
                <span className="pides-mover">
                  <button aria-label="Subir" disabled={i === 0 || estado.ocupado} onClick={() => mover(i, -1)}>↑</button>
                  <button aria-label="Bajar" disabled={i === lista.plazas.length - 1 || estado.ocupado} onClick={() => mover(i, 1)}>↓</button>
                  <button aria-label="Quitar" disabled={estado.ocupado} onClick={() => guardar(lista.plazas.filter((x) => x !== id), lista.compartida)}>✕</button>
                </span>
              </li>
            ))}
          </ol>
          <div className="botones">
            {lista.compartida
              ? <button className="boton" disabled={estado.ocupado} onClick={() => guardar(lista.plazas, false)}>Dejar de compartir</button>
              : <button className="boton principal" disabled={estado.ocupado || !!motivo} onClick={() => guardar(lista.plazas, true)}>Compartir con mis compañeros</button>}
          </div>
          {!lista.compartida && (motivo ? <p className="nota">{motivo}</p> : <NotaCompartir orden={orden!} comprobado={comprobado} />)}
        </>
      )}
      {!lista.estado && !motivo && (
        <div className="pides-no-pido">
          <p className="nota">
            ¿No vas a pedir plazas? Indícalo para que tus compañeros sepan que tu número no se llevará ninguna (sin tu nombre).
            {lista.plazas.length > 0 && ' Se quitará tu lista de plazas.'}
          </p>
          <div className="botones">
            {(Object.keys(TEXTO_ESTADO) as EstadoNoPide[]).map((e) => (
              <button key={e} className="boton" disabled={estado.ocupado} onClick={() => noPido(e)}>
                {e === 'no-participa' ? 'No participo en la convocatoria' : 'Me declaro activo no disponible'}
              </button>
            ))}
          </div>
        </div>
      )}
      {estado.error && <p className="error" role="alert">{estado.error}</p>}

      {orden && lista.plazas.length > 0 && Array.isArray(otras) && (
        <div className="aviso-caja info">
          <Icono nombre="info" />
          <div>
            Por delante de tu nº {num(orden)} han compartido {delante.length} {delante.length === 1 ? 'convocado' : 'convocados'}. Con lo que han puesto,
            {(() => {
              const quedan = lista.plazas.filter((id) => (libresParaMi.get(id) ?? 0) > 0);
              return quedan.length
                ? <> la primera de tus plazas que seguiría libre es <strong>{centroDe(porId.get(quedan[0]))}</strong> ({lugarDe(porId.get(quedan[0]))}).</>
                : <> ninguna de tus plazas quedaría libre.</>;
            })()}
          </div>
        </div>
      )}

      <h3>Lo que van a pedir los convocados</h3>
      {otras === null && <p className="nota">Cargando…</p>}
      {otras === 'error' && <p className="nota">No se ha podido cargar. <button className="enlace" onClick={cargar}>Reintentar</button></p>}
      {Array.isArray(otras) && !reparto.length && <p className="vacio">Todavía ningún convocado ha compartido lo que va a pedir.</p>}
      {reparto.length > 0 && (
        <ol className="lista-pides">
          {reparto.map(({ peticion: p, plaza }, i) => {
            const yo = esMia(p);
            const tras = orden !== undefined && !yo && p.orden > orden;
            const abierta = abiertas.includes(i);
            return (
              <li key={`${p.orden}-${i}`} className={`${yo ? 'yo' : ''}${tras ? ' detras' : ''}`}>
                <div className="pides-cabecera">
                  <strong>Nº {num(p.orden)}</strong>
                  {yo && <span className="etiqueta fuerte">Tú</span>}
                  {p.comprobado
                    ? <span className="etiqueta comprobado" title="Número leído de SIPRI dentro de la app">✔ Comprobado con SIPRI</span>
                    : <span className="etiqueta">Escrito a mano</span>}
                  {p.estado && <span className="etiqueta aviso">{TEXTO_ESTADO[p.estado]}</span>}
                </div>
                {p.estado ? <div className="pides-plaza">No se llevará ninguna plaza</div> : <>
                <div className="pides-plaza">
                  {plaza !== null ? <>Se llevaría: <strong>{centroDe(porId.get(plaza))}</strong> <small>{lugarDe(porId.get(plaza))}</small></> : `Ninguna de ${yo ? 'tus' : 'sus'} plazas quedaría libre`}
                </div>
                <button className="enlace" aria-expanded={abierta} onClick={() => setAbiertas((a) => (abierta ? a.filter((x) => x !== i) : [...a, i]))}>
                  {abierta ? 'Ocultar' : 'Ver'} {p.plazas.length === 1 ? (yo ? 'tu plaza' : 'su plaza') : `${yo ? 'tus' : 'sus'} ${p.plazas.length} plazas`}
                </button>
                {abierta && (
                  <ol className="pides-orden">
                    {p.plazas.map((id) => <li key={id}>{centroDe(porId.get(id))} <small>{lugarDe(porId.get(id))}</small></li>)}
                  </ol>
                )}
                </>}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
