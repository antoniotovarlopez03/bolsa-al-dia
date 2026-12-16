import type { Pestana, SeccionSipri } from '../App';
import { InstalarApp } from '../componentes/InstalarApp';
import type { Perfil } from '../datos/tipos';
import { DudasSipri } from '../componentes/DudasSipri';
import { NotasSipri } from '../componentes/NotasSipri';
import { Icono, type NombreIcono } from '../componentes/Iconos';
import { type Datos, saludo } from '../utilidades';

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



      <section aria-labelledby="t-dudas">
        <h2 id="t-dudas" className="titulo-inicio">Tu situación en bolsa: dudas</h2>
        <DudasSipri />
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
