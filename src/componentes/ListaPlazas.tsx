// Lista de plazas concretas con sus características (dato público, sin personas).
import { lazy, Suspense, useState, type ReactNode } from 'react';
import type { DetallePlaza } from '../datos/tipos';
import { alternarFavorito, codigoCentro, useFavoritos } from '../favoritos';
import { fechaCorta, normalizar } from '../utilidades';
import { Icono } from './Iconos';

const PARTICIPACION: Record<string, string> = { O: 'Obligatoria', V: 'Voluntaria' };
const PASO = 25;
const MapaPlazas = lazy(() => import('./MapaPlazas'));

/** "41700105 - I.E.S. Albero" → { codigo: "41700105", nombre: "I.E.S. Albero" } */
function separarCentro(c?: string) {
  const m = /^\s*(\d{8})\s*-\s*(.+)$/.exec(c ?? '');
  return m ? { codigo: m[1], nombre: m[2] } : { codigo: '', nombre: c ?? 'Centro no indicado' };
}

interface Props {
  filas: DetallePlaza[];
  nombrePuesto: (codigo: string) => string;
  /** Mostrar la especialidad en cada plaza (si la lista mezcla varias). */
  conEspecialidad?: boolean;
  vacio?: string;
  /** Convocatoria publicada desde la última visita: etiqueta «Nueva». */
  nueva?: boolean;
  /** «¿Qué vas a pedir?» (Nerea, 09-12-2026): al tocar una plaza sale este globito. */
  globito?: (p: DetallePlaza, cerrar: () => void) => ReactNode;
  /** Puesto de la plaza en mi lista (1, 2…) o 0 si no está. */
  enMiLista?: (p: DetallePlaza) => number;
}

export function ListaPlazas({ filas, nombrePuesto, conEspecialidad = true, vacio = 'Ninguna plaza.', nueva = false, globito, enMiLista }: Props) {
  const [visibles, setVisibles] = useState(PASO);
  const [tocada, setTocada] = useState<number | null>(null);
  const [buscar, setBuscar] = useState('');
  const [part, setPart] = useState<'todas' | 'O' | 'V'>('todas');
  const [vista, setVista] = useState<'lista' | 'mapa'>('lista');
  const [soloFav, setSoloFav] = useState(false);
  const favoritos = useFavoritos();
  if (!filas.length) return <p className="vacio">{vacio}</p>;

  const f = normalizar(buscar.trim());
  const lista = filas.filter(
    (p) =>
      (part === 'todas' || p.part === part) &&
      (!soloFav || favoritos.includes(codigoCentro(p.centro))) &&
      (!f || normalizar(`${p.centro} ${p.localidad} ${p.provincia} ${nombrePuesto(p.puesto)} ${p.obs ?? ''}`).includes(f)),
  );
  const cuenta = (c: 'O' | 'V') => filas.filter((p) => p.part === c).reduce((s, p) => s + p.n, 0);
  const hayAmbas = cuenta('O') > 0 && cuenta('V') > 0;
  const hayMapa = filas.some((p) => p.lat != null);
  const enFavoritos = filas.filter((p) => favoritos.includes(codigoCentro(p.centro))).reduce((s, p) => s + p.n, 0);

  return (
    <div className="lista-plazas">
      {hayAmbas && (
        <div className="pildoras pequenas" role="tablist" aria-label="Filtrar por participación">
          {([['todas', 'Todas'], ['O', `Obligatorias (${cuenta('O')})`], ['V', `Voluntarias (${cuenta('V')})`]] as const).map(([k, t]) => (
            <button key={k} role="tab" aria-selected={part === k} className={part === k ? 'activa' : ''} onClick={() => { setPart(k); setVisibles(PASO); }}>
              {t}
            </button>
          ))}
        </div>
      )}
      {(enFavoritos > 0 || soloFav) && (
        <button className={`boton-favoritos${soloFav ? ' activa' : ''}`} aria-pressed={soloFav} onClick={() => { setSoloFav(!soloFav); setVisibles(PASO); }}>
          <Icono nombre="estrella" tam={18} /> Solo mis centros favoritos ({enFavoritos})
        </button>
      )}
      {filas.length > 8 && (
        <label className="campo compacto">
          <span className="oculto">Buscar centro o localidad</span>
          <input type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar centro o localidad…" />
        </label>
      )}
      {hayMapa && (
        <div className="pildoras pequenas" role="tablist" aria-label="Ver como">
          {([['lista', 'Lista'], ['mapa', 'Mapa']] as const).map(([k, t]) => (
            <button key={k} role="tab" aria-selected={vista === k} className={vista === k ? 'activa' : ''} onClick={() => setVista(k)}>
              {t}
            </button>
          ))}
        </div>
      )}
      {vista === 'mapa' && hayMapa ? (
        <Suspense fallback={<p className="nota">Cargando mapa…</p>}>
          <MapaPlazas filas={lista} nombrePuesto={nombrePuesto} conEspecialidad={conEspecialidad} favoritos={favoritos} />
          {f && !lista.length && <p className="vacio">Ningún centro coincide con la búsqueda.</p>}
        </Suspense>
      ) : (
      <>
      <ul>
        {lista.slice(0, visibles).map((p) => {
          const centro = separarCentro(p.centro);
          const cod = codigoCentro(p.centro);
          const fav = favoritos.includes(cod);
          const posicion = enMiLista?.(p) ?? 0;
          return (
            <li
              key={`${p.id}-${p.puesto}`}
              className={`plaza${globito ? ' tocable' : ''}${posicion ? ' en-mi-lista' : ''}`}
              onClick={globito ? () => setTocada(tocada === p.id ? null : p.id) : undefined}
            >
              <div className="plaza-cabecera">
                <strong>{centro.nombre}</strong>
                <span className="plaza-acciones">
                  {posicion > 0 && <span className="etiqueta comprobado" title="Puesto en lo que vas a pedir">Mi nº {posicion}</span>}
                  {p.n > 1 && <span className="etiqueta fuerte">{p.n} plazas</span>}
                  {cod && (
                    <button
                      className={`estrella-fav${fav ? ' activa' : ''}`}
                      aria-pressed={fav}
                      aria-label={fav ? `Quitar ${centro.nombre} de favoritos` : `Guardar ${centro.nombre} en favoritos`}
                      title={fav ? 'Quitar de favoritos' : 'Guardar centro en favoritos'}
                      onClick={(e) => { e.stopPropagation(); alternarFavorito(cod); }}
                    >
                      <Icono nombre="estrella" tam={22} />
                    </button>
                  )}
                </span>
              </div>
              <div className="plaza-lugar">
                {[p.localidad, p.provincia].filter(Boolean).join(' · ')}
                {centro.codigo && <span className="codigo"> · Código {centro.codigo}</span>}
              </div>
              {conEspecialidad && <div className="plaza-especialidad">{nombrePuesto(p.puesto)}</div>}
              <div className="etiquetas">
                {nueva && <span className="etiqueta nueva">Nueva</span>}
                {p.part && PARTICIPACION[p.part] && (
                  <span className={`etiqueta ${p.part === 'O' ? 'obligatoria' : 'voluntaria'}`}>{PARTICIPACION[p.part]}</span>
                )}
                {p.tipo && <span className="etiqueta">{p.tipo}</span>}
                {p.cese && <span className="etiqueta">Cese previsto {fechaCorta(p.cese)}</span>}
                {p.obs?.split(/\.\s*/).map((o) => o.trim()).filter(Boolean).map((o) => (
                  <span key={o} className="etiqueta info">{o.charAt(0) + o.slice(1).toLowerCase()}</span>
                ))}
                {p.motivo && <span className="etiqueta aviso">{p.motivo.toLowerCase()}</span>}
              </div>
              {globito && tocada === p.id && globito(p, () => setTocada(null))}
            </li>
          );
        })}
      </ul>
      {(f || soloFav) && !lista.length && <p className="vacio">Ningún centro coincide.</p>}
      <p className="nota">
        {Math.min(visibles, lista.length)} de {lista.length} {lista.length === 1 ? 'plaza' : 'plazas'}
      </p>
      {lista.length > visibles && (
        <button className="boton" onClick={() => setVisibles(visibles + PASO)}>
          <Icono nombre="abajo" tam={20} /> Ver más plazas
        </button>
      )}
      </>
      )}
    </div>
  );
}
