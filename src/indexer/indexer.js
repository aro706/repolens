import fs from "node:fs";
import path from "node:path";

import { getDatabase } from "../database/database.js";
import { parseSource } from "../parser/parser.js";
import { extractSymbols } from "../parser/symbols.js";
import { extractCalls } from "../parser/calls.js";
import { extractRoutes } from "../parser/routes.js";
import { extractImports } from "../parser/imports.js";

const SUPPORTED_EXTENSIONS = new Set([".js", ".mjs", ".cjs", ".jsx"]);

const IGNORED_DIRECTORIES = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  "coverage",
  ".next",
  ".cache",
]);

export function indexProject(projectName, rootPath) {
  const db = getDatabase();
  const absoluteRoot = path.resolve(rootPath);

  if (!fs.existsSync(absoluteRoot)) {
    throw new Error(`Project path does not exist: ${absoluteRoot}`);
  }

  const projectId = upsertProject(db, projectName, absoluteRoot);

  clearProjectIndex(db, projectId);

  const files = collectFiles(absoluteRoot);

  db.exec("BEGIN");

  try {
    for (const filePath of files) {
      indexFile(db, projectId, projectName, absoluteRoot, filePath);
    }

    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }

  return {
    projectName,
    rootPath: absoluteRoot,
    filesIndexed: files.length,
  };
}

function indexFile(db, projectId, projectName, rootPath, absoluteFilePath) {
  const source = fs.readFileSync(absoluteFilePath, "utf8");

  const relativePath = path
    .relative(rootPath, absoluteFilePath)
    .replaceAll("\\", "/");

  const tree = parseSource(source);

  try {
    const symbols = extractSymbols(tree.rootNode, relativePath, projectName);

    const calls = extractCalls(tree.rootNode, relativePath, projectName);

    const routes = extractRoutes(tree.rootNode, relativePath, projectName);

    const imports = extractImports(tree.rootNode, relativePath, projectName);

    const fileId = insertFile(db, projectId, relativePath);

    insertSymbols(db, fileId, symbols);
    insertCalls(db, fileId, calls);
    insertRoutes(db, fileId, routes);
    insertImports(db, fileId, imports);
  } finally {
    tree.delete();
  }
}

function collectFiles(directory) {
  const files = [];

  const entries = fs.readdirSync(directory, {
    withFileTypes: true,
  });

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      if (IGNORED_DIRECTORIES.has(entry.name)) {
        continue;
      }

      files.push(...collectFiles(fullPath));
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    const extension = path.extname(entry.name).toLowerCase();

    if (SUPPORTED_EXTENSIONS.has(extension)) {
      files.push(fullPath);
    }
  }

  return files;
}

function upsertProject(db, name, rootPath) {
  db.prepare(
    `
        INSERT INTO projects (name, root_path)
        VALUES (?, ?)
        ON CONFLICT(name)
        DO UPDATE SET root_path = excluded.root_path
    `,
  ).run(name, rootPath);

  const project = db
    .prepare(
      `
        SELECT id
        FROM projects
        WHERE name = ?
    `,
    )
    .get(name);

  return project.id;
}

function clearProjectIndex(db, projectId) {
  db.prepare(
    `
        DELETE FROM files
        WHERE project_id = ?
    `,
  ).run(projectId);
}

function insertFile(db, projectId, filePath) {
  const result = db
    .prepare(
      `
        INSERT INTO files (
            project_id,
            path
        )
        VALUES (?, ?)
    `,
    )
    .run(projectId, filePath);

  return Number(result.lastInsertRowid);
}

function insertSymbols(db, fileId, symbols) {
  const statement = db.prepare(`
        INSERT INTO symbols (
            file_id,
            name,
            qualified_name,
            type,
            start_line,
            end_line,
            exported
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

  for (const symbol of symbols) {
    statement.run(
      fileId,
      symbol.name,
      symbol.qualifiedName,
      symbol.type,
      symbol.startLine,
      symbol.endLine,
      symbol.exported ? 1 : 0,
    );
  }
}

function insertCalls(db, fileId, calls) {
  const statement = db.prepare(`
        INSERT INTO calls (
            file_id,
            caller,
            callee,
            line
        )
        VALUES (?, ?, ?, ?)
    `);

  for (const call of calls) {
    statement.run(fileId, call.caller, call.callee, call.line);
  }
}

function insertRoutes(db, fileId, routes) {
  const statement = db.prepare(`
        INSERT INTO routes (
            file_id,
            method,
            path,
            handler,
            line
        )
        VALUES (?, ?, ?, ?, ?)
    `);

  for (const route of routes) {
    statement.run(fileId, route.method, route.path, route.handler, route.line);
  }
}

function insertImports(db, fileId, imports) {
  const statement = db.prepare(`
        INSERT INTO imports (
            file_id,
            local_name,
            imported_name,
            source,
            line
        )
        VALUES (?, ?, ?, ?, ?)
    `);

  for (const item of imports) {
    statement.run(
      fileId,
      item.localName,
      item.importedName,
      item.source,
      item.line,
    );
  }
}


export function reindexFile(
    projectName,
    rootPath,
    absoluteFilePath
) {
    const db = getDatabase();

    const project = db.prepare(`
        SELECT id
        FROM projects
        WHERE name = ?
    `).get(projectName);

    if (!project) {
        throw new Error(
            `Project not indexed: ${projectName}`
        );
    }

    const absoluteRoot = path.resolve(rootPath);

    const relativePath = path
        .relative(absoluteRoot, absoluteFilePath)
        .replaceAll("\\", "/");

    db.exec("BEGIN");

    try {
        db.prepare(`
            DELETE FROM files
            WHERE project_id = ?
              AND path = ?
        `).run(
            project.id,
            relativePath
        );

        indexFile(
            db,
            project.id,
            projectName,
            absoluteRoot,
            absoluteFilePath
        );

        db.exec("COMMIT");
    } catch (error) {
        db.exec("ROLLBACK");
        throw error;
    }
}

export function removeIndexedFile(
    projectName,
    rootPath,
    absoluteFilePath
) {
    const db = getDatabase();

    const project = db.prepare(`
        SELECT id
        FROM projects
        WHERE name = ?
    `).get(projectName);

    if (!project) {
        return;
    }

    const relativePath = path
        .relative(
            path.resolve(rootPath),
            absoluteFilePath
        )
        .replaceAll("\\", "/");

    db.prepare(`
        DELETE FROM files
        WHERE project_id = ?
          AND path = ?
    `).run(
        project.id,
        relativePath
    );
}