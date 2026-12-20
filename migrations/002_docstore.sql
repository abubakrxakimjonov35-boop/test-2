-- ZeppLine (yangi interfeys) uchun umumiy hujjat ombori va fayllar jadvali.
-- coll = to'plam yo'li (masalan "chats/abc123/msgs"), id = hujjat identifikatori.
CREATE TABLE IF NOT EXISTS docs (
  coll TEXT NOT NULL,
  id TEXT NOT NULL,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (coll, id)
) WITHOUT ROWID;

-- Yuklangan fayllar (rasm, video, ovozli xabar, PDF...). Fayl o'zi data/assets/<id> da.
CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
