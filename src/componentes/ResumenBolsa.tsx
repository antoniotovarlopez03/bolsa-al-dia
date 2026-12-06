// Cuadro resumen «Mi bolsa» al inicio de Mis bolsas (petición de Nerea, 30-11-2026): orden general, situación
// hoy, cuántos puestos has bajado desde la última actualización, último nº alcanzado EN TODO EL CURSO (no en una
// convocatoria suelta) y situación por provincias.
import type { ReactNode } from 'react';
import type { BolsaSeguida } from '../datos/tipos';
import { type Datos, fechaCorta, hoyISO, num, puestoDe, ultimosDos, valorProvincia, valorSituacion } from '../utilidades';
import { PROVINCIAS, cursoDe, useHistorico } from './HistoricoBolsa';
import { Icono } from './Iconos';

function Cambio({ actual, anterior }: { actual?: number; anterior?: number }) {
  if (actual === undefined || anterior === undefined || actual === anterior) return null;
  const bajas = anterior - actual;
  return (
    <span className={`cambio ${bajas > 0 ? 'bueno' : 'malo'}`}>
      {/* Flecha y número, sin «bajas/subes» (petición de Nerea, 06-12): ↓ verde = mejor, ↑ rojo = peor. */}
      <Icono nombre={bajas > 0 ? 'bajar' : 'subir'} tam={14} /> {num(Math.abs(bajas))}
    </span>
  );
}

export function ResumenBolsa({ s, datos, selector }: { s: BolsaSeguida; datos: Datos; selector?: ReactNode }) {
  const regs = [...s.registros].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const orden = ultimosDos(regs, (r) => r.ordenEnBolsa);
  const situ = ultimosDos(regs, valorSituacion);
  const ultimaFecha = regs.at(-1)?.fecha;

  // Provincias: las que tienen número en SIPRI (o, si no, las elegidas por el docente).
  const conNumero = Object.keys(regs.at(-1)?.porProvincia ?? {});
  const provincias = conNumero.length ? conNumero : s.provincias;

  // Último número de orden adjudicado en todo el curso actual (en tus provincias, si las tienes elegidas).
  const historico = useHistorico(puestoDe(s.bolsaId));
  const curso = cursoDe(hoyISO());
  let alcanzado: number | undefined;
  // Último adjudicado del curso en CADA provincia (petición de Nerea: no es lo mismo en una provincia que en otra).
  const porProvincia = new Map<string, number>();
  if (historico) {
    const idx = new Set(s.provincias.map((p) => PROVINCIAS.indexOf(p)));
    for (const [fi, o, pi] of historico.filas) {
      if (cursoDe(historico.fechas[fi]) !== curso) continue;
      const np = PROVINCIAS[pi];
      if (np && o > (porProvincia.get(np) ?? 0)) porProvincia.set(np, o);
      if (s.provincias.length && !idx.has(pi)) continue;
      if (alcanzado === undefined || o > alcanzado) alcanzado = o;
    }
  }
  const [ini] = curso.split('/');
  const cursoLargo = `${ini}/${Number(ini) + 1}`;
  const nombre = datos.bolsa(s.bolsaId)?.nombre ?? s.bolsaId;

  return (
    <section className="tarjeta resumen-bolsa">
      <div className="resumen-cabecera">
        <h2>Mi bolsa</h2>
        {ultimaFecha ? <span className="etiqueta fuerte-suave">Actualizada {fechaCorta(ultimaFecha)}</span> : <span className="etiqueta">Sin datos</span>}
      </div>
      <p className="resumen-sub">{nombre.toUpperCase()} · {cursoLargo}</p>
      {selector}
      <div className="resumen-cifras">
        <div className="cifra">
          <span className="cifra-etiqueta">Orden general</span>
          <strong>{num(orden.actual)}</strong>
        </div>
        <div className="cifra">
          <span className="cifra-etiqueta">Situación hoy</span>
          <strong>{num(situ.actual)}</strong>
          <Cambio actual={situ.actual} anterior={situ.anterior} />
        </div>
        <div className="cifra destacada">
          <span className="cifra-etiqueta">Último alcanzado *</span>
          <strong>{historico === undefined ? '…' : num(alcanzado)}</strong>
          <span className="cifra-nota">en el curso{s.provincias.length ? ', en tus provincias' : ''}</span>
        </div>
      </div>
      {provincias.length > 0 && (
        <div className="resumen-provincias">
          <h3>Por provincias</h3>
          <div className="fila-provincia cabecera-provincias">
            <span>Provincia</span>
            <span>Tu situación</span>
            <span>Último adjudicado *</span>
          </div>
          {provincias.map((p) => {
            const v = ultimosDos(regs, valorProvincia(p));
            return (
              <div key={p} className="fila-provincia">
                <span>{p}</span>
                <span>
                  <strong>{num(v.actual)}</strong> <Cambio actual={v.actual} anterior={v.anterior} />
                </span>
                <span className="ultimo-prov">{historico === undefined ? '…' : num(porProvincia.get(p))}</span>
              </div>
            );
          })}
        </div>
      )}
      <p className="aviso-caja bloque">Estos números pueden no ser exactos en función de la adjudicación de los puestos voluntarios.</p>
      {/* Nota de Nerea (06-12), con sus palabras. */}
      <p className="nota">* Nota: El último número adjudicado no implica que todos los anteriores estén trabajando, puede deberse a saltos por puestos voluntarios o provincias.</p>
      {!ultimaFecha && <p className="nota">Aún no tienes tus números: pulsa el botón de abajo o ve a «Mis bolsas» → «Actualizar desde SIPRI».</p>}
    </section>
  );
}
