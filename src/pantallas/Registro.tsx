// Pantalla de registro (obligatoria para entrar): solo correo y aceptar la política de privacidad.
import { useState } from 'react';
import { BarraSuperior } from '../componentes/Comunes';
import { Icono } from '../componentes/Iconos';
import { registrar, type Registro as Reg } from '../registro';

export default function Registro({ onHecho }: { onHecho: (r: Reg) => void }) {
  const [correo, setCorreo] = useState('');
  const [acepta, setAcepta] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const entrar = async () => {
    setError('');
    if (!acepta) return setError('Para continuar, acepta la política de privacidad.');
    setEnviando(true);
    try {
      onHecho(await registrar(correo));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="app bienvenida">
      <BarraSuperior />
      <main className="contenido">
        <section>
          <h1>Bienvenida a Bolsa Sur</h1>
          <p className="grande">Sigue tus bolsas docentes de Andalucía y las convocatorias de SIPRI.</p>
          <ul className="lista-check">
            <li><Icono nombre="check" tam={20} /> Gratis y sin anuncios.</li>
            <li><Icono nombre="check" tam={20} /> <span>Solo te pedimos tu <strong>correo</strong>: sin contraseñas.</span></li>
            <li><Icono nombre="check" tam={20} /> <span>Tus números de bolsa se guardan <strong>solo en tu dispositivo</strong>.</span></li>
          </ul>
          <label className="campo">
            Tu correo electrónico
            <input
              type="email"
              inputMode="email"
              autoComplete="email"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && entrar()}
              placeholder="nombre@correo.com"
              maxLength={120}
            />
          </label>
          <label className="interruptor">
            <input type="checkbox" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} />
            <span>
              He leído y acepto la{' '}
              <a className="enlace" href="/privacidad" target="_blank" rel="noopener noreferrer">política de privacidad</a>.
            </span>
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="boton principal" disabled={enviando || !correo} onClick={entrar}>
            {enviando ? 'Registrando…' : 'Entrar'}
          </button>
          <p className="nota">Usamos tu correo solo para el registro en Bolsa Sur. No lo compartimos con nadie y puedes borrarlo cuando quieras en «Más».</p>
          <p className="nota">Herramienta independiente. No pertenece a la Junta de Andalucía.</p>
        </section>
      </main>
    </div>
  );
}
