CREATE TABLE IF NOT EXISTS boards (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  board_json TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS images (
  key TEXT PRIMARY KEY,
  board_id TEXT NOT NULL,
  content_type TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(board_id) REFERENCES boards(id)
);
CREATE INDEX IF NOT EXISTS idx_images_board ON images(board_id);