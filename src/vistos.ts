// «Nueva»: convocatorias publicadas desde la última vez que se abrió la app en este dispositivo.
// Se lee al arrancar (ANTERIOR) y se guarda la más reciente para la próxima visita.
const CLAVE = 'bolsa-al-dia:ultima-convocatoria-vista';

const ANTERIOR: string | null = (() => {
  try {
    return localStorage.getItem(CLAVE);
  } catch {
    return null;
  }
})();

/** La primera vez que se usa la app no se marca nada como nuevo. */
export const esNueva = (id: string) => ANTERIOR !== null && id > ANTERIOR;

export function recordarVista(id: string | undefined): void {
  if (!id) return;
  try {
    const guardada = localStorage.getItem(CLAVE);
    if (!guardada || id > guardada) localStorage.setItem(CLAVE, id);
  } catch {
    /* modo privado */
  }
}
