import "server-only";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { emptySpace, type Space } from "./model";

let database: DatabaseSync | undefined;
function db() {
  if (!database) {
    const dir = resolve(/* turbopackIgnore: true */ process.env.OPS_DATA_DIR || ".data");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const connection = new DatabaseSync(resolve(dir, "ops.sqlite"));
    connection.exec(`
      PRAGMA busy_timeout=5000;
      PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, time INTEGER NOT NULL, source TEXT NOT NULL, message TEXT NOT NULL);
    `);
    database = connection;
  }
  return database;
}

export function readSpace(): Space {
  const row = db().prepare("SELECT body FROM workspace WHERE id=1").get();
  return row ? JSON.parse(String(row.body)) : emptySpace();
}

// Single-workspace document with an independent, append-only audit history.
// Keep all network I/O outside the synchronous transaction.
export function update<T>(change: (state: Space) => T) {
  const conn = db();
  conn.exec("BEGIN IMMEDIATE");
  try {
    const state = readSpace();
    const before = state.revision;
    const result = change(state);
    const insert = conn.prepare("INSERT INTO audit (time,source,message) VALUES (?,?,?)");
    for (const event of state.events.slice(0, state.revision - before).reverse()) {
      insert.run(event.time, event.source, event.message);
    }
    conn.prepare("INSERT OR REPLACE INTO workspace VALUES (1, ?)").run(JSON.stringify(state));
    conn.exec("COMMIT");
    return { state, result };
  } catch (error) {
    conn.exec("ROLLBACK");
    throw error;
  }
}
