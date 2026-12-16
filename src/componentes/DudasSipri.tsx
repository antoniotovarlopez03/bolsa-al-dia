// Dudas frecuentes sobre la situación en bolsa (petición de Nerea, 16-12).
// Redactadas con palabras propias a partir de la Orden de 10 de junio de 2020; orientativas, no oficiales.
const DUDAS: Array<[string, React.ReactNode]> = [
  [
    '¿Qué es estar activo, activo no disponible o inactivo?',
    <ul>
      <li><strong>Activo:</strong> pueden convocarte. Si te convocan a puestos obligatorios, tienes que participar.</li>
      <li><strong>Activo no disponible:</strong> te convocan, pero justificas un motivo para no ocupar puesto (permiso por nacimiento o adopción, cuidado de un hijo menor de 3 años, enfermedad, cargo público, violencia de género o terrorismo). Sigues sumando tiempo en bolsa.</li>
      <li><strong>Inactivo:</strong> no te convocan y no sumas tiempo de servicio. Puede ser <em>voluntario</em> (lo pides tú, por ejemplo para cuidar a un familiar, trabajar en el exterior o por una beca) o <em>de oficio</em> (si no participas cuando estás obligado).</li>
    </ul>,
  ],
  [
    '¿Qué pasa si me convocan y no participo?',
    <p>Pasas a <strong>inactivo de oficio</strong> el resto del curso. Puedes pedir volver a activo una vez por curso; si vuelve a pasar, te excluyen de esa bolsa.</p>,
  ],
  [
    'Si estoy inactivo, ¿puedo pedir plazas voluntarias?',
    <p>Sí, si eres <strong>inactivo voluntario</strong>: puedes pedir puestos voluntarios de tus bolsas y de las provincias que tienes pedidas. Si no te adjudican, sigues inactivo. Si eres <strong>inactivo de oficio</strong>, no.</p>,
  ],
  [
    '¿Cuándo puedo volver a activo?',
    <p>Una vez por curso, en los <strong>últimos 10 días lectivos del primer o del segundo trimestre</strong>. Al empezar el curso siguiente, todo el mundo vuelve a estar activo.</p>,
  ],
  [
    '¿Qué documentación me piden si me convocan?',
    <p>Si solo participas, la solicitud (se firma con certificado digital, tarjeta DIPA o SMS). Si quieres pasar a <strong>activo no disponible</strong> o a <strong>inactivo</strong>, adjunta el documento que lo justifique: libro de familia, informe médico, certificado del organismo, resolución de la beca, etc.</p>,
  ],
  [
    '¿Y si me adjudican un puesto?',
    <>
      <p>Tienes <strong>2 días hábiles</strong> desde el día siguiente a la adjudicación para subir a SIPRI, si es tu primera vez o te lo piden:</p>
      <ul>
        <li>Certificado médico de aptitud (no hace falta si trabajaste en el mismo cuerpo y especialidad hace menos de 3 meses).</li>
        <li>Título que da acceso al puesto (máster, B2…).</li>
        <li>Número de la Seguridad Social e IBAN.</li>
        <li>DNI y certificado de delitos sexuales, solo si no autorizas que los consulten.</li>
        <li>La declaración del Anexo V de la convocatoria.</li>
      </ul>
      <p>Si no la presentas, pueden excluirte de la bolsa. Luego, ve al centro en la fecha que diga la adjudicación.</p>
    </>,
  ],
];

export function DudasSipri() {
  return (
    <div className="tarjeta dudas">
      {DUDAS.map(([pregunta, respuesta]) => (
        <details key={pregunta} className="duda">
          <summary>{pregunta}</summary>
          <div className="duda-texto">{respuesta}</div>
        </details>
      ))}
      <p className="duda-nota">Resumen orientativo de la Orden de 10 de junio de 2020, que regula SIPRI y las bolsas docentes. No es información oficial.</p>
    </div>
  );
}

// Ritmo habitual de la semana en SIPRI (pregunta 9 del folleto), en pequeño.
export function EsquemaSemana() {
  const fila = (pasos: string[]) => (
    <div className="semana-fila">
      {pasos.map((p, i) => (
        <span key={p} className={i === 0 ? 'semana-paso primero' : 'semana-paso'}>{p}</span>
      ))}
    </div>
  );
  return (
    <div className="semana" aria-label="Ritmo habitual de SIPRI">
      <p className="semana-titulo">Así va la semana, normalmente</p>
      {fila(['Martes · convocatoria', 'Jueves · adjudicación', 'Lunes · incorporación'])}
      {fila(['Jueves · convocatoria', 'Lunes · adjudicación', 'Miércoles · incorporación'])}
    </div>
  );
}
