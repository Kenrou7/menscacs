const MAX_LENGTH = 200;
// Solo ASCII imprimible sin espacios y sin contrabarra: lo demás (controles, espacios, otros alfabetos) se rechaza.
const FORBIDDEN = /[^\x21-\x7e]|\\/;
// Una barra, contrabarra o carácter de control codificados pueden reinterpretarse como otro destino.
const ENCODED_TRICKS = /%(?:2f|5c|0[0-9a-f]|1[0-9a-f]|7f)/i;

/**
 * Ruta interna a la que volver después de ingresar (`?next=`). Solo acepta rutas relativas del mismo
 * sitio, para que nadie pueda usar el link para mandar a otra página (open redirect).
 */
export function safeReturnPath(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_LENGTH) return null;
  if (!value.startsWith('/') || value.startsWith('//')) return null;
  if (FORBIDDEN.test(value) || ENCODED_TRICKS.test(value)) return null;
  return value;
}
