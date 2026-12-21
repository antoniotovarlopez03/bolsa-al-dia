import { actualizarAvisos } from './avisos';
import { paso } from './diag';
import { useEffect, useMemo, useRef, useState } from 'react';
import { App as AppNativa } from '@capacitor/app';
import { automaticoDisponible, leerAcceso } from './sipri/automatico';
import { ejecutarAuto } from './componentes/ConectarSipri';
import { recordarVista } from './vistos';
import { cargarPerfil, guardarPerfil } from './almacen';
import { useDatosPublicos } from './datos/cargar';
import { crearCatalogo } from './datos/catalogo';
import type { Perfil } from './datos/tipos';
import type { Datos } from './utilidades';
import Bienvenida from './pantallas/Bienvenida';
import Registro from './pantallas/Registro';
import SoloAppStore, { debeUsarAppStore } from './pantallas/SoloAppStore';
import SoloGooglePlay, { debeUsarGooglePlay } from './pantallas/SoloGooglePlay';
import { leerRegistro } from './registro';
import Inicio from './pantallas/Inicio';
import MisBolsas from './pantallas/MisBolsas';
import MisDatos from './pantallas/MisDatos';
import Sipri from './pantallas/Sipri';
import Mas from './pantallas/Mas';
import { BarraSuperior, EstadoDatos } from './componentes/Comunes';
import { apuntarUsoYQuizaValorar } from './valorar';
import { Icono, type NombreIcono } from './componentes/Iconos';

export type Pestana = 'inicio' | 'bolsas' | 'datos' | 'sipri' | 'mas';
export type SeccionSipri = 'convocatorias' | 'convocados' | 'adjudicacion' | 'historico' | 'estadisticas' | 'resumen';

const PESTANAS: Array<{ id: Pestana; texto: string; icono: NombreIcono }> = [
  { id: 'inicio', texto: 'Inicio', icono: 'inicio' },
  { id: 'bolsas', texto: 'Mis bolsas', icono: 'bolsas' },
  { id: 'datos', texto: 'Mis datos', icono: 'usuario' },
  { id: 'sipri', texto: 'Seguimiento', icono: 'sipri' },
  { id: 'mas', texto: 'Más', icono: 'mas' },
];

const AUTO_AL_ABRIR = false as boolean;

export default function App() {
  const [perfil, setPerfilEstado] = useState<Perfil | null>(() => cargarPerfil());
  const [registro, setRegistro] = useState(() => leerRegistro());
  const [pestana, setPestana] = useState<Pestana>('inicio');
  const [seccion, setSeccion] = useState<SeccionSipri>('convocatorias');
  const [editando, setEditando] = useState(false);
  const carga = useDatosPublicos();
  // Si tarda demasiado, se ofrece «Reintentar» aunque siga cargando.
  // Se cuentan los segundos en pantalla (sirve también para saber, por una captura, si la app sigue viva).
  const [segundos, setSegundos] = useState(0);
  const lento = segundos >= 15;
  useEffect(() => {
    if (carga.tipo !== 'cargando') return;
    const t = setInterval(() => setSegundos((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [carga.tipo]);

  useEffect(() => paso(`datos ${carga.tipo}`), [carga.tipo]);
  const indice = carga.tipo === 'listo' ? carga.indice : undefined;
  const catalogo = useMemo(() => crearCatalogo(indice?.puestos), [indice]);
  const datos: Datos | null = useMemo(() => {
    if (carga.tipo !== 'listo') return null;
    return {
      indice: carga.indice,
      convocatorias: [...carga.convocatorias].sort((a, b) => a.fecha.localeCompare(b.fecha)),
      novedades: carga.novedades,
      catalogo,
      bolsa: (id) => catalogo.find((b) => b.id === id),
    };
  }, [carga, catalogo]);
  useEffect(() => recordarVista(datos?.convocatorias.at(-1)?.id), [datos]);
  // Ventana de «Valora esta app» (solo app nativa 1.2+, en un buen momento): una vez por apertura con datos y perfil.
  const tieneDatos = Boolean(datos);
  const tienePerfil = Boolean(perfil);
  useEffect(() => {
    if (tieneDatos && tienePerfil) apuntarUsoYQuizaValorar();
  }, [tieneDatos, tienePerfil]);

  const setPerfil = (p: Perfil | null) => {
    setPerfilEstado(p);
    if (p) {
      guardarPerfil(p);
      actualizarAvisos(p); // si tiene avisos activos, actualiza especialidades y provincias
    }
  };

  // Actualización automática desde SIPRI al abrir o volver a la app (solo si hay acceso guardado en el llavero).
  // Como mucho una vez cada 30 minutos, para no cargar SIPRI.
  const perfilRef = useRef(perfil);
  perfilRef.current = perfil;
  useEffect(() => {
    // DESACTIVADO (29-11): en el iPhone, el navegador oculto de SIPRI al abrir la app bloqueaba la pantalla.
    if (AUTO_AL_ABRIR === false || !automaticoDisponible()) return;
    const CLAVE = 'bolsa-al-dia:auto-ultima';
    let enMarcha = false;
    const intentar = async () => {
      if (enMarcha || !perfilRef.current) return;
      try {
        if (Date.now() - Number(localStorage.getItem(CLAVE) ?? 0) < 30 * 60_000) return;
      } catch {
        /* sin almacenamiento: se intenta igual */
      }
      const acceso = await leerAcceso();
      if (!acceso) return;
      enMarcha = true;
      try {
        localStorage.setItem(CLAVE, String(Date.now()));
      } catch {
        /* modo privado */
      }
      await ejecutarAuto(acceso, perfilRef.current, (p) => setPerfil(p)).catch(() => {});
      enMarcha = false;
    };
    intentar();
    const escucha = AppNativa.addListener('appStateChange', ({ isActive }) => isActive && intentar());
    return () => {
      escucha.then((h) => h.remove());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const irA = (p: Pestana, s?: SeccionSipri) => {
    paso(`pestaña ${p}`);
    setPestana(p);
    if (s) setSeccion(s);
    window.scrollTo(0, 0);
  };

  // En iPhone/iPad (web), solo con la app de App Store (decisión de Antonio, 01-12-2026)
  if (debeUsarAppStore()) return <SoloAppStore />;
  // En Android (web o instalada desde la web), solo con la app de Google Play (petición de Antonio, 21-12-2026)
  if (debeUsarGooglePlay()) return <SoloGooglePlay />;

  // Registro con correo obligatorio para entrar (decisión de Antonio, 29-11-2026)
  if (!registro) return <Registro onHecho={setRegistro} />;

  if (!perfil || editando) {
    return (
      <Bienvenida
        catalogo={catalogo}
        cargando={carga.tipo === 'cargando'}
        perfilInicial={perfil}
        onTerminar={(p) => {
          setPerfil(p);
          setEditando(false);
        }}
        onCancelar={perfil ? () => setEditando(false) : undefined}
      />
    );
  }

  return (
    <div className="app">
      <BarraSuperior />
      <EstadoDatos carga={carga} />
      <main className="contenido">
        {datos ? (
          <>
            {pestana === 'inicio' && <Inicio perfil={perfil} datos={datos} irA={irA} setPerfil={setPerfil} />}
            {pestana === 'bolsas' && <MisBolsas perfil={perfil} datos={datos} setPerfil={setPerfil} />}
            {pestana === 'datos' && <MisDatos perfil={perfil} datos={datos} irABolsas={() => irA('bolsas')} setPerfil={setPerfil} />}
            {pestana === 'sipri' && <Sipri perfil={perfil} datos={datos} seccion={seccion} setSeccion={setSeccion} />}
          </>
        ) : (
          pestana !== 'mas' && (
            <div className="vacio">
              <p>{carga.tipo === 'cargando' ? 'Cargando datos de SIPRI…' : 'No se han podido cargar los datos de SIPRI. Comprueba tu conexión.'}</p>
              <p className="nota">{carga.tipo === 'cargando' ? segundos + ' s · ' : ''}versión {new Date(__COMPILADO__).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</p>
              {(carga.tipo !== 'cargando' || lento) && <button className="boton principal" onClick={() => location.reload()}>Reintentar</button>}
            </div>
          )
        )}
        {pestana === 'mas' && <Mas perfil={perfil} catalogo={catalogo} setPerfil={setPerfil} editarPerfil={() => setEditando(true)} />}
      </main>
      <nav className="navegacion" aria-label="Navegación principal">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            className={[pestana === p.id ? 'activa' : '', p.id === 'datos' ? 'central' : ''].join(' ').trim()}
            aria-current={pestana === p.id ? 'page' : undefined}
            onClick={() => irA(p.id)}
          >
            <span className="pastilla"><Icono nombre={p.icono} /></span>
            {p.texto}
          </button>
        ))}
      </nav>
    </div>
  );
}
