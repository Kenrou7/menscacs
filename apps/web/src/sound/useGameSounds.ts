import type { Color, LiveGameView } from '@menscacs/core';
import { useEffect, useRef } from 'react';
import { baseMs, remainingMs } from '../game/clockDisplay';
import type { Snapshot } from '../game/useLiveGame';
import { useTick } from '../game/useTick';
import { crossedLowTime, lowTimeThresholdMs, soundForUpdate } from './events';
import { playSound } from './synth';

const startingMsOf = (view: LiveGameView, color: Color): number => view.startingMs?.[color] ?? baseMs(view);

/**
 * Suena lo que va pasando en la partida: jugada, captura, jaque y final, comparando cada estado con el anterior.
 * El aviso de poco tiempo es solo para quien juega, sobre su reloj tal como se ve, y una vez por partida;
 * por correspondencia no hay reloj y nunca suena.
 */
export function useGameSounds(snapshot: Snapshot, mine: Color | null): void {
  const { view, offset, receivedAt } = snapshot;
  const previousView = useRef<LiveGameView | null>(null);
  const previousMs = useRef<number | null>(null);
  const warned = useRef(false);

  useEffect(() => {
    const sound = soundForUpdate(previousView.current, view);
    previousView.current = view;
    if (sound) playSound(sound);
  }, [view]);

  const ticking = mine !== null && view.status === 'started' && view.timeControl.kind === 'clock' && view.clock?.running === mine;
  const tick = useTick(ticking);
  const ms = mine === null ? null : remainingMs(view, mine, Math.max(tick, receivedAt), offset);

  useEffect(() => {
    if (mine === null || ms === null || !ticking) {
      previousMs.current = null;
      return;
    }
    if (!warned.current && crossedLowTime(previousMs.current, ms, lowTimeThresholdMs(startingMsOf(view, mine)))) {
      warned.current = true;
      playSound('lowTime');
    }
    previousMs.current = ms;
  }, [ms, ticking, mine, view]);
}
