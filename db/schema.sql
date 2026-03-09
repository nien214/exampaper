CREATE TABLE IF NOT EXISTS passages (
  "ID" INTEGER PRIMARY KEY,
  "Title" TEXT NOT NULL,
  "Author" TEXT NOT NULL,
  "Source" TEXT NOT NULL,
  "Fulltext" TEXT,
  "Genre" TEXT NOT NULL CHECK ("Genre" IN ('记叙文', '说明文', '论说文', '古文', '诗歌'))
);

CREATE INDEX IF NOT EXISTS idx_passages_genre ON passages ("Genre");
