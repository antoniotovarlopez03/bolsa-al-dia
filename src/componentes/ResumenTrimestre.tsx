// «Resumen del trimestre» (idea de Nerea, 13-12-2026): plazas adjudicadas y último número de cada bolsa en el
// periodo, con tus especialidades primero. Los datos salen de scripts/resumen-trimestre.mjs (solo cifras de SIPRI).
import { useEffect, useState } from 'react';
import { PROVINCIAS_AND, type Perfil } from '../datos/tipos';
import { BASE_DATOS } from '../nativo';
import { Aviso, Fuente } from './Comunes';
import { GraficaHorizontal } from './Graficas';
import { type Datos, baseDe, esApoyo, fechaLarga, num, puestoDe } from '../utilidades';

const RESUMEN = '2026-t1';
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

interface BolsaResumen {
  n: number;
  porProv: Record<string, number>;
  ultimo: number | null;
  ultimoProv: Record<string, number>;
  vaPor: number | null;
  vaPorProv: Record<string, number>;
}
interface Resumen {
  titulo: string;
  desde: string;
  hasta: string;
  convocatorias: number;
  total: number;
  porMes: Record<string, number>;
  porProvincia: Record<string, number>;
  bolsas: Record<string, BolsaResumen>;
}

export function ResumenTrimestre({ perfil, datos }: { perfil: Perfil; datos: Datos }) {
  const [r, setR] = useState<Resumen | null | 'error'>(null);
  useEffect(() => {
    fetch(`${BASE_DATOS()}/datos/and/resumenes/${RESUMEN}.json`, { cache: 'no-cache' })
      .then((x) => (x.ok ? x.json() : Promise.reject(x.status)))
      .then(setR, () => setR('error'));
  }, []);
  if (r === null) return <p className="nota">Cargando el resumen…</p>;
  if (r === 'error') return <Aviso>No se ha podido cargar el resumen. Prueba de nuevo más tarde.</Aviso>;

  const nombre = (p: string) => datos.catalogo.find((b) => b.puesto === p)?.nombre ?? p;
  const misProv = perfil.bolsas[0]?.provincias ?? [];
  const mias = [...new Set(perfil.bolsas.map((b) => baseDe(puestoDe(b.bolsaId))).filter((p) => !esApoyo(p)))];
  const top = (pref: string, k: number) =>
    Object.entries(r.bolsas).filter(([p]) => p.startsWith(pref) && /^\d+$/.test(p)).sort((a, b) => b[1].n - a[1].n).slice(0, k);
  const tablaTop = (titulo: string, filas: Array<[string, BolsaResumen]>) => (
    <section className="tarjeta">
      <h2>{titulo}</h2>
      <div className="tabla-scroll">
        <table className="tabla">
          <thead><tr><th>Especialidad</th><th>Plazas</th><th>Último adjudicado*</th><th>Va por ≈**</th></tr></thead>
          <tbody>
            {filas.map(([p, b]) => (
              <tr key={p} className={mias.includes(p) ? 'marcada' : ''}><td>{nombre(p)}</td><td>{num(b.n)}</td><td>{num(b.ultimo)}</td><td>{num(b.vaPor)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );

  return (
    <>
      <section className="tarjeta">
        <h2>{r.titulo}</h2>
        <p className="nota">Del {fechaLarga(r.desde)} al {fechaLarga(r.hasta)} · todas las bolsas de Andalucía</p>
        <div className="cifras">
          <div><span className="etq">Plazas adjudicadas</span><span className="valor">{num(r.total)}</span></div>
          <div><span className="etq">Convocatorias</span><span className="valor">{r.convocatorias}</span></div>
        </div>
      </section>

      {mias.map((p) => {
        const b = r.bolsas[p];
        return (
          <section key={p} className="tarjeta">
            <h2>{nombre(p)}</h2>
            {!b ? (
              <p className="nota">No se adjudicó ninguna plaza de esta especialidad en el trimestre.</p>
            ) : (
              <>
                <div className="cifras">
                  <div><span className="etq">Plazas adjudicadas</span><span className="valor">{num(b.n)}</span></div>
                  <div><span className="etq">Último adjudicado*</span><span className="valor">{num(b.ultimo)}</span></div>
                  <div><span className="etq">La bolsa va por ≈**</span><span className="valor">{num(b.vaPor)}</span></div>
                </div>
                <div className="tabla-scroll">
                  <table className="tabla">
                    <thead><tr><th>Provincia</th><th>Plazas</th><th>Último adjudicado*</th><th>Va por ≈**</th></tr></thead>
                    <tbody>
                      {PROVINCIAS_AND.map((pr) => (
                        <tr key={pr} className={misProv.includes(pr) ? 'marcada' : ''}><td>{pr}</td><td>{num(b.porProv[pr] ?? 0)}</td><td>{num(b.ultimoProv[pr])}</td><td>{num(b.vaPorProv?.[pr])}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        );
      })}

      <section className="tarjeta">
        <GraficaHorizontal
          titulo="Plazas adjudicadas por mes"
          datos={Object.entries(r.porMes).sort().map(([m, v]) => ({ etiqueta: MESES[Number(m.slice(5)) - 1].replace(/^./, (c) => c.toUpperCase()), valor: v }))}
        />
        <GraficaHorizontal
          titulo="Plazas adjudicadas por provincia"
          datos={Object.entries(r.porProvincia).sort((a, b) => b[1] - a[1]).map(([e, v]) => ({ etiqueta: e, valor: v }))}
          marcadas={misProv}
        />
      </section>

      {tablaTop('Maestros: las 8 con más plazas', top('00597', 8))}
      {tablaTop('Secundaria: las 10 con más plazas', top('00590', 10))}

      <Aviso>
        Cada especialidad suma sus variantes (ZTS, PT ESO…). *Último adjudicado: el número de orden más alto adjudicado en el trimestre; puede ser un salto puntual
        (un puesto específico o voluntario). **La bolsa va por ≈: aproximación con la mediana del número más alto de las 5 últimas
        convocatorias. <strong>No es una previsión oficial.</strong>
      </Aviso>
      <Fuente />
    </>
  );
}
