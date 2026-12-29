-- Partidas terminadas o anuladas. Mientras se juegan viven en su Durable Object;
-- acá queda el registro final, una sola fila por partida.

-- time_control y handicap son JSON; moves es un JSON con san, uci, clockMs y spentMs de cada jugada.
-- reason es el motivo del resultado, o 'no_first_move' en las anuladas (winner NULL en ese caso y en las tablas).
CREATE TABLE games (
  id TEXT PRIMARY KEY,
  white_id TEXT NOT NULL REFERENCES users(id),
  black_id TEXT NOT NULL REFERENCES users(id),
  category TEXT NOT NULL,
  time_control TEXT NOT NULL,
  handicap TEXT,
  white_elo INTEGER NOT NULL,
  black_elo INTEGER NOT NULL,
  white_start_ms INTEGER NOT NULL,
  black_start_ms INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('finished', 'aborted')),
  winner TEXT CHECK (winner IN ('white', 'black')),
  reason TEXT,
  moves TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER NOT NULL
);

CREATE INDEX games_white_ended ON games(white_id, ended_at);
CREATE INDEX games_black_ended ON games(black_id, ended_at);
