// Prueba del lector de la consulta personal de SIPRI con textos INVENTADOS (como en la captura de la clienta).
// Ejecutar: npm run test:sipri
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'vite';

const { leerConsulta } = await (async () => {
  const r = await build({
    logLevel: 'silent', configFile: false,
    build: { write: false, ssr: 'src/sipri/leer.ts', rollupOptions: { output: { format: 'es' } } },
  });
  const code = r.output[0].code;
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
})();

const tokens = [
  'Bolsa: 00590018 - ORIENTACIÓN EDUCATIVA P.E.S.', '×', 'Tras la última adjudicación',
  'Orden en Bolsa:', '⟦603⟧', 'Sit. tras la última adjudicación:', '⟦37⟧',
  'Situación en Tiempo tras la última adjudicación por provincias:',
  'Almería:', '⟦6⟧', 'Cádiz:', '⟦-⟧', 'Córdoba:', '⟦-⟧', 'Granada:', '⟦9⟧', 'Huelva:', '⟦-⟧', 'Jaén:', '⟦8⟧', 'Málaga:', '⟦-⟧', 'Sevilla:', '⟦-⟧',
];

test('lee orden, situación y provincias de la consulta personal', () => {
  const [b] = leerConsulta(tokens);
  assert.equal(b.puesto, '00590018');
  assert.equal(b.ordenEnBolsa, 603);
  assert.equal(b.situacionTrasAdjudicacion, 37);
  assert.deepEqual(b.porProvincia, { Almería: 6, Granada: 9, Jaén: 8 });
});

test('varias bolsas en la misma página', () => {
  const r = leerConsulta([...tokens, 'Bolsa:', '00590019 - FORMACIÓN Y ORIENTACIÓN LABORAL', 'Orden en Bolsa:', '1.204', 'Situación en tiempo real:', '⟦120⟧']);
  assert.equal(r.length, 2);
  assert.equal(r[1].ordenEnBolsa, 1204);
  assert.equal(r[1].situacionTiempoReal, 120);
});

test('página sin datos de bolsa (por ejemplo, trabajando) → nada', () => {
  assert.deepEqual(leerConsulta(['Situación tiempo real en bolsa', 'No está activo en ninguna bolsa.']), []);
});

test('texto pegado (copiar y pegar la página de SIPRI)', async () => {
  const { leerTextoPegado } = await import('data:text/javascript;base64,' + Buffer.from((await build({
    logLevel: 'silent', configFile: false,
    build: { write: false, ssr: 'src/sipri/leer.ts', rollupOptions: { output: { format: 'es' } } },
  })).output[0].code).toString('base64'));
  const texto = `Situación provisional en bolsa
Bolsa: 00590018 - ORIENTACIÓN EDUCATIVA P.E.S.
Tras la última adjudicación
Orden en Bolsa:\t603
Sit. tras la última adjudicación: 37
Situación en Tiempo tras la última adjudicación por provincias:
Almería: 6 Cádiz: - Córdoba: - Granada: 9
Huelva:\t-
Jaén:
8
Málaga: -  Sevilla: -`;
  const [b] = leerTextoPegado(texto);
  assert.equal(b.puesto, '00590018');
  assert.equal(b.ordenEnBolsa, 603);
  assert.equal(b.situacionTrasAdjudicacion, 37);
  assert.deepEqual(b.porProvincia, { Almería: 6, Granada: 9, Jaén: 8 });
});

test('SIPRI sin bolsa activa (trabajando)', async () => {
  const { sinBolsaActiva } = await import('data:text/javascript;base64,' + Buffer.from((await build({
    logLevel: 'silent', configFile: false,
    build: { write: false, ssr: 'src/sipri/leer.ts', rollupOptions: { output: { format: 'es' } } },
  })).output[0].code).toString('base64'));
  assert.equal(sinBolsaActiva(['Situación tiempo real en bolsa', 'No está activo en ninguna bolsa.', 'Recuerde que, si está actualmente ocupando una plaza…']), true);
  assert.equal(sinBolsaActiva('Bolsa: 00590018 - ORIENTACIÓN Orden en Bolsa: 603'), false);
});

test('formato nuevo de SIPRI (dic. 2026): «Sit. Provisional» y provincias sin título', () => {
  const nuevos = [
    'Situación Provisional en Bolsa a fecha de 13/12/2026. Recuerde que solo se muestran aquellas bolsas en las que se encuentra en estado activo a esa fecha.',
    'Bolsa', '00590011 - INGLÉS P.E.S.', 'Orden en Bolsa', '2210', 'Sit. Provisional', '455',
    'Almería', '301', 'Cádiz', '322', 'Córdoba', '340', 'Granada', '318', 'Huelva', '299', 'Jaén', '287', 'Málaga', '351', 'Sevilla', '362',
    'Bolsa00590006 - MATEMÁTICAS P.E.S.', 'Orden en Bolsa1120', 'Sit. Provisional 14',
    'Almería-', 'Cádiz5', 'Córdoba-', 'Granada-', 'Huelva-', 'Jaén-', 'Málaga4', 'Sevilla3',
  ];
  const [a, b] = leerConsulta(nuevos);
  assert.equal(a.ordenEnBolsa, 2210);
  assert.equal(a.situacionTrasAdjudicacion, 455);
  assert.equal(a.fechaProvisional, '2026-12-13');
  assert.equal(a.porProvincia.Sevilla, 362);
  assert.equal(Object.keys(a.porProvincia).length, 8);
  assert.equal(b.puesto, '00590006');
  assert.equal(b.ordenEnBolsa, 1120);
  assert.equal(b.situacionTrasAdjudicacion, 14);
  assert.deepEqual(b.porProvincia, { Cádiz: 5, Málaga: 4, Sevilla: 3 });
});

test('bloque «Bolsa» sin código (apartado tercero del Acuerdo): no se mezcla con la bolsa anterior', () => {
  const r = leerConsulta([
    'Bolsa', '00590006 - MATEMÁTICAS P.E.S.', 'Orden en Bolsa', '1120', 'Sit. Provisional', '14', 'Sevilla', '3',
    'Bolsa', 'Ordenado según el apartado tercero del Acuerdo de 18/07/2023: SERVICIOS A LA COMUNIDAD', 'Orden en Bolsa', '2900', 'Sit. Provisional', '1500', 'Sevilla', '700',
    'BolsaOrdenado según el apartado tercero del Acuerdo de 18/07/2023', 'Orden en Bolsa2901', 'Sit. Provisional 1501',
  ]);
  assert.equal(r.length, 1);
  assert.equal(r[0].ordenEnBolsa, 1120);
  assert.equal(r[0].situacionTrasAdjudicacion, 14);
  assert.deepEqual(r[0].porProvincia, { Sevilla: 3 });
});

test('página de tiempo real (dic. 2026): «Sit. en Tiempo Real» y provincias', () => {
  const [b] = leerConsulta(['Situación tiempo real en bolsa', 'A continuación se muestra la situación real en la que se encuentra',
    'Bolsa00590006 - MATEMÁTICAS P.E.S.', 'Orden en Bolsa1120', 'Sit. en Tiempo Real13', 'Almería2', 'Cádiz-', 'Granada3']);
  assert.equal(b.ordenEnBolsa, 1120);
  assert.equal(b.situacionTiempoReal, 13);
  assert.deepEqual(b.porProvincia, { Almería: 2, Granada: 3 });
});
