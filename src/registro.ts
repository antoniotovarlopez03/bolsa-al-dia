// Registro con correo, obligatorio para usar Bolsa Sur (decisión de Antonio, 29-11-2026).
// Solo el correo y el consentimiento; sin contraseña. El correo queda guardado en este dispositivo
// para no volver a pedirlo y en el servidor (Upstash) para saber cuántos usuarios hay.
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

/** Registra el correo en el servidor y lo recuerda en el dispositivo. Lanza un error con mensaje legible. */
export async function registrar(correo: string): Promise<Registro> {
  const c = correo.trim().toLowerCase();
  if (!correoValido(c)) throw new Error('Escribe un correo válido.');
  let r: Response;
  try {
    r = await fetch('/api/registro', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ correo: c, acepta: true, plataforma: Capacitor.getPlatform() }),
    });
  } catch {
    throw new Error('No hay conexión. Inténtalo de nuevo.');
  }
  if (!r.ok) {
    const e = (await r.json().catch(() => ({}))) as { error?: string };
    throw new Error(e.error ?? 'No se ha podido registrar. Inténtalo de nuevo.');
  }
  const reg = { correo: c, fecha: new Date().toISOString() };
  try {
    localStorage.setItem(CLAVE, JSON.stringify(reg));
  } catch {
    /* modo privado: se volverá a pedir */
  }
  return reg;
}

/** Borra el registro del servidor y del dispositivo. */
export async function borrarRegistro(): Promise<void> {
  const reg = leerRegistro();
  if (reg)
    await fetch('/api/registro', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ correo: reg.correo }),
    }).catch(() => {});
  try {
    localStorage.removeItem(CLAVE);
  } catch {
    /* nada */
  }
}
