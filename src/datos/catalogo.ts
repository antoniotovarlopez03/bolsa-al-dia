import type { Bolsa } from './tipos';

export const URL_SIPRI = 'https://sipri.juntadeandalucia.es/sipri/';

// Cuerpos docentes (3 cifras centrales del código de puesto).
export const CUERPOS: Record<string, string> = {
  '597': 'Maestros',
  '590': 'Secundaria',
  '591': 'Profesores Técnicos de FP',
  '598': 'Especialistas de FP',
  '592': 'Escuelas Oficiales de Idiomas',
  '594': 'Música y Artes Escénicas',
  '593': 'Catedráticos de Música y AA. EE.',
  '595': 'Artes Plásticas y Diseño',
  '596': 'Maestros de Taller de AA. PP.',
};

// Siglas sin puntos que SIPRI escribe así y no deben pasar a minúsculas («ORIENT. EDUCATIVA PES» → «… PES», 08-12-2026).
const SIGLAS = new Set(['PES', 'ESO', 'ETP', 'EP', 'FP', 'ZTS', 'TIC', 'CCSS', 'EOI', 'EOE', 'PMAE', 'CEPER', 'ETP/EP']);

/** "INGLES P.E.S." → "Ingles P.E.S." (mantiene siglas con puntos y las de SIGLAS). */
export function nombreLegible(oficial: string): string {
  const t = oficial
    .split(/(\s+)/)
    // Siglas tipo "P.E.S." o "C.M.A.E." se mantienen; el resto pasa a minúsculas.
    .map((p) => (/^\(?(\p{L}\.){2,}\)?,?$/u.test(p) || SIGLAS.has(p.replace(/[(),.]/g, '')) ? p : p.toLowerCase()))
    .join('');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function crearBolsa(puesto: string, oficial: string): Bolsa {
  return {
    id: `AND-${puesto}`,
    comunidad: 'AND',
    cuerpo: puesto.slice(2, 5),
    puesto,
    nombre: nombreLegible(oficial),
    nombreOficial: oficial,
  };
}

// Lista mínima por si la app arranca sin conexión la primera vez (códigos verificados en SIPRI).
const RESPALDO: Record<string, string> = {
  '00597031': 'EDUCACIÓN INFANTIL',
  '00597038': 'EDUCACIÓN PRIMARIA',
  '00597032': 'INGLÉS',
  '00597034': 'EDUCACIÓN FÍSICA',
  '00597035': 'MÚSICA',
  '00597036': 'PEDAGOGÍA TERAPÉUTICA',
  '00597037': 'AUDICIÓN Y LENGUAJE',
  '00590011': 'INGLES P.E.S.',
};

// Nombres completos de puestos que SIPRI abrevia o corta en algunos PDF (Anexo II de las convocatorias, 08-12-2026).
export const NOMBRES_COMPLETOS: Record<string, string> = {
  SM590018: 'ORIENTACIÓN EDUCATIVA · PROGRAMA DE BIENESTAR EMOCIONAL ETP/EP',
  EI590018: 'ORIENTACIÓN EDUCATIVA (ED. INCLUSIVA)',
  BI590018: 'ORIENTACIÓN P.E.S. (BACH. INTERNACIONAL)',
};

/** Catálogo completo: lo que publica el robot (índice) + respaldo. */
export function crearCatalogo(puestos?: Record<string, string>): Bolsa[] {
  return Object.entries({ ...RESPALDO, ...(puestos ?? {}), ...NOMBRES_COMPLETOS })
    .map(([p, n]) => crearBolsa(p, n))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

export function nombreCuerpo(cuerpo: string) {
  return CUERPOS[cuerpo] ?? 'Otros puestos específicos';
}

/** Nombre legible de un puesto leído de SIPRI (para mostrar lo que se ha leído). */
export const CATALOGO_RESPALDO_NOMBRE = (puesto: string, oficial: string) => nombreLegible(oficial || puesto);
