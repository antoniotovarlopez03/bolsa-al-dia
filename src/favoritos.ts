// Centros favoritos: códigos de centro guardados SOLO en este dispositivo (localStorage).
import { useSyncExternalStore } from 'react';

const CLAVE = 'bolsa-al-dia:centros-favoritos';
const avisos = new Set<() => void>();

function leer(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

let actual = leer();

export function alternarFavorito(codigo: string): void {
  actual = actual.includes(codigo) ? actual.filter((c) => c !== codigo) : [...actual, codigo];
  try {
    localStorage.setItem(CLAVE, JSON.stringify(actual));
  } catch {
    /* modo privado: solo en memoria */
  }
  avisos.forEach((f) => f());
}

export function useFavoritos(): string[] {
  return useSyncExternalStore(
    (f) => {
      avisos.add(f);
      return () => avisos.delete(f);
    },
    () => actual,
  );
}

/** "41700105 - I.E.S. Albero" → "41700105" (o el texto completo si no trae código). */
export const codigoCentro = (centro?: string) => /^\s*(\d{8})\b/.exec(centro ?? '')?.[1] ?? (centro ?? '').trim();
