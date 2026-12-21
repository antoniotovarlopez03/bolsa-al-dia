import { useState, type ReactNode } from 'react';
import { URL_SIPRI } from '../datos/catalogo';
import type { EstadoCarga } from '../datos/cargar';
import { diasDesde, fechaCorta, fechaHora } from '../utilidades';
import { Icono } from './Iconos';

/** Logotipo «Lista de clase»: cuaderno con tu fila resaltada (mismo dibujo que el icono de la app). */
export function Logo({ tam = 22 }: { tam?: number }) {
  return (
    // Pizarra: marco de madera, encerado verde y una línea de tiza que sube.
    <svg width={tam} height={tam} viewBox="0 0 512 512" aria-hidden="true">
      <rect x="24" y="24" width="464" height="464" rx="104" fill="#7b4a26" />
      <rect x="70" y="70" width="372" height="310" rx="34" fill="#1d7a3c" />
      <polyline points="122,316 210,256 256,290 334,190 400,160" fill="none" stroke="#fff" strokeWidth="30" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="400" cy="160" r="30" fill="#ffcf3f" />
      <rect x="104" y="410" width="304" height="26" rx="13" fill="#5a3418" />
      <rect x="300" y="396" width="64" height="28" rx="10" fill="#fff" />
    </svg>
  );
}

export function BarraSuperior() {
  return (
    <header className="barra-superior">
      <div className="interior">
        <div className="marca">
          <span className="marca-logo"><Logo tam={28} /></span>
          <span>
            Bolsa Sur
            <small>Bolsas docentes de Andalucía · no oficial</small>
          </span>
        </div>
      </div>
    </header>
  );
}

/** Aviso destacado con icono. */
export function Aviso({ children, tipo = 'alerta' }: { children: ReactNode; tipo?: 'alerta' | 'info' }) {
  return (
    <div className={`aviso-caja ${tipo === 'info' ? 'info' : ''}`}>
      <Icono nombre={tipo === 'info' ? 'info' : 'alerta'} tam={18} />
      <span>{children}</span>
    </div>
  );
}

/** Franja superior: de cuándo son los datos, o si hay un problema. */
export function EstadoDatos({ carga }: { carga: EstadoCarga }) {
  if (carga.tipo === 'cargando') return null;
  if (carga.tipo === 'error')
    return <div className="franja aviso" role="alert"><Icono nombre="alerta" tam={16} /> {carga.mensaje}</div>;
  // Se avisa solo si el robot lleva días sin poder leer SIPRI, no si SIPRI no ha publicado nada nuevo (Nerea, 21-12-2026).
  const comprobado = carga.indice.comprobado ?? carga.indice.actualizado;
  const dias = diasDesde(comprobado);
  if (carga.indice.comprobado && dias > 3)
    return (
      <div className="franja aviso" role="status">
        <Icono nombre="alerta" tam={16} />
        No hemos podido leer SIPRI desde el {fechaHora(comprobado)}. Consulta también la web oficial.
      </div>
    );
  if (!carga.indice.comprobado) return <div className="franja" role="status">Última novedad de SIPRI: {fechaHora(carga.indice.actualizado)}</div>;
  return <div className="franja" role="status">SIPRI comprobado el {fechaHora(comprobado)} · última novedad: {fechaHora(carga.indice.actualizado)}</div>;
}

export function Fuente({ fecha }: { fecha?: string }) {
  return (
    <p className="fuente">
      Fuente: <a href={URL_SIPRI} target="_blank" rel="noopener noreferrer">SIPRI (Junta de Andalucía)</a>
      {fecha && <> · convocatoria del {fechaCorta(fecha)}</>}
    </p>
  );
}

/** Botón "¿Qué significa?" que despliega una explicación sencilla. */
export function Ayuda({ titulo, children }: { titulo: string; children: ReactNode }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <div className="ayuda">
      <button className="enlace" aria-expanded={abierta} onClick={() => setAbierta(!abierta)}>
        <Icono nombre="info" tam={18} /> {titulo}
      </button>
      {abierta && <div className="ayuda-texto">{children}</div>}
    </div>
  );
}

export function Cambio({ actual, anterior, menorEsMejor = true }: { actual?: number; anterior?: number; menorEsMejor?: boolean }) {
  if (actual === undefined || anterior === undefined) return null;
  const d = actual - anterior;
  if (d === 0) return <span className="cambio igual">sin cambios</span>;
  const bueno = menorEsMejor ? d < 0 : d > 0;
  return (
    <span className={`cambio ${bueno ? 'bueno' : 'malo'}`}>
      <Icono nombre={d < 0 ? 'bajar' : 'subir'} tam={14} /> {Math.abs(d).toLocaleString('es-ES')}
    </span>
  );
}

export const TEXTO_ORDEN =
  'Tu "Orden en bolsa" es el puesto que ocupas entre TODAS las personas de tu bolsa este curso. Cambia poco. Lo ves en SIPRI entrando con tu usuario.';
export const TEXTO_TIEMPO_REAL =
  'Tu "Situación en tiempo real" cuenta a las personas que tienes realmente delante ahora. No cuenta a quien ya está trabajando ni a los inactivos o excluidos. Sí cuenta a los "activos no disponibles": quien participa en la convocatoria y se declara no disponible sigue delante de ti (si directamente no estás disponible, pasas a inactivo). SIPRI no la muestra a quien está trabajando o inactivo en ese momento.';
export const TEXTO_TRAS_ADJ =
  'La "Situación tras la última adjudicación" (en el menú de SIPRI: "Situación Provisional en Bolsa a fecha de…") es tu posición una vez se incorporen las personas adjudicadas. Suele estar unos números por debajo de la de tiempo real, porque ya descuenta a quienes acaban de ser adjudicados y empiezan a trabajar el lunes siguiente. Cambia los jueves y los lunes, cuando se publica cada adjudicación, y también cualquier día si alguien vuelve a la bolsa.';
export const TEXTO_PROVINCIAS =
  'En la misma pantalla de SIPRI aparece tu situación en cada provincia que tienes activa (las que pediste en la colocación de efectivos). En las demás sale un guion: déjalas en blanco.';
export const TEXTO_CONVOCADO =
  'Estar "convocado" significa que te han llamado en una convocatoria concreta para pedir plazas. Ser convocado no garantiza que te adjudiquen una plaza.';
export const TEXTO_RANGO =
  'SIPRI convoca a unas 5 personas por cada plaza obligatoria (para las plazas voluntarias no se convoca a nadie), entre las activas y disponibles de la bolsa. Por eso los números de orden convocados van de un mínimo a un máximo con huecos: en medio hay personas que ya trabajan, no están disponibles o están inactivas, y también puedes no estar convocado porque las provincias con plazas obligatorias no son las tuyas. Que tu número esté dentro del rango no significa que te tocara ser convocado. Lo que de verdad indica por dónde va la bolsa es hasta qué número se adjudica (gráfica «Evolución de mis bolsas» en Mis bolsas).';
