import { getDatabase } from "../database/database.js";

export function searchSymbols(
    query,
    projectName = null,
    limit = 50,
    offset = 0
) {
    const db = getDatabase();
    const pattern = `%${query}%`;

    if (projectName) {
        return db.prepare(`
            SELECT
                s.name,
                s.qualified_name AS qualifiedName,
                s.type,
                s.start_line AS startLine,
                s.end_line AS endLine,
                s.exported,
                f.path AS filePath,
                p.name AS projectName
            FROM symbols s
            JOIN files f ON s.file_id = f.id
            JOIN projects p ON f.project_id = p.id
            WHERE p.name = ?
              AND (
                    s.name LIKE ?
                    OR s.qualified_name LIKE ?
              )
            ORDER BY
                CASE
                    WHEN s.qualified_name = ? THEN 0
                    WHEN s.name = ? THEN 1
                    WHEN s.qualified_name LIKE ? THEN 2
                    WHEN s.name LIKE ? THEN 3
                    ELSE 4
                END,
                s.exported DESC,
                s.name
            LIMIT ? OFFSET ?
        `).all(
            projectName,
            pattern,
            pattern,
            query,
            query,
            `${query}%`,
            `${query}%`,
            limit,
            offset
        );
    }

    return db.prepare(`
        SELECT
            s.name,
            s.qualified_name AS qualifiedName,
            s.type,
            s.start_line AS startLine,
            s.end_line AS endLine,
            s.exported,
            f.path AS filePath,
            p.name AS projectName
        FROM symbols s
        JOIN files f ON s.file_id = f.id
        JOIN projects p ON f.project_id = p.id
        WHERE
            s.name LIKE ?
            OR s.qualified_name LIKE ?
        ORDER BY
            CASE
                WHEN s.qualified_name = ? THEN 0
                WHEN s.name = ? THEN 1
                WHEN s.qualified_name LIKE ? THEN 2
                WHEN s.name LIKE ? THEN 3
                ELSE 4
            END,
            s.exported DESC,
            s.name
        LIMIT ? OFFSET ?
    `).all(
        pattern,
        pattern,
        query,
        query,
        `${query}%`,
        `${query}%`,
        limit,
        offset
    );
}

export function searchRoutes(
    query,
    projectName = null,
    limit = 50,
    offset = 0
) {
    const db = getDatabase();
    const pattern = `%${query}%`;

    if (projectName) {
        return db.prepare(`
            SELECT
                r.method,
                r.path,
                r.handler,
                r.line,
                f.path AS filePath,
                p.name AS projectName
            FROM routes r
            JOIN files f ON r.file_id = f.id
            JOIN projects p ON f.project_id = p.id
            WHERE p.name = ?
              AND (
                    r.path LIKE ?
                    OR r.handler LIKE ?
              )
            ORDER BY
                CASE
                    WHEN r.path = ? THEN 0
                    WHEN r.handler = ? THEN 1
                    ELSE 2
                END,
                r.path
            LIMIT ? OFFSET ?
        `).all(
            projectName,
            pattern,
            pattern,
            query,
            query,
            limit,
            offset
        );
    }

    return db.prepare(`
        SELECT
            r.method,
            r.path,
            r.handler,
            r.line,
            f.path AS filePath,
            p.name AS projectName
        FROM routes r
        JOIN files f ON r.file_id = f.id
        JOIN projects p ON f.project_id = p.id
        WHERE
            r.path LIKE ?
            OR r.handler LIKE ?
        ORDER BY
            CASE
                WHEN r.path = ? THEN 0
                WHEN r.handler = ? THEN 1
                ELSE 2
            END,
            r.path
        LIMIT ? OFFSET ?
    `).all(
        pattern,
        pattern,
        query,
        query,
        limit,
        offset
    );
}

export function findCallers(symbol, projectName) {
    const db = getDatabase();

    return db.prepare(`
        SELECT
            c.caller,
            c.callee,
            c.line,
            f.path AS filePath
        FROM calls c
        JOIN files f ON c.file_id = f.id
        JOIN projects p ON f.project_id = p.id
        WHERE p.name = ?
          AND c.callee = ?
        ORDER BY f.path, c.line
    `).all(projectName, symbol);
}

export function findCallees(symbol, projectName) {
    const db = getDatabase();

    return db.prepare(`
        SELECT
            c.caller,
            c.callee,
            c.line,
            f.path AS filePath
        FROM calls c
        JOIN files f ON c.file_id = f.id
        JOIN projects p ON f.project_id = p.id
        WHERE p.name = ?
          AND c.caller = ?
        ORDER BY f.path, c.line
    `).all(projectName, symbol);
}

export function getProjectOverview(projectName) {
    const db = getDatabase();

    const project = db.prepare(`
        SELECT id, name, root_path AS rootPath
        FROM projects
        WHERE name = ?
    `).get(projectName);

    if (!project) {
        return null;
    }

    const stats = db.prepare(`
        SELECT
            (SELECT COUNT(*)
             FROM files
             WHERE project_id = ?) AS files,

            (SELECT COUNT(*)
             FROM symbols s
             JOIN files f ON s.file_id = f.id
             WHERE f.project_id = ?) AS symbols,

            (SELECT COUNT(*)
             FROM calls c
             JOIN files f ON c.file_id = f.id
             WHERE f.project_id = ?) AS calls,

            (SELECT COUNT(*)
             FROM routes r
             JOIN files f ON r.file_id = f.id
             WHERE f.project_id = ?) AS routes
    `).get(
        project.id,
        project.id,
        project.id,
        project.id
    );

    return {
        ...project,
        ...stats
    };
}