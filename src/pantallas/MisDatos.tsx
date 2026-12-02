// Pestaña central «Mis datos» (petición de Nerea, 30-11-2026): el resumen de cada bolsa, como si fuera tu
// usuario. El resto del seguimiento (evolución, disponibilidad, actualizar desde SIPRI) sigue en «Mis bolsas».
import type { Perfil } from '../datos/tipos';
import type { Datos } from '../utilidades';
import { ResumenBolsa } from '../componentes/ResumenBolsa';
import { MisPeriodos } from '../componentes/MisPeriodos';

export default function MisDatos({ perfil, datos, irABolsas, setPerfil }: { perfil: Perfil; datos: Datos; irABolsas: () => void; setPerfil: (p: Perfil) => void }) {
  const sinNumeros = perfil.bolsas.every((s) => !s.registros.length);
  return (
    <>
      <header className="cabecera">
        <h1>Mis datos</h1>
        <p className="sub">{perfil.nombre ? `${perfil.nombre}, tu` : 'Tu'} situación en cada bolsa de un vistazo.</p>
      </header>
      {perfil.bolsas.map((s) => (
        <ResumenBolsa key={s.bolsaId} s={s} datos={datos} />
      ))}
      <button className="boton principal" onClick={irABolsas}>
        {sinNumeros ? 'Traer mis números desde SIPRI' : 'Actualizar mis números y ver la evolución'}
      </button>
      <MisPeriodos perfil={perfil} setPerfil={setPerfil} />
    </>
  );
}
