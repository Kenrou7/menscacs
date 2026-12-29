import type { Color } from '@menscacs/core';
import type { ReactNode } from 'react';
import { useI18n } from '../i18n';
import { displayName } from '../i18n/displayName';
import { stripLabel, type StripPlayer } from './strip';

interface PlayerStripProps {
  color: Color;
  /** Sin jugador (tablero de análisis suelto) se muestra el color y no hay Elo. */
  player?: StripPlayer;
  /** Lugar a la derecha, reservado para el reloj. */
  children?: ReactNode;
}

function Silhouette() {
  return (
    <svg className="player-strip-image" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="8.5" r="4" />
      <path d="M3.5 22c0-5 3.8-8 8.5-8s8.5 3 8.5 8z" />
    </svg>
  );
}

/** Franja con la imagen, el nombre y el Elo de quien juega de un color; va arriba o abajo del tablero. */
export function PlayerStrip({ color, player, children }: PlayerStripProps) {
  const { t } = useI18n();
  const { name, elo } = stripLabel(player);
  return (
    <div className="player-strip" data-color={color}>
      {player?.imageUrl ? <img className="player-strip-image" src={player.imageUrl} alt="" /> : <Silhouette />}
      <span className="player-strip-name">
        {name === null ? t(color === 'white' ? 'player.white' : 'player.black') : displayName(name, t)}
      </span>
      {elo !== null && <span className="player-strip-elo">({elo})</span>}
      {children !== undefined && <span className="player-strip-aside">{children}</span>}
    </div>
  );
}
