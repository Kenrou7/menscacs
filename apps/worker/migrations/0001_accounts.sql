-- Cuentas: usuarios, Elo declarado y sesiones.

-- username es NULL hasta el onboarding (SQLite permite varios NULL en un UNIQUE).
-- google_sub es NULL en los usuarios del ingreso de prueba (solo local y CI).
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  google_sub TEXT UNIQUE,
  email TEXT,
  username TEXT,
  username_lower TEXT UNIQUE,
  created_at INTEGER NOT NULL
);

-- Solo se guarda lo que el usuario cargó; el 1200 por defecto se resuelve al leer.
CREATE TABLE user_elo (
  user_id TEXT NOT NULL REFERENCES users(id),
  category TEXT NOT NULL,
  elo INTEGER NOT NULL,
  PRIMARY KEY (user_id, category)
);

-- Se guarda el hash SHA-256 del token, nunca el token.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX sessions_user_id ON sessions(user_id);
