import type { Pestana, SeccionSipri } from '../App';
import { InstalarApp } from '../componentes/InstalarApp';
import type { Perfil } from '../datos/tipos';
import { Fuente } from '../componentes/Comunes';
import { NotasSipri } from '../componentes/NotasSipri';
import { Icono, type NombreIcono } from '../componentes/Iconos';
import { type Datos, fechaLarga, num, puestoDe, saludo, sumarPlazas } from '../utilidades';

const ACCESOS: Array<[string, NombreIcono, SeccionSipri]> = [
  ['Convocatorias', 'convocatoria', 'convocatorias'],
  ['Convocados', 'adjudicacion', 'convocados'],
  ['Estadísticas', 'estadisticas', 'estadisticas'],
  ['Histórico', 'calendario', 'historico'],
];

interface Props {
  perfil: Perfil;
  datos: Datos;
  irA: (p: Pestana, s?: SeccionSipri) => void;
  setPerfil: (p: Perfil) => void;
}

export default function Inicio({ perfil, datos, irA }: Props) {
  const misPuestos = perfil.bolsas.map((b) => puestoDe(b.bolsaId));
  const misProv = perfil.bolsas[0]?.provincias ?? [];

  return (
    <>
      <header className="cabecera">
        <h1>{saludo()}{perfil.nombre ? `, ${perfil.nombre}` : ''}</h1>
        <p className="sub">Lo último de SIPRI para tus especialidades.</p>
      </header>
      <InstalarApp />

      {datos.novedades.length > 0 && (
        <section aria-labelledby="t-notas">
          <h2 id="t-notas" className="titulo-inicio">Avisos de SIPRI</h2>
          <div className="tarjeta"><NotasSipri notas={datos.novedades} /></div>
        </section>
      )}



      <section aria-labelledby="t-nov">
        <h2 id="t-nov" className="titulo-inicio">Últimas convocatorias</h2>
        <ul className="novedades">
          {datos.convocatorias.slice(-4).reverse().map((c) => {
            const s = c.secciones;
            const mias = s.plazas ? sumarPlazas(s.plazas.filas, misPuestos, misProv).plazas : null;
            const partes = [
              s.convocados && `${num(s.convocados.total)} convocados`,
              s.plazas && `${num(sumarPlazas(s.plazas.filas).plazas)} ${sumarPlazas(s.plazas.filas).plazas === 1 ? 'plaza' : 'plazas'} (${mias} de tus bolsas y provincias)`,
              s.adjudicados && `${num(s.adjudicados.total)} adjudicadas`,
              s.noCubiertas && `${num(sumarPlazas(s.noCubiertas.filas).plazas)} sin cubrir`,
            ].filter(Boolean);
            return (
              <li key={c.id}>
                <span className="punto-icono"><Icono nombre={s.adjudicados ? 'adjudicacion' : 'convocatoria'} tam={18} /></span>
                <div>
                  <strong>Convocatoria del {fechaLarga(c.fecha)}</strong>
                  <br />
                  <span>{partes.join(' · ')}</span>
                </div>
              </li>
            );
          })}
        </ul>
        <Fuente />
      </section>

      <section aria-labelledby="t-acc">
        <h2 id="t-acc">Accesos rápidos</h2>
        <div className="rejilla">
          {ACCESOS.map(([texto, icono, s]) => (
            <button key={texto} className="acceso" onClick={() => irA('sipri', s)}>
              <span className="punto-icono"><Icono nombre={icono} /></span>
              {texto}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
