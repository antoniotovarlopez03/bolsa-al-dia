// Cuenta de Bolsa Sur con correo y contraseña, obligatoria para usar la app (decisión de Antonio, 29-11-2026).
// El servidor guarda el correo y una huella de la contraseña (nunca la contraseña). Este dispositivo recuerda
// solo el correo para no volver a pedir la entrada. Los números de bolsa siguen solo en el dispositivo.
import { Capacitor } from '@capacitor/core';

const CLAVE = 'bolsa-al-dia:registro';

export interface Registro {
  correo: string;
  fecha: string;
}

export function leerRegistro(): Registro | null {
  try {
    const r = JSON.parse(localStorage.getItem(CLAVE) ?? 'null');
    return r && typeof r.correo === 'string' ? r : null;
  } catch {
    return null;
  }
}

export const correoValido = (c: string) => c.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c);

async function llamar(metodo: 'POST' | 'DELETE', cuerpo: object) {
  let r: Response;
  try {
    r = await fetch('/api/registro', { method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
  } catch {
    throw new Error('No hay conexión. Inténtalo de nuevo.');
  }
  if (!r.ok) {
    const e = (await r.json().catch(() => ({}))) as { error?: string };
    throw new Error(e.error ?? 'No se ha podido completar. Inténtalo de nuevo.');
  }
}

/** Crea la cuenta («alta») o entra con una existente («entrar»). Lanza un error con mensaje legible. */
export async function acceder(modo: 'alta' | 'entrar', correo: string, contrasena: string): Promise<Registro> {
  const c = correo.trim().toLowerCase();
  if (!correoValido(c)) throw new Error('Escribe un correo válido.');
  if (contrasena.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
  await llamar('POST', { accion: modo, correo: c, contrasena, acepta: modo === 'alta', plataforma: Capacitor.getPlatform() });
  const reg = { correo: c, fecha: new Date().toISOString() };
  try {
    localStorage.setItem(CLAVE, JSON.stringify(reg));
  } catch {
    /* modo privado: se volverá a pedir */
  }
  return reg;
}

/** Cierra la sesión en este dispositivo (la cuenta sigue existiendo). */
export function salir() {
  try {
    localStorage.removeItem(CLAVE);
  } catch {
    /* nada */
  }
}

/** Borra la cuenta del servidor (pide la contraseña) y cierra la sesión. */
export async function borrarCuenta(contrasena: string): Promise<void> {
  const reg = leerRegistro();
  if (!reg) return;
  await llamar('DELETE', { correo: reg.correo, contrasena });
  salir();
}
