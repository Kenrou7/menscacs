-- Preferencias del usuario para llevarlas entre dispositivos.
-- NULL = no guardado: ese navegador conserva lo suyo. sound es 0 o 1.
CREATE TABLE user_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  theme TEXT,
  locale TEXT,
  sound INTEGER,
  updated_at INTEGER NOT NULL
);
