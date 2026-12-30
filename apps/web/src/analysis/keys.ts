/**
 * Lo que ignora el atajo de teclado de la revisión. A diferencia de la lista de la partida, el tablero (`role="grid"`)
 * no está: ahí las flechas siempre recorren el análisis. Sí está el selector de coronación, que usa las flechas.
 */
export const ANALYSIS_IGNORED_TARGETS = 'input, textarea, select, [contenteditable="true"], dialog[open], .board-promotion';

/** Número de variante (1 a 9) que pide una tecla sin modificadores; `null` si no es un dígito del 1 al 9. */
export function variationNumber(key: string, modified: boolean): number | null {
  if (modified || !/^[1-9]$/.test(key)) return null;
  return Number(key);
}
