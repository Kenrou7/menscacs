import { describe, expect, it } from 'vitest';
import { stripColors, stripLabel } from './strip';

describe('stripColors', () => {
  it('con las blancas abajo, las negras van arriba', () => {
    expect(stripColors('white')).toEqual({ top: 'black', bottom: 'white' });
  });

  it('al girar el tablero se intercambian', () => {
    expect(stripColors('black')).toEqual({ top: 'white', bottom: 'black' });
  });
});

describe('stripLabel', () => {
  it('muestra el nombre y el Elo cargado', () => {
    expect(stripLabel({ username: 'Pepe', elo: 1500 })).toEqual({ name: 'Pepe', elo: 1500 });
  });

  it('sin Elo cargado vale 1200', () => {
    expect(stripLabel({ username: 'Pepe' })).toEqual({ name: 'Pepe', elo: 1200 });
  });

  it('sin jugador no hay nombre ni Elo', () => {
    expect(stripLabel(undefined)).toEqual({ name: null, elo: null });
  });
});
