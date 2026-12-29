-- Análisis guardados: el árbol de variantes que cada usuario arma sobre una partida terminada.
-- Es privado: una sola fila por usuario y partida, y solo la lee quien la guardó.
-- data es un JSON con solo las jugadas de las variantes (la partida se rearma desde games.moves).
CREATE TABLE analyses (
  user_id TEXT NOT NULL REFERENCES users(id),
  game_id TEXT NOT NULL REFERENCES games(id),
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, game_id)
);
