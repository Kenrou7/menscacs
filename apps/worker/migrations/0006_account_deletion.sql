-- Borrado de cuenta: la fila de users se conserva para que las partidas y los torneos sigan
-- apuntando a ella. Al borrar, google_sub, email, username y username_lower quedan en NULL
-- y deleted_at guarda cuándo ocurrió; la web muestra "Usuario eliminado".
ALTER TABLE users ADD COLUMN deleted_at INTEGER;
