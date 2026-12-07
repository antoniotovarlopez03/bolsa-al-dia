// Pantalla de acceso (obligatoria): crear cuenta con correo y contraseña, o entrar si ya se tiene.
import { useState } from 'react';
import { BarraSuperior } from '../componentes/Comunes';
import { Icono } from '../componentes/Iconos';
import { InstalarApp } from '../componentes/InstalarApp';
import { acceder, type Registro as Reg } from '../registro';

export default function Registro({ onHecho }: { onHecho: (r: Reg) => void }) {
  const [modo, setModo] = useState<'alta' | 'entrar'>('alta');
  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [repetir, setRepetir] = useState('');
  const [ver, setVer] = useState(false);
  const [acepta, setAcepta] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async () => {
    setError('');
    if (modo === 'alta') {
      if (contrasena !== repetir) return setError('Las dos contraseñas no coinciden.');
      if (!acepta) return setError('Para continuar, acepta la política de privacidad.');
    }
    setEnviando(true);
    try {
      onHecho(await acceder(modo, correo, contrasena));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };
  const cambiar = (m: 'alta' | 'entrar') => {
    setModo(m);
    setError('');
  };

  return (
    <div className="app bienvenida">
      <BarraSuperior />
      <main className="contenido">
        <InstalarApp compacta />
        <section>
          <p className="sello-gratis">100 % GRATUITA · sin anuncios · sin pagos</p>
          <h1>Bienvenida a Bolsa Sur</h1>
          <p className="grande">Sigue tus bolsas docentes de Andalucía y las convocatorias de SIPRI.</p>
          <ul className="lista-check">
            <li><Icono nombre="check" tam={20} /> <span><strong>Totalmente gratuita</strong>: sin suscripciones, sin compras y sin anuncios. Para siempre.</span></li>
            <li><Icono nombre="check" tam={20} /> <span>Tus números de bolsa se guardan <strong>solo en tu dispositivo</strong>.</span></li>
          </ul>

          <div className="pildoras" role="tablist" aria-label="Acceso">
            <button role="tab" aria-selected={modo === 'alta'} className={modo === 'alta' ? 'activa' : ''} onClick={() => cambiar('alta')}>Crear cuenta</button>
            <button role="tab" aria-selected={modo === 'entrar'} className={modo === 'entrar' ? 'activa' : ''} onClick={() => cambiar('entrar')}>Ya tengo cuenta</button>
          </div>

          <label className="campo">
            Correo electrónico
            <input type="email" inputMode="email" autoComplete="email" value={correo} onChange={(e) => setCorreo(e.target.value)} placeholder="nombre@correo.com" maxLength={120} />
          </label>
          <label className="campo">
            Contraseña {modo === 'alta' && <span className="opcional">(mínimo 8 caracteres)</span>}
            <input
              type={ver ? 'text' : 'password'}
              autoComplete={modo === 'alta' ? 'new-password' : 'current-password'}
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && modo === 'entrar' && enviar()}
              maxLength={200}
            />
          </label>
          {modo === 'alta' && (
            <label className="campo">
              Repite la contraseña
              <input type={ver ? 'text' : 'password'} autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} maxLength={200} />
            </label>
          )}
          <label className="interruptor">
            <input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} /> Mostrar contraseña
          </label>
          {modo === 'alta' && (
            <label className="interruptor">
              <input type="checkbox" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} />
              <span>
                He leído y acepto la{' '}
                <a className="enlace" href="/privacidad" target="_blank" rel="noopener noreferrer">política de privacidad</a>.
              </span>
            </label>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="boton principal" disabled={enviando || !correo || !contrasena} onClick={enviar}>
            {enviando ? 'Un momento…' : modo === 'alta' ? 'Crear cuenta' : 'Entrar'}
          </button>
          {modo === 'entrar' && <p className="nota">¿Has olvidado tu contraseña? Escríbenos a hola@bolsasur.es desde tu correo y te ayudamos.</p>}
          <p className="nota">Usamos tu correo solo para tu cuenta de Bolsa Sur. No lo compartimos con nadie y puedes borrar tu cuenta cuando quieras en «Más».</p>
          <p className="nota">Herramienta independiente. No pertenece a la Junta de Andalucía.</p>
        </section>
      </main>
    </div>
  );
}
