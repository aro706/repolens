import { DatabaseSync } from "node:sqlite";
import path from "node:path";

let db = null;

export function initDatabase() {
  if (db) {
    return db;
  }

  const dbPath = path.resolve("repolens.db");

  db = new DatabaseSync(dbPath);

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;


        CREATE TABLE IF NOT EXISTS projects (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            root_path TEXT NOT NULL UNIQUE
        );

        CREATE TABLE IF NOT EXISTS files (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            project_id INTEGER NOT NULL,
            path TEXT NOT NULL,

            FOREIGN KEY (project_id)
                REFERENCES projects(id)
                ON DELETE CASCADE,

            UNIQUE(project_id, path)
        );

        CREATE TABLE IF NOT EXISTS symbols (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            file_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            qualified_name TEXT,
            type TEXT NOT NULL,
            start_line INTEGER NOT NULL,
            end_line INTEGER NOT NULL,
            exported INTEGER NOT NULL DEFAULT 0,

            FOREIGN KEY (file_id)
                REFERENCES files(id)
                ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS calls (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            file_id INTEGER NOT NULL,
            caller TEXT NOT NULL,
            callee TEXT NOT NULL,
            line INTEGER NOT NULL,

            FOREIGN KEY (file_id)
                REFERENCES files(id)
                ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS routes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            file_id INTEGER NOT NULL,
            method TEXT NOT NULL,
            path TEXT NOT NULL,
            handler TEXT,
            line INTEGER NOT NULL,

            FOREIGN KEY (file_id)
                REFERENCES files(id)
                ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS imports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            file_id INTEGER NOT NULL,
            local_name TEXT NOT NULL,
            imported_name TEXT,
            source TEXT NOT NULL,
            line INTEGER NOT NULL,

            FOREIGN KEY (file_id)
                REFERENCES files(id)
                ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_files_project
            ON files(project_id);

        CREATE INDEX IF NOT EXISTS idx_symbols_name
            ON symbols(name);

        CREATE INDEX IF NOT EXISTS idx_symbols_qualified_name
            ON symbols(qualified_name);

        CREATE INDEX IF NOT EXISTS idx_symbols_file
            ON symbols(file_id);

        CREATE INDEX IF NOT EXISTS idx_calls_caller
            ON calls(caller);

        CREATE INDEX IF NOT EXISTS idx_calls_callee
            ON calls(callee);

        CREATE INDEX IF NOT EXISTS idx_calls_file
            ON calls(file_id);

        CREATE INDEX IF NOT EXISTS idx_routes_path
            ON routes(path);

        CREATE INDEX IF NOT EXISTS idx_routes_handler
            ON routes(handler);

        CREATE INDEX IF NOT EXISTS idx_imports_file
            ON imports(file_id);

        CREATE INDEX IF NOT EXISTS idx_imports_source
            ON imports(source);

        CREATE INDEX IF NOT EXISTS idx_imports_local
            ON imports(local_name);

        CREATE INDEX IF NOT EXISTS idx_imports_imported
            ON imports(imported_name);
    `);

  return db;
}

export function getDatabase() {
  if (!db) {
    throw new Error("Database has not been initialized");
  }

  return db;
}

export function closeDatabase() {
  if (db) {
    db.close();
    db = null;
  }
}
