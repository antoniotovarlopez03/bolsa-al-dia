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
