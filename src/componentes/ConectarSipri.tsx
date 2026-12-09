// Botón «Actualizar desde SIPRI» (app de iPhone/Android) o «Pegar desde SIPRI» (web).
import { useState } from 'react';
import { paso } from '../diag';
import { actualizarAutomatico, automaticoDisponible, borrarAcceso, guardarAcceso, leerAcceso, type Acceso, type ResultadoAuto } from '../sipri/automatico';
import { CATALOGO_RESPALDO_NOMBRE } from '../datos/catalogo';
import { PROVINCIAS_AND, type BolsaSeguida, type Perfil, type Provincia, type RegistroPosicion } from '../datos/tipos';
import { esAppNativa } from '../nativo';
import { conectarConSipri } from '../sipri/conectar';
import { leerTextoPegado, sinBolsaActiva, type BolsaLeida } from '../sipri/leer';
import { fusionarRegistro, hoyISO, num } from '../utilidades';
import { Icono } from './Iconos';

/** Pasa lo leído de SIPRI al perfil: actualiza las bolsas seguidas y añade las nuevas. */
export function aplicarLectura(perfil: Perfil, leidas: BolsaLeida[], deSipri = false): Perfil {
  const fecha = hoyISO();
  const bolsas: BolsaSeguida[] = [...perfil.bolsas];
  for (const b of leidas) {
    const id = `AND-${b.puesto}`;
    const registro: RegistroPosicion = {
      fecha,
      ordenEnBolsa: b.ordenEnBolsa,
      situacionTrasAdjudicacion: b.situacionTrasAdjudicacion,
      situacionTiempoReal: b.situacionTiempoReal,
      fechaProvisional: b.fechaProvisional,
      ...(deSipri ? { deSipri: true } : {}),
      ...(Object.keys(b.porProvincia).length ? { porProvincia: b.porProvincia } : {}),
    };
    const i = bolsas.findIndex((s) => s.bolsaId === id);
    if (i >= 0) {
      bolsas[i] = { ...bolsas[i], registros: fusionarRegistro(bolsas[i].registros, registro) };
    } else {
      const provincias = (Object.keys(b.porProvincia) as Provincia[]).filter((p) => PROVINCIAS_AND.includes(p));
      bolsas.push({ bolsaId: id, provincias: provincias.length ? provincias : perfil.bolsas[0]?.provincias ?? [], disponibilidad: 'activo', registros: [registro] });
    }
  }
  return { ...perfil, bolsas };
}

const CLAVE_AUTO = 'bolsa-al-dia:auto-estado';
export function guardarEstadoAuto(resultado: string) {
  try {
    localStorage.setItem(CLAVE_AUTO, JSON.stringify({ fecha: new Date().toISOString(), resultado }));
  } catch {
    /* modo privado */
  }
}
function leerEstadoAuto(): { fecha: string; resultado: string } | null {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_AUTO) ?? 'null');
  } catch {
    return null;
  }
}
const textoAuto: Record<string, string> = {
  ok: 'Números actualizados.',
  trabajando: 'SIPRI indica «No está activo en ninguna bolsa»: lo normal cuando estás trabajando o en situación de inactivo.',
  credenciales: 'SIPRI no ha aceptado tu NIF o localizador. Revísalos.',
  'sin-respuesta': 'SIPRI no ha respondido. Se volverá a intentar la próxima vez que abras la app.',
};

const MARCA = 'bolsa-al-dia:acceso-guardado';
function leerMarcaAcceso(): string | null {
  try {
    return localStorage.getItem(MARCA);
  } catch {
    return null;
  }
}
function ponerMarcaAcceso(v: string | null) {
  try {
    if (v) localStorage.setItem(MARCA, v);
    else localStorage.removeItem(MARCA);
  } catch {
    /* sin almacenamiento */
  }
}

/** Ejecuta la actualización automática y la aplica al perfil. Devuelve el código del resultado. */
export async function ejecutarAuto(acceso: Acceso, perfil: Perfil, setPerfil: (p: Perfil) => void): Promise<string> {
  const r: ResultadoAuto = await actualizarAutomatico(acceso);
  const codigo = Array.isArray(r) ? 'ok' : r;
  if (Array.isArray(r)) setPerfil(aplicarLectura(perfil, r, true));
  guardarEstadoAuto(codigo);
  return codigo;
}

export function ConectarSipri({ perfil, setPerfil }: { perfil: Perfil; setPerfil: (p: Perfil) => void }) {
  const [estado, setEstado] = useState<'listo' | 'abierto' | 'hecho' | 'nada' | 'trabajando'>('listo');
  const [leidas, setLeidas] = useState<BolsaLeida[]>([]);
  // Últimas 4 cifras del NIF guardado (marca local, sin datos sensibles). El llavero NO se lee al abrir la
  // pantalla: en el iPhone, leerlo al montar «Mis bolsas» reiniciaba la app (diagnóstico del 30-11).
  // Solo se lee al pulsar «Actualizar ahora».
  const [guardado, setGuardado] = useState<string | null>(() => leerMarcaAcceso());
  const [acceso, setAcceso] = useState<Acceso | null>(null);
  const [nif, setNif] = useState('');
  const [loc, setLoc] = useState('');
  const [auto, setAuto] = useState(leerEstadoAuto());
  const [ocupado, setOcupado] = useState(false);
  const [errorAcceso, setErrorAcceso] = useState('');
  if (!esAppNativa()) return <PegarDesdeSipri perfil={perfil} setPerfil={setPerfil} />;

  const actualizarAhora = async (dado?: Acceso) => {
    setOcupado(true);
    setErrorAcceso('');
    try {
      let a = dado ?? acceso;
      if (!a) {
        paso('llavero: leer (botón)');
        a = await leerAcceso();
        paso(`llavero: ${a ? 'hay datos' : 'vacío'}`);
        if (!a) {
          ponerMarcaAcceso(null);
          setGuardado(null);
          throw new Error('no hay datos guardados en este móvil; vuelve a escribirlos');
        }
        setAcceso(a);
      }
      await ejecutarAuto(a, perfil, setPerfil);
    } catch (e) {
      setErrorAcceso(`No se ha podido actualizar: ${(e as Error)?.message ?? e}`);
    }
    setAuto(leerEstadoAuto());
    setOcupado(false);
  };
  const guardar = async () => {
    setErrorAcceso('');
    const a = { nif: nif.replace(/[\s.-]/g, '').toUpperCase(), localizador: loc.trim() };
    if (!/^[0-9XYZ][0-9]{7}[A-Z]$/.test(a.nif)) return setErrorAcceso('Revisa el NIF/NIE: 8 números y una letra (por ejemplo 12345678A) o X/Y/Z + 7 números + letra.');
    if (!a.localizador) return setErrorAcceso('Escribe tu localizador de SIPRI.');
    setOcupado(true);
    try {
      await guardarAcceso(a);
    } catch (e) {
      setOcupado(false);
      return setErrorAcceso(`No se ha podido guardar en el llavero del móvil: ${(e as Error)?.message ?? e}. Haz una captura y envíasela al desarrollador.`);
    }
    setAcceso(a);
    ponerMarcaAcceso(a.nif.slice(-4));
    setGuardado(a.nif.slice(-4));
    setNif('');
    setLoc('');
    await actualizarAhora(a);
  };
  const quitar = async () => {
    await borrarAcceso();
    ponerMarcaAcceso(null);
    setGuardado(null);
    setAcceso(null);
  };

  const conectar = async () => {
    setEstado('abierto');
    const r = await conectarConSipri();
    if (!r) return setEstado('nada');
    if (r === 'trabajando') return setEstado('trabajando');
    setLeidas(r);
    setPerfil(aplicarLectura(perfil, r, true));
    setEstado('hecho');
  };

  return (
    <section className="tarjeta tarjeta-aviso-activar">
      <h2><Icono nombre="sipri" tam={20} /> Mi situación en bolsa</h2>
      {estado !== 'hecho' && (
        <p>
          Entra en SIPRI y abre <strong>Situación provisional en bolsa</strong>: la app lee tus números sola.
        </p>
      )}
      {estado === 'trabajando' && <p className="aviso-caja bloque">SIPRI indica <strong>«No está activo en ninguna bolsa»</strong>: es lo que muestra cuando <strong>estás trabajando</strong> (ocupando una plaza) o <strong>en situación de inactivo</strong> (por ejemplo, inactivo voluntario). Tu número de bolsa volverá a aparecer cuando termine tu nombramiento o vuelvas a estar activo.</p>}
      {estado === 'nada' && (
        <p className="aviso-caja bloque">
          No se han leído números. Si abriste tu consulta y no aparece tu número de bolsa, lo más probable es que <strong>estés trabajando ahora o en situación de inactivo</strong> (por ejemplo, inactivo voluntario): SIPRI no muestra el número de bolsa en esos casos, y volverá a aparecer al terminar el nombramiento o al volver a estar activo. Si no es tu caso, abre <strong>Consultas → Situación provisional en bolsa</strong> antes de cerrar.
        </p>
      )}
      {estado === 'hecho' && <ListaLeidas leidas={leidas} />}
      {automaticoDisponible() && guardado && (
        <div className="aviso-caja info bloque">
          <strong>Datos de acceso guardados</strong> (NIF ····{guardado}). Pulsa «Actualizar ahora» para traer tus números de SIPRI.
          {auto && <><br /><span className="nota">Última: {new Date(auto.fecha).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })} · {textoAuto[auto.resultado] ?? ''}</span></>}
        </div>
      )}
      {automaticoDisponible() && guardado ? (
        <>
          {errorAcceso && <p className="error" role="alert">{errorAcceso}</p>}
          <button className="boton principal" disabled={ocupado} onClick={() => actualizarAhora()}>{ocupado ? 'Entrando en SIPRI… (hasta 45 s)' : 'Actualizar ahora'}</button>
          <button className="boton" onClick={quitar}>Borrar mis datos de acceso</button>
        </>
      ) : (
        <button className="boton principal" disabled={estado === 'abierto'} onClick={conectar}>
          {estado === 'abierto' ? 'Esperando a SIPRI…' : estado === 'hecho' ? 'Volver a actualizar' : 'Actualizar desde SIPRI'}
        </button>
      )}
      {automaticoDisponible() && !guardado && (
        <details className="plegable">
          <summary>Guardar mis datos para actualizar con un toque</summary>
          <p className="nota">
            Guarda tu NIF y tu localizador de SIPRI. Se guardan <strong>cifrados solo en este móvil</strong> (llavero del teléfono), no se copian a la nube
            y Bolsa Sur nunca los recibe: solo se escriben en la página oficial de SIPRI para leer tus números. Puedes borrarlos cuando quieras.
          </p>
          <label className="campo">NIF/NIE<input value={nif} onChange={(e) => setNif(e.target.value)} autoComplete="off" autoCapitalize="characters" maxLength={10} placeholder="12345678A" /></label>
          <label className="campo">Localizador<input type="password" value={loc} onChange={(e) => setLoc(e.target.value)} autoComplete="off" maxLength={16} /></label>
          {errorAcceso && <p className="error" role="alert">{errorAcceso}</p>}
          <button className="boton principal" disabled={ocupado || !nif || !loc} onClick={guardar}>{ocupado ? 'Entrando en SIPRI… (hasta 45 s)' : 'Guardar y actualizar'}</button>
          <p className="nota">Versión de la app: {new Date(__COMPILADO__).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</p>
        </details>
      )}
    </section>
  );
}

function ListaLeidas({ leidas }: { leidas: BolsaLeida[] }) {
  return (
    <ul className="lista-check">
      {leidas.map((b) => (
        <li key={b.puesto}>
          <Icono nombre="check" tam={20} />
          <span>
            <strong>{CATALOGO_RESPALDO_NOMBRE(b.puesto, b.nombre)}</strong>: orden {num(b.ordenEnBolsa)} · situación{' '}
            {num(b.situacionTiempoReal ?? b.situacionTrasAdjudicacion)}
            {Object.keys(b.porProvincia).length > 0 && ` · ${Object.entries(b.porProvincia).map(([p, v]) => `${p} ${v}`).join(', ')}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Web: el docente copia su consulta de SIPRI y la pega aquí. Se lee en el dispositivo y el texto
 *  no se guarda ni se envía (trae su nombre y DNI). */
function PegarDesdeSipri({ perfil, setPerfil }: { perfil: Perfil; setPerfil: (p: Perfil) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, setEstado] = useState<'listo' | 'hecho' | 'nada' | 'sinNumeros' | 'trabajando'>('listo');
  const [leidas, setLeidas] = useState<BolsaLeida[]>([]);

  const leer = (texto: string) => {
    if (!texto.trim()) return;
    const r = leerTextoPegado(texto);
    if (!r.length) return setEstado(sinBolsaActiva(texto) ? 'trabajando' : /bolsa:/i.test(texto) ? 'sinNumeros' : 'nada');
    setLeidas(r);
    setPerfil(aplicarLectura(perfil, r));
    setEstado('hecho');
  };

  return (
    <section className="tarjeta tarjeta-aviso-activar">
      <h2><Icono nombre="sipri" tam={20} /> Mi situación en bolsa</h2>
      {estado === 'hecho' ? (
        <ListaLeidas leidas={leidas} />
      ) : (
        <p>Copia tu consulta de SIPRI y pégala aquí: Bolsa Sur saca tu orden, tu situación y tus provincias. El texto no se guarda ni se envía.</p>
      )}
      {abierto && estado !== 'hecho' && (
        <>
          <ol className="lista-pasos">
            <li>
              Abre{' '}
              <a className="enlace" href="https://sipri.juntadeandalucia.es/sipri/" target="_blank" rel="noopener noreferrer">SIPRI</a>{' '}
              y entra con tu localizador, usuario IdEA o certificado.
            </li>
            <li>Ve a <strong>Consultas → Situación provisional en bolsa</strong>.</li>
            <li>Selecciona toda la página (mantén pulsado → «Seleccionar todo», o Ctrl+A) y copia.</li>
            <li>Vuelve aquí y pega en el recuadro.</li>
          </ol>
          <label className="campo">
            Texto copiado de SIPRI
            <textarea
              className="selector"
              rows={4}
              placeholder="Pega aquí…"
              onPaste={(e) => {
                e.preventDefault();
                leer(e.clipboardData.getData('text'));
              }}
              onChange={(e) => {
                const t = e.target.value;
                e.target.value = '';
                leer(t);
              }}
            />
          </label>
          {estado === 'sinNumeros' && (
            <p className="nota">Se ve tu bolsa, pero no tus números (algunos navegadores no copian las casillas). Apúntalos a mano en «Mis bolsas».</p>
          )}
          {estado === 'trabajando' && <p className="aviso-caja bloque">SIPRI indica <strong>«No está activo en ninguna bolsa»</strong>: es lo que muestra cuando <strong>estás trabajando</strong> (ocupando una plaza) o <strong>en situación de inactivo</strong> (por ejemplo, inactivo voluntario). Tu número de bolsa volverá a aparecer cuando termine tu nombramiento o vuelvas a estar activo.</p>}
          {estado === 'nada' && <p className="nota">No encuentro tu número de bolsa en lo pegado. Comprueba que copias la página «Situación provisional en bolsa». Si la copiaste y no sale tu número, lo más probable es que estés trabajando ahora o en situación de inactivo: SIPRI no lo muestra en esos casos.</p>}
        </>
      )}
      {!(abierto && estado !== 'hecho') && (
        <button className="boton principal" onClick={() => { setAbierto(true); setEstado('listo'); }}>
          {estado === 'hecho' ? 'Volver a pegar' : 'Pegar desde SIPRI'}
        </button>
      )}
    </section>
  );
}
