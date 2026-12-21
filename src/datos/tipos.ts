// Modelo de datos de BOLSA AL DÍA.
// Pensado para varias comunidades: todo lleva el código de comunidad.

export type CodigoComunidad = 'AND'; // futuro: 'MAD', 'VAL', ...

export const PROVINCIAS_AND = [
  'Almería', 'Cádiz', 'Córdoba', 'Granada', 'Huelva', 'Jaén', 'Málaga', 'Sevilla',
] as const;
export type Provincia = (typeof PROVINCIAS_AND)[number];

/** Una bolsa = especialidad ("puesto" en SIPRI, código de 8 caracteres, p. ej. 00597038). */
export interface Bolsa {
  id: string; // `${comunidad}-${puesto}`
  comunidad: CodigoComunidad;
  cuerpo: string; // '590', '597'...
  puesto: string;
  nombre: string; // nombre legible
  nombreOficial: string; // tal cual lo publica SIPRI
}

// ───────── Datos del docente (solo en su dispositivo) ─────────

/** Lo que el docente apunta a mano, copiado de su consulta personal en SIPRI. */
export interface RegistroPosicion {
  fecha: string; // AAAA-MM-DD
  /** Orden general en la bolsa (todas las personas de la bolsa). */
  ordenEnBolsa?: number;
  /** Situación en tiempo real (personas que tiene realmente delante ahora). */
  situacionTiempoReal?: number;
  /** "Sit. tras la última adjudicación" de SIPRI (descontando a quienes se van a incorporar). */
  situacionTrasAdjudicacion?: number;
  /** Fecha que da SIPRI a esa situación provisional («a fecha de…»), AAAA-MM-DD. */
  fechaProvisional?: string;
  /** "Situación tras la última adjudicación por provincias" de SIPRI. Solo provincias con número. */
  porProvincia?: Partial<Record<Provincia, number>>;
  /** true si se leyó de SIPRI dentro de la app (botón o actualización automática), no escrito ni pegado a mano. */
  deSipri?: boolean;
}

export type Disponibilidad = 'activo' | 'activo-no-disponible' | 'inactivo' | 'trabajando' | 'no-indicado';

export interface BolsaSeguida {
  bolsaId: string;
  provincias: Provincia[];
  disponibilidad: Disponibilidad;
  registros: RegistroPosicion[];
}

export interface Perfil {
  version: 1;
  nombre?: string; // opcional, solo para el saludo
  comunidad: CodigoComunidad;
  bolsas: BolsaSeguida[];
  creado: string;
  /** Periodos trabajando / parada en bolsa que apunta el docente (petición de Nerea, 01-12). Solo en el dispositivo. */
  periodos?: Periodo[];
}

export interface Periodo {
  id: string;
  tipo: 'trabajando' | 'parada';
  desde: string; // AAAA-MM-DD
  hasta?: string; // vacío = hasta hoy
  nota?: string; // p. ej. centro o especialidad
}

// ───────── Datos públicos generados por el robot (robot/sipri.mjs) ─────────

export interface ResumenConvocados {
  convocados: number;
  /** Menor y mayor número de orden en bolsa entre las personas convocadas. */
  ordenMin: number | null;
  ordenMax: number | null;
  /** Números de orden convocados (sin nombres). Desde el 26-11-2026. */
  ordenes?: number[];
}

export interface FilaPlazas {
  puesto: string;
  provincia: string;
  plazas: number;
  porTipo: Record<string, number>; // Sustitución / Vacante
  porParticipacion: Record<string, number>; // O = obligatoria, V = voluntaria…
}

interface SeccionBase { leido: string; total: number }

export interface Convocatoria {
  id: string;
  comunidad: CodigoComunidad;
  fecha: string;
  titulo: string;
  fuente: string;
  secciones: {
    convocados?: SeccionBase & { porPuesto: Record<string, ResumenConvocados> };
    plazas?: SeccionBase & { filas: FilaPlazas[] };
    adjudicados?: SeccionBase & { filas: FilaPlazas[] };
    noCubiertas?: SeccionBase & { filas: FilaPlazas[] };
  };
}

/** Una plaza concreta (fichero AAAA-MM-DD.plazas.json). No contiene datos de personas. */
export interface DetallePlaza {
  id: number;
  puesto: string;
  centro?: string; // "41700105 - I.E.S. Albero"
  localidad?: string;
  provincia?: string;
  tipo?: string; // Sustitución / Vacante
  n: number; // número de plazas
  part?: string; // O = obligatoria, V = voluntaria
  cese?: string; // fecha prevista de cese AAAA-MM-DD
  lat?: number;
  lon?: number;
  motivo?: string; // solo en plazas no cubiertas
  obs?: string; // observaciones de SIPRI (p. ej. "REDUCCIÓN DE JORNADA", "CENTRO VOLUNTARIO")
}

export interface DetalleConvocatoria {
  id: string;
  fecha: string;
  secciones: Partial<Record<'plazas' | 'adjudicados' | 'noCubiertas', { leido: string; filas: DetallePlaza[] }>>;
}

export interface EntradaIndice {
  id: string;
  fecha: string;
  totales: { convocados: number | null; plazas: number | null; adjudicados: number | null; noCubiertas: number | null };
}

/** Nota informativa de la portada de SIPRI (novedades.json). */
export interface NotaSipri {
  id: string;
  fecha: string; // AAAA-MM-DDTHH:MM:SS
  titulo: string;
  texto: string;
  enlaces: string[];
}

export interface Indice {
  comunidad: CodigoComunidad;
  fuente: string;
  actualizado: string;
  /** Última vez que el robot leyó SIPRI (aunque no hubiera nada nuevo). */
  comprobado?: string;
  convocatorias: EntradaIndice[];
  puestos: Record<string, string>;
}
