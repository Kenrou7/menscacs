import { describe, expect, it } from 'vitest';
import { keyIntent, moveFocus } from './keyboard';

describe('moveFocus', () => {
  it('con blancas abajo, ↑ sube de fila y → va a la columna siguiente', () => {
    expect(moveFocus('e4', 'ArrowUp', 'white')).toBe('e5');
    expect(moveFocus('e4', 'ArrowDown', 'white')).toBe('e3');
    expect(moveFocus('e4', 'ArrowRight', 'white')).toBe('f4');
    expect(moveFocus('e4', 'ArrowLeft', 'white')).toBe('d4');
  });
  it('con negras abajo, las flechas siguen la pantalla', () => {
    expect(moveFocus('e4', 'ArrowUp', 'black')).toBe('e3');
    expect(moveFocus('e4', 'ArrowDown', 'black')).toBe('e5');
    expect(moveFocus('e4', 'ArrowRight', 'black')).toBe('d4');
    expect(moveFocus('e4', 'ArrowLeft', 'black')).toBe('f4');
  });
  it('se queda en el borde', () => {
    expect(moveFocus('a1', 'ArrowLeft', 'white')).toBe('a1');
    expect(moveFocus('a1', 'ArrowDown', 'white')).toBe('a1');
    expect(moveFocus('h8', 'ArrowUp', 'white')).toBe('h8');
    expect(moveFocus('h8', 'ArrowRight', 'white')).toBe('h8');
    expect(moveFocus('h1', 'ArrowLeft', 'black')).toBe('h1');
    expect(moveFocus('a8', 'ArrowDown', 'black')).toBe('a8');
  });
  it('Inicio y Fin van a los extremos de la fila en pantalla', () => {
    expect(moveFocus('e4', 'Home', 'white')).toBe('a4');
    expect(moveFocus('e4', 'End', 'white')).toBe('h4');
    expect(moveFocus('e4', 'Home', 'black')).toBe('h4');
    expect(moveFocus('e4', 'End', 'black')).toBe('a4');
  });
  it('devuelve null con teclas que no navegan', () => {
    expect(moveFocus('e4', 'a', 'white')).toBeNull();
    expect(moveFocus('e4', 'Enter', 'white')).toBeNull();
  });
});

describe('moveFocus con historyKeys', () => {
  const history = { historyKeys: true };
  it('deja pasar ←, →, Inicio y Fin sin Mayús', () => {
    for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End']) {
      expect(moveFocus('e4', key, 'white', history)).toBeNull();
    }
  });
  it('Mayús+←/→ mueven el foco en horizontal', () => {
    expect(moveFocus('e4', 'ArrowRight', 'white', { ...history, shift: true })).toBe('f4');
    expect(moveFocus('e4', 'ArrowLeft', 'black', { ...history, shift: true })).toBe('f4');
  });
  it('↑ y ↓ siguen moviendo el foco', () => {
    expect(moveFocus('e4', 'ArrowUp', 'white', history)).toBe('e5');
    expect(moveFocus('e4', 'ArrowDown', 'white', history)).toBe('e3');
  });
  it('los dígitos no navegan', () => {
    expect(moveFocus('e4', '1', 'white', history)).toBeNull();
  });
  it('sin la opción, Mayús no cambia nada', () => {
    expect(moveFocus('e4', 'ArrowRight', 'white', { shift: true })).toBe('f4');
  });
});

describe('keyIntent', () => {
  it('Enter y Espacio activan, Escape cancela', () => {
    expect(keyIntent('Enter')).toBe('activate');
    expect(keyIntent(' ')).toBe('activate');
    expect(keyIntent('Escape')).toBe('cancel');
    expect(keyIntent('x')).toBeNull();
  });
});
