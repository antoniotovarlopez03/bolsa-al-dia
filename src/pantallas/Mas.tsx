import { TarjetaAvisos } from '../componentes/TarjetaAvisos';
import { useRef, useState } from 'react';
import { borrarTodo, exportarPerfil, importarPerfil } from '../almacen';
import { borrarAcceso } from '../sipri/automatico';
import { borrarCuenta, leerRegistro, salir } from '../registro';
import { useState as useEstado } from 'react';
import { URL_SIPRI } from '../datos/catalogo';
import { Capacitor } from '@capacitor/core';
import { InsigniasTiendas } from '../componentes/Tiendas';
import { abrirPreferenciasCookies } from '../medicion';
import type { Bolsa, Perfil } from '../datos/tipos';

interface Props {
  perfil: Perfil;
  catalogo: Bolsa[];
  setPerfil: (p: Perfil | null) => void;
  editarPerfil: () => void;
}

export default function Mas({ perfil, catalogo, setPerfil, editarPerfil }: Props) {
  const buscarBolsa = (id: string) => catalogo.find((b) => b.id === id);
  const archivo = useRef<HTMLInputElement>(null);
  const [mensaje, setMensaje] = useState('');

  const borrar = () => {
    if (!window.confirm('¿Borrar todos tus datos de este dispositivo? No se puede deshacer.')) return;
    borrarTodo();
    borrarAcceso(); // NIF y localizador del llavero, si se guardaron
    salir(); // cierra la sesión (la cuenta se borra con «Borrar mi cuenta»)
    setPerfil(null);
    window.location.reload();
  };

  const importar = async (f?: File) => {
    if (!f) return;
    try {
      setPerfil(await importarPerfil(f));
      setMensaje('Copia restaurada correctamente.');
    } catch {
      setMensaje('No se pudo leer el archivo. ¿Es una copia de Bolsa Sur (o de Bolsa al Día)?');
    }
  };

  return (
    <>
      <header className="cabecera"><h1>Más</h1></header>

      <MiCuenta />

      <Valorar />

      <section className="tarjeta">
        <h2>Mi perfil</h2>
        <p>{perfil.bolsas.map((b) => buscarBolsa(b.bolsaId)?.nombre).join(' · ')}</p>
        <p className="nota">Provincias: {perfil.bolsas[0]?.provincias.join(', ')}</p>
        <button className="boton" onClick={editarPerfil}>Cambiar especialidades y provincias</button>
      </section>

      <TarjetaAvisos perfil={perfil} />
      <p className="nota">SIPRI también avisa por correo o SMS a quien convoca. Revisa tu correo no deseado.</p>

      <section className="tarjeta">
        <h2>Copia de seguridad</h2>
        <p className="nota">Tus datos solo están en este dispositivo. Guarda una copia para pasarlos a otro móvil u ordenador.</p>
        <div className="botones">
          <button className="boton" onClick={() => exportarPerfil(perfil)}>Guardar copia</button>
          <button className="boton" onClick={() => archivo.current?.click()}>Restaurar copia</button>
        </div>
        <input ref={archivo} type="file" accept="application/json" hidden onChange={(e) => importar(e.target.files?.[0])} />
        {mensaje && <p role="status">{mensaje}</p>}
      </section>

      <section className="tarjeta">
        <h2>Privacidad</h2>
        <ul className="lista-check puntos">
          <li>Tu cuenta solo guarda tu correo y una huella cifrada de tu contraseña (nadie puede leerla).</li>
          <li>Tus datos (especialidades, provincias y números) se guardan <strong>solo en este dispositivo</strong>.</li>
          <li>Tu NIF y localizador de SIPRI (si activas la actualización automática) se quedan cifrados solo en tu móvil.</li>
          <li>Los listados de SIPRI incluyen nombres: <strong>no los guardamos ni los mostramos</strong>, solo cifras.</li>
          <li>Sin publicidad. Cookies de Google Analytics solo si las aceptas, para saber cómo se usa la app.</li>
        </ul>
        <button className="boton" onClick={abrirPreferenciasCookies}>Preferencias de cookies</button>
        <p className="nota">
          Todos los detalles en la <a href="/privacidad.html" target="_blank" rel="noopener noreferrer">política de privacidad y aviso legal</a>.
          Contacto: <a href="mailto:hola@bolsasur.es">hola@bolsasur.es</a>.
        </p>
        <button className="boton peligro" onClick={borrar}>Borrar todos mis datos</button>
      </section>

      <section className="tarjeta">
        <h2>Aviso legal y fuentes</h2>
        <p>
          <strong>Bolsa Sur es una herramienta informativa independiente.</strong> No pertenece a la Junta de Andalucía ni a SIPRI y no tiene carácter oficial.
          Ante cualquier duda, consulta siempre la web oficial.
        </p>
        <p>
          Fuente de los datos públicos: <a href={URL_SIPRI} target="_blank" rel="noopener noreferrer">sipri.juntadeandalucia.es</a> (Consejería de Desarrollo Educativo y F.P., Junta de Andalucía).
        </p>
        <p className="nota">Gratis para siempre: sin anuncios, sin suscripciones y sin compras.</p>
        <p className="nota">
          Cómo se obtienen los datos: un programa automático lee los listados públicos de SIPRI (convocados, plazas,
          adjudicados y plazas no cubiertas) unas pocas veces al día laborable. Descarta nombres y NIF al leerlos y guarda
          solo cifras por especialidad y provincia. Tu posición personal no es pública: la apuntas tú.
        </p>
        <p className="nota">Versión 0.2</p>
      </section>
    </>
  );
}

/** «Mi cuenta»: correo con el que se entró, cerrar sesión y borrar la cuenta (pide la contraseña). */
function MiCuenta() {
  const [borrando, setBorrando] = useEstado(false);
  const [contrasena, setContrasena] = useEstado('');
  const [error, setError] = useEstado('');
  const confirmar = async () => {
    setError('');
    if (!window.confirm('¿Borrar tu cuenta de Bolsa Sur? Se borrará tu correo y tendrás que crear una cuenta nueva para usar la app.')) return;
    try {
      await borrarCuenta(contrasena);
      window.location.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <section className="tarjeta">
      <h2>Mi cuenta</h2>
      <p>Has entrado con <strong>{leerRegistro()?.correo ?? '—'}</strong>.</p>
      <button className="boton" onClick={() => { salir(); window.location.reload(); }}>Cerrar sesión</button>
      {!borrando ? (
        <button className="boton" onClick={() => setBorrando(true)}>Borrar mi cuenta</button>
      ) : (
        <>
          <label className="campo">
            Escribe tu contraseña para borrar la cuenta
            <input type="password" autoComplete="current-password" value={contrasena} onChange={(e) => setContrasena(e.target.value)} />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="boton" disabled={!contrasena} onClick={confirmar}>Borrar mi cuenta definitivamente</button>
        </>
      )}
      <p className="nota">Tu correo solo se usa para tu cuenta de Bolsa Sur. Tus números de bolsa están solo en este dispositivo.</p>
    </section>
  );
}

// Botón para dejar una reseña (petición de Antonio, 04-12-2026): lleva directo a escribir la reseña en la tienda.
const RESENA_APP_STORE = 'https://apps.apple.com/es/app/bolsa-sur/id6840082105?action=write-review';
const RESENA_PLAY = 'https://play.google.com/store/apps/details?id=es.bolsasur.app';
function Valorar() {
  const plataforma = Capacitor.getPlatform();
  const enlace = plataforma === 'android' ? RESENA_PLAY : RESENA_APP_STORE;
  const tienda = plataforma === 'android' ? 'Google Play' : 'la App Store';
  return (
    <section className="tarjeta">
      <h2>¿Te gusta Bolsa Sur?</h2>
      <p className="nota">Tu valoración ayuda a que más docentes la encuentren. Es gratis y solo lleva un momento.</p>
      <a className="boton principal" style={{ textDecoration: 'none', boxSizing: 'border-box' }} href={enlace} target="_blank" rel="noopener noreferrer">⭐ Valorar en {tienda}</a>
      <p className="nota">Bolsa Sur en las tiendas (para compartirla):</p>
      <InsigniasTiendas />
    </section>
  );
}
