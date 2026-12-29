-- Torneos: la configuración que fija el organizador y quiénes se inscribieron.
-- Los emparejamientos y las partidas del torneo llegan con otra migración.
-- time_control y handicap son JSON (el ritmo es siempre con reloj; handicap NULL = apagado).
-- category es la del ritmo y define de qué Elo declarado sale el orden inicial.
-- status NO lleva CHECK a propósito: los estados siguen creciendo (hoy registration, closed y started)
-- y SQLite no permite cambiar un CHECK sin rehacer la tabla.
CREATE TABLE tournaments (
  id TEXT PRIMARY KEY,
  organizer_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  system TEXT NOT NULL,
  rounds INTEGER NOT NULL,
  time_control TEXT NOT NULL,
  category TEXT NOT NULL,
  break_minutes INTEGER NOT NULL,
  handicap TEXT,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  started_at INTEGER
);

-- La lista pública pide los no terminados, los más recientes primero.
CREATE INDEX tournaments_status_created ON tournaments (status, created_at);

-- Una fila por inscripto. seed y elo quedan en NULL hasta que el torneo empieza:
-- ahí se congelan el orden inicial (0 = cabeza de serie) y el Elo declarado de la categoría.
CREATE TABLE tournament_players (
  tournament_id TEXT NOT NULL REFERENCES tournaments(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  joined_at INTEGER NOT NULL,
  seed INTEGER,
  elo INTEGER,
  PRIMARY KEY (tournament_id, user_id)
);
