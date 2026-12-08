// Gráficas sencillas en SVG (sin librerías: menos peso y más rápido en móviles).
import { useState } from 'react';
import { fechaCorta } from '../utilidades';

interface Punto { etiqueta: string; valor: number }

export function GraficaLinea({ puntos, titulo, invertida = true, textoVacio, referencia, desdeCero = false }: {
  puntos: Punto[]; titulo: string; invertida?: boolean; textoVacio?: string;
  /** El eje de abajo es el 0: al acercarse al nº 1 de la bolsa, la línea baja hasta el eje (petición de Nerea, 03-12). */
  desdeCero?: boolean;
  /** Línea horizontal discontinua (p. ej. «Tu nº»). */
  referencia?: { valor: number; etiqueta: string };
}) {
  // Al tocar un punto se ve su número y su fecha (petición de Nerea, 04-12).
  const [elegido, setElegido] = useState<number | null>(null);
  if (puntos.length < 2)
    return <p className="vacio">{textoVacio ?? 'Apunta tu número al menos dos días distintos para ver la gráfica.'}</p>;
  const W = 320, H = 160, M = { i: 44, d: 12, a: 12, b: 28 };
  const vals = puntos.map((p) => p.valor);
  const todos = referencia ? [...vals, referencia.valor] : vals;
  const min = desdeCero ? 0 : Math.min(...todos), max = Math.max(...todos);
  const rango = max - min || 1;
  const x = (i: number) => M.i + (i * (W - M.i - M.d)) / (puntos.length - 1);
  // Invertida: los números más bajos (mejor posición) aparecen más arriba.
  const y = (v: number) => (invertida ? M.a + ((v - min) / rango) * (H - M.a - M.b) : H - M.b - ((v - min) / rango) * (H - M.a - M.b));
  const d = puntos.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.valor)}`).join(' ');
  return (
    <figure className="grafica">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${titulo}: de ${vals[0]} a ${vals.at(-1)}`}>
        <line x1={M.i} x2={W - M.d} y1={y(min)} y2={y(min)} className="eje" />
        <line x1={M.i} x2={W - M.d} y1={y(max)} y2={y(max)} className="eje" />
        <text x={M.i - 6} y={y(min) + 4} textAnchor="end" className="txt">{min.toLocaleString('es-ES')}</text>
        <text x={M.i - 6} y={y(max) + 4} textAnchor="end" className="txt">{max.toLocaleString('es-ES')}</text>
        {referencia && (
          <>
            <line x1={M.i} x2={W - M.d} y1={y(referencia.valor)} y2={y(referencia.valor)} className="referencia" />
            <text x={W - M.d} y={y(referencia.valor) - 4} textAnchor="end" className="txt referencia-txt">{referencia.etiqueta}</text>
          </>
        )}
        <path d={d} className="linea" />
        {puntos.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.valor)} r={elegido === i ? 6 : 4} className={elegido === i ? 'punto elegido' : 'punto'} />)}
        {/* Zonas táctiles grandes e invisibles sobre cada punto. */}
        {puntos.map((p, i) => (
          <circle key={'t' + i} cx={x(i)} cy={y(p.valor)} r={12} fill="transparent" style={{ cursor: 'pointer' }}
            onClick={() => setElegido(elegido === i ? null : i)}>
            <title>{`${p.etiqueta}: ${p.valor.toLocaleString('es-ES')}`}</title>
          </circle>
        ))}
        {elegido !== null && puntos[elegido] && (() => {
          const p = puntos[elegido];
          const texto = `${p.etiqueta} · nº ${p.valor.toLocaleString('es-ES')}`;
          const ancho = texto.length * 6.2 + 14;
          const cx = Math.min(Math.max(x(elegido), M.i + ancho / 2), W - M.d - ancho / 2 + 10);
          const arriba = y(p.valor) - 30 >= 0;
          const cy = arriba ? y(p.valor) - 28 : y(p.valor) + 10;
          return (
            <g className="globo" pointerEvents="none">
              <rect x={cx - ancho / 2} y={cy} width={ancho} height={20} rx={6} />
              <text x={cx} y={cy + 14} textAnchor="middle">{texto}</text>
            </g>
          );
        })()}
        <text x={x(0)} y={H - 8} textAnchor="start" className="txt">{puntos[0].etiqueta}</text>
        <text x={x(puntos.length - 1)} y={H - 8} textAnchor="end" className="txt">{puntos.at(-1)!.etiqueta}</text>
      </svg>
      <figcaption>{titulo}</figcaption>
    </figure>
  );
}

/** Barras horizontales (p. ej. plazas por provincia). Las marcadas salen en verde fuerte. */
export function GraficaHorizontal({ datos, titulo, marcadas = [] }: { datos: Array<{ etiqueta: string; valor: number }>; titulo: string; marcadas?: string[] }) {
  const max = Math.max(...datos.map((d) => d.valor), 1);
  return (
    <figure className="grafica">
      <div className="barras-h" role="img" aria-label={`${titulo}: ${datos.map((d) => `${d.etiqueta} ${d.valor}`).join(', ')}`}>
        {datos.map((d) => (
          <div key={d.etiqueta} className={`barra-h-fila${marcadas.includes(d.etiqueta) ? ' marcada' : ''}`}>
            <span className="barra-h-etq">{d.etiqueta}</span>
            <span className="barra-h-pista"><span className="barra-h" style={{ width: `${(d.valor / max) * 100}%` }} /></span>
            <span className="barra-h-num">{d.valor}</span>
          </div>
        ))}
      </div>
      <figcaption>{titulo}</figcaption>
    </figure>
  );
}

export function GraficaBarras({ datos, titulo }: { datos: Array<{ fecha: string; valor: number }>; titulo: string }) {
  if (!datos.length) return <p className="vacio">Sin datos.</p>;
  const max = Math.max(...datos.map((d) => d.valor), 1);
  // Con muchas barras los números y fechas se montaban (Nerea, 08-12): cada barra tiene su hueco fijo y la
  // gráfica se desliza de lado (empieza mostrando las más recientes, a la derecha).
  const muchas = datos.length > 10;
  const deslizar = (el: HTMLDivElement | null) => {
    if (el && muchas) el.scrollLeft = el.scrollWidth;
  };
  return (
    <figure className="grafica">
      {muchas && <p className="nota pista-deslizar">← Desliza para ver las anteriores</p>}
      <div className={muchas ? 'barras muchas' : 'barras'} role="img" aria-label={titulo} ref={deslizar}>
        {datos.map((d) => (
          <div key={d.fecha} className="barra-col" title={`${fechaCorta(d.fecha)}: ${d.valor}`}>
            <span className="barra-num">{d.valor}</span>
            <div className="barra" style={{ height: `${(d.valor / max) * 100}%` }} />
            <span className="barra-fecha">{fechaCorta(d.fecha).slice(0, 5)}</span>
          </div>
        ))}
      </div>
      <figcaption>{titulo}</figcaption>
    </figure>
  );
}
