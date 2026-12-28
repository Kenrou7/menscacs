import { Game } from '@menscacs/core';
import { describe, expect, it } from 'vitest';
import {
  IDLE,
  legalTargets,
  promotionChoices,
  transition,
  type InteractionAction,
  type InteractionState,
  type Transition,
} from './interaction';

const start = new Game().legalMoves();
// Coronación con captura: el peón de b7 puede ir a b8 o capturar en a8.
const promo = new Game('r3k3/1P6/8/8/8/8/8/4K3 w - - 0 1').legalMoves();
// Captura al paso disponible: e5xd6.
const enPassant = new Game('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1').legalMoves();

const run = (
  state: InteractionState,
  action: InteractionAction,
  legalMoves = start,
  enabled = true,
): Transition => transition(state, action, { legalMoves, enabled });

const selected = (from: string): InteractionState => ({ kind: 'selected', from });

describe('toque', () => {
  it('tocar una pieza con jugadas la selecciona', () => {
    expect(run(IDLE, { type: 'tap', square: 'e2' }).state).toEqual(selected('e2'));
  });
  it('tocar una casilla vacía o una pieza sin jugadas no selecciona', () => {
    expect(run(IDLE, { type: 'tap', square: 'e4' }).state).toEqual(IDLE);
    expect(run(IDLE, { type: 'tap', square: 'a1' }).state).toEqual(IDLE);
    expect(run(IDLE, { type: 'tap', square: 'e7' }).state).toEqual(IDLE);
  });
  it('tocar un destino legal produce la jugada', () => {
    expect(run(selected('e2'), { type: 'tap', square: 'e4' })).toEqual({
      state: IDLE,
      move: { from: 'e2', to: 'e4' },
    });
  });
  it('tocar otra pieza propia cambia la selección', () => {
    expect(run(selected('e2'), { type: 'tap', square: 'g1' })).toEqual({ state: selected('g1') });
  });
  it('tocar la misma pieza deselecciona', () => {
    expect(run(selected('e2'), { type: 'tap', square: 'e2' })).toEqual({ state: IDLE });
  });
  it('tocar una casilla no legal deselecciona', () => {
    expect(run(selected('e2'), { type: 'tap', square: 'e5' })).toEqual({ state: IDLE });
    expect(run(selected('e2'), { type: 'tap', square: 'e8' })).toEqual({ state: IDLE });
  });
});

describe('arrastre', () => {
  it('empezar a arrastrar selecciona la pieza si tiene jugadas', () => {
    expect(run(IDLE, { type: 'dragStart', square: 'g1' }).state).toEqual(selected('g1'));
    expect(run(IDLE, { type: 'dragStart', square: 'a1' }).state).toEqual(IDLE);
  });
  it('soltar en un destino legal produce la jugada', () => {
    expect(run(selected('g1'), { type: 'drop', square: 'f3' })).toEqual({
      state: IDLE,
      move: { from: 'g1', to: 'f3' },
    });
  });
  it('soltar donde se agarró deja la pieza seleccionada', () => {
    expect(run(selected('g1'), { type: 'drop', square: 'g1' })).toEqual({ state: selected('g1') });
  });
  it('soltar en una casilla no legal o afuera cancela sin jugada', () => {
    expect(run(selected('g1'), { type: 'drop', square: 'g3' })).toEqual({ state: IDLE });
    expect(run(selected('g1'), { type: 'drop', square: null })).toEqual({ state: IDLE });
  });
});

describe('destinos legales', () => {
  it('marca puntos en casillas vacías', () => {
    expect(legalTargets(selected('g1'), start)).toEqual([
      { square: 'f3', capture: false },
      { square: 'h3', capture: false },
    ]);
  });
  it('marca las capturas, también al paso', () => {
    const targets = legalTargets(selected('e5'), enPassant);
    expect(targets).toContainEqual({ square: 'd6', capture: true });
    expect(targets).toContainEqual({ square: 'e6', capture: false });
  });
  it('sin selección no hay destinos', () => {
    expect(legalTargets(IDLE, start)).toEqual([]);
  });
});

describe('coronación', () => {
  it('llegar a la última fila pide elegir pieza en vez de jugar', () => {
    expect(run(selected('b7'), { type: 'tap', square: 'b8' }, promo)).toEqual({
      state: { kind: 'promoting', from: 'b7', to: 'b8' },
    });
    expect(run(selected('b7'), { type: 'drop', square: 'a8' }, promo).state).toEqual({
      kind: 'promoting',
      from: 'b7',
      to: 'a8',
    });
  });
  it('ofrece dama, torre, alfil y caballo', () => {
    expect(promotionChoices({ kind: 'promoting', from: 'b7', to: 'b8' }, promo)).toEqual(['q', 'r', 'b', 'n']);
    expect(promotionChoices(IDLE, promo)).toEqual([]);
  });
  it('elegir pieza produce la jugada con la coronación', () => {
    expect(run({ kind: 'promoting', from: 'b7', to: 'b8' }, { type: 'choosePromotion', piece: 'n' }, promo)).toEqual({
      state: IDLE,
      move: { from: 'b7', to: 'b8', promotion: 'n' },
    });
  });
  it('cancelar vuelve a la selección sin jugada', () => {
    expect(run({ kind: 'promoting', from: 'b7', to: 'b8' }, { type: 'cancel' }, promo)).toEqual({
      state: selected('b7'),
    });
  });
  it('mientras se elige, tocar el tablero cancela y soltar no hace nada', () => {
    const promoting: InteractionState = { kind: 'promoting', from: 'b7', to: 'b8' };
    expect(run(promoting, { type: 'tap', square: 'e1' }, promo)).toEqual({ state: selected('b7') });
    expect(run(promoting, { type: 'drop', square: 'e1' }, promo)).toEqual({ state: promoting });
  });
  it('elegir una pieza que no se ofrece no juega', () => {
    const promoting: InteractionState = { kind: 'promoting', from: 'b7', to: 'b8' };
    // @ts-expect-error: el rey no es una coronación válida
    expect(run(promoting, { type: 'choosePromotion', piece: 'k' }, promo).move).toBeUndefined();
  });
});

describe('cancelar', () => {
  it('Escape deselecciona', () => {
    expect(run(selected('e2'), { type: 'cancel' })).toEqual({ state: IDLE });
    expect(run(IDLE, { type: 'cancel' })).toEqual({ state: IDLE });
  });
});

describe('interacción deshabilitada', () => {
  it('ninguna acción selecciona ni juega', () => {
    for (const action of [
      { type: 'tap', square: 'e2' },
      { type: 'dragStart', square: 'e2' },
      { type: 'drop', square: 'e4' },
    ] as const) {
      expect(run(selected('e2'), action, start, false)).toEqual({ state: IDLE });
    }
  });
});
