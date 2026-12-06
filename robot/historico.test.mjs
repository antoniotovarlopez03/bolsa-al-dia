// Pruebas del lector del histórico con textos INVENTADOS (sin datos de personas reales).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agruparPorPuesto, cursoDe, enlacePuntuacion, esAnexoPuntuacion, fechaISO, filasAdjudicados } from './historico-procesar.mjs';

const lineas = [
  'Personal adjudicatario por orden de puntuación',
  'Apellidos, nombre y NIF/NIE   AND',
  'PEREZ PRUEBA, ANA (***1234**) 1123 41700828 - I.E.S. Ejemplo 1 - Sevilla 41 - Sevilla Sustitución S 01/04/27 N CL590PCT - PROGRAMA COOP',
  'GARCIA INVENTADO, LUIS (***5678**) 587 11020197 - I.E.S. Otro 1 - Cádiz 11 - Cádiz Sustitución S N ZT590018 - ORIENTACIÓN',
  '(Z.T.S.)',
  'LOPEZ FICTICIO, EVA (***9012**) 103 18000001 - C.E.I.P. Uno 1 - Granada 18 - Granada Vacante S N 00597038 - EDUCACIÓN PRIMARIA',
  'NOMBRE SIN NUMEROS EN ESTA LINEA',
];

test('lee orden, puesto y provincia y descarta nombres', () => {
  const f = filasAdjudicados(lineas);
  assert.deepEqual(f, [
    { orden: 1123, puesto: 'CL590PCT', provincia: 'Sevilla' },
    { orden: 587, puesto: 'ZT590018', provincia: 'Cádiz' },
    { orden: 103, puesto: '00597038', provincia: 'Granada' },
  ]);
  assert.ok(!JSON.stringify(f).match(/PEREZ|ANA|1234/));
});

test('reconoce el anexo, agrupa y fechas', () => {
  assert.equal(esAnexoPuntuacion(lineas), true);
  assert.deepEqual(agruparPorPuesto(filasAdjudicados(lineas))['00597038'], [[103, 3]]);
  assert.equal(fechaISO('24/11/2026'), '2026-11-24');
  assert.equal(cursoDe('2026-11-24'), '2026/27');
  assert.equal(cursoDe('2027-06-30'), '2026/27');
});

test('encuentra el enlace de adjudicados por puntuación', () => {
  const html = `<a href='./descarga/476/A/1'> Anexo I (Adjudicados Orden Alfabético)</a>
    <a href='./descarga/476/A/2' target="_blank"><span></span> Anexo II (Adjudicados Orden Puntuación) </a>`;
  assert.equal(enlacePuntuacion(html, 476), 'descarga/476/A/2');
});

test('acepta el anexo II sin subtítulo y rechaza otros', () => {
  const cab = ['29/10/2026 09:30', 'ANEXO II', 'JUNTA DE ANDALUCIA', 'Apellidos, nombre y NIF/NIE Provincia AND', 'Orden Centro Localidad Puesto'];
  assert.equal(esAnexoPuntuacion(cab), true);
  assert.equal(esAnexoPuntuacion(['ANEXO III', 'Apellidos, nombre', 'Orden']), false);
});

test('nombres de especialidades del PDF (sin personas)', async () => {
  const { nombresPuestos } = await import('./historico-procesar.mjs');
  const n = nombresPuestos([
    'PEREZ PRUEBA, ANA (***1234**) SM590018 - ORIENT. EDUCATIVA PES (SALUD MENTAL) 812 41700828 - I.E.S. Ejemplo 1 - Sevilla',
    'GARCIA INVENTADO, LUIS (***5678**) 00590108 - INTERVENCION SOCIOCOMUNITARIA P.E.S. 77 11020197 - I.E.S. Otro 1 - Cádiz',
  ]);
  assert.deepEqual(n, { SM590018: 'ORIENT. EDUCATIVA PES (SALUD MENTAL)', '00590108': 'INTERVENCION SOCIOCOMUNITARIA P.E.S.' });
});

// ── Convocatorias antiguas del curso (Anexo I y II) ──
import { contarConvocados, enlaceAnexoConvocatoria, filasPlazas, tituloConvocatoria } from './historico-procesar.mjs';

test('Anexo II: plazas por puesto y provincia (filas partidas en dos líneas)', () => {
  const lineas = [
    'Centro Localidad Provincia Puesto Tipo Nº Plazas Voluntaria F. Prev. Cese',
    '04002052 - I.E.S. Ejemplo 305 - Cuevas del 4 - Almería 00590011 - INGLES P.E.S. Sustitución 1 N',
    'Almanzora',
    '04700326 - I.E.S. Ejemplo 1 - Almería 4 - Almería 00590011 - INGLES P.E.S. Vacante 2 S 22/12/26',
    '11000150 - C.E.I.P. Ejemplo 1 - Algeciras 11 - Cádiz 00597038 - EDUCACIÓN PRIMARIA Sustitución 1 S/N',
  ];
  const { filas, leidas } = filasPlazas(lineas);
  assert.equal(leidas, 3);
  assert.deepEqual(filas[0], { puesto: '00590011', provincia: 'Almería', plazas: 3, porTipo: { Sustitución: 1, Vacante: 2 }, porParticipacion: { O: 1, V: 2 } });
  assert.equal(filas[1].provincia, 'Cádiz');
});

test('Anexo I: cuenta convocados por puesto sin leer nombres (también con el NIF en otra línea)', () => {
  const lineas = [
    'PERSONA UNO, EJEMPLO (***1234**) N 00590011 - INGLES P.E.S.',
    'PERSONA CON NOMBRE MUY LARGO, EJEMPLO N 00590011 - INGLES P.E.S.',
    '(***5678**)',
    'PERSONA DOS, EJEMPLO (***9999**) S 00597038 - EDUCACIÓN PRIMARIA',
  ];
  assert.deepEqual(contarConvocados(lineas), { '00590011': 2, '00597038': 1 });
});

test('Enlaces a los anexos I y II de la convocatoria y título', () => {
  const html = '<a href="./descarga/456/C/1">Anexo I Convocatoria</a><a href="./descarga/456/C/2">Anexo II Convocatoria</a>';
  assert.equal(enlaceAnexoConvocatoria(html, 456, 1), 'descarga/456/C/1');
  assert.equal(enlaceAnexoConvocatoria(html, 456, 2), 'descarga/456/C/2');
  assert.equal(tituloConvocatoria('2026-10-29'), 'CONVOCATORIA DE PROVISIÓN DE VACANTES Y SUSTITUCIONES DE 29 DE OCTUBRE DE 2026');
});
