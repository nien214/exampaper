import Database from "better-sqlite3";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const DB_PATH = resolve(ROOT, "data", "exampaper.db");

let db;

function ensureDatabaseFile() {
  if (!existsSync(DB_PATH)) {
    throw new Error(`Database not found at ${DB_PATH}. Run "npm run db:build" first.`);
  }
}

function getDatabase() {
  if (!db) {
    ensureDatabaseFile();
    db = new Database(DB_PATH);
    db.pragma("journal_mode = WAL");
  }

  return db;
}

function mapPassage(row) {
  return {
    id: row.ID,
    title: row.Title,
    author: row.Author,
    source: row.Source,
    fulltext: row.Fulltext ?? "",
    genre: row.Genre
  };
}

export function getPassageById(id) {
  const row = getDatabase()
    .prepare(`SELECT "ID", "Title", "Author", "Source", "Fulltext", "Genre" FROM passages WHERE "ID" = ?`)
    .get(id);

  return row ? mapPassage(row) : null;
}

export function listPassages({ search = "", genre = "", missingOnly = false } = {}) {
  const clauses = [];
  const params = [];

  if (genre) {
    clauses.push(`"Genre" = ?`);
    params.push(genre);
  }

  if (search) {
    clauses.push(`("Title" LIKE ? OR "Author" LIKE ? OR "Source" LIKE ?)`);
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  if (missingOnly) {
    clauses.push(`("Fulltext" IS NULL OR trim("Fulltext") = '')`);
  }

  const whereClause = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = getDatabase()
    .prepare(
      `SELECT "ID", "Title", "Author", "Source", "Genre",
              CASE WHEN "Fulltext" IS NULL OR trim("Fulltext") = '' THEN 0 ELSE 1 END AS hasFulltext,
              length(COALESCE("Fulltext", '')) AS fulltextLength
       FROM passages
       ${whereClause}
       ORDER BY "ID" ASC`
    )
    .all(...params);

  return rows.map((row) => ({
    id: row.ID,
    title: row.Title,
    author: row.Author,
    source: row.Source,
    genre: row.Genre,
    hasFulltext: Boolean(row.hasFulltext),
    fulltextLength: row.fulltextLength
  }));
}

export function updatePassageFulltext(id, fulltext) {
  const normalized = typeof fulltext === "string" && fulltext.trim() ? fulltext.trim() : null;

  getDatabase()
    .prepare(`UPDATE passages SET "Fulltext" = ? WHERE "ID" = ?`)
    .run(normalized, id);

  return getPassageById(id);
}

export function getOverview() {
  const total = getDatabase().prepare(`SELECT COUNT(*) AS count FROM passages`).get().count;
  const modern = getDatabase()
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN "Fulltext" IS NULL OR trim("Fulltext") = '' THEN 0 ELSE 1 END) AS ready
       FROM passages
       WHERE "Genre" IN ('记叙文', '说明文', '论说文')`
    )
    .get();
  const classical = getDatabase()
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN "Fulltext" IS NULL OR trim("Fulltext") = '' THEN 0 ELSE 1 END) AS ready
       FROM passages
       WHERE "Genre" IN ('古文', '诗歌')`
    )
    .get();
  const byGenre = getDatabase()
    .prepare(`SELECT "Genre" AS genre, COUNT(*) AS count FROM passages GROUP BY "Genre" ORDER BY "Genre"`)
    .all();

  return {
    dbPath: DB_PATH,
    total,
    modern: {
      total: modern.total,
      ready: modern.ready ?? 0,
      missing: modern.total - (modern.ready ?? 0)
    },
    classical: {
      total: classical.total,
      ready: classical.ready ?? 0,
      missing: classical.total - (classical.ready ?? 0)
    },
    byGenre
  };
}
