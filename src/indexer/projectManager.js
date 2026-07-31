import { getDatabase } from "../database/database.js";

export function listProjects() {
    const db = getDatabase();

    return db.prepare(`
        SELECT
            p.id,
            p.name,
            p.root_path AS rootPath,
            COUNT(DISTINCT f.id) AS files
        FROM projects p
        LEFT JOIN files f
            ON f.project_id = p.id
        GROUP BY p.id, p.name, p.root_path
        ORDER BY p.name
    `).all();
}

export function getProject(projectName) {
    const db = getDatabase();

    return db.prepare(`
        SELECT
            id,
            name,
            root_path AS rootPath
        FROM projects
        WHERE name = ?
    `).get(projectName) ?? null;
}

export function removeProject(projectName) {
    const db = getDatabase();

    const result = db.prepare(`
        DELETE FROM projects
        WHERE name = ?
    `).run(projectName);

    return result.changes > 0;
}

export function projectExists(projectName) {
    const db = getDatabase();

    const result = db.prepare(`
        SELECT 1
        FROM projects
        WHERE name = ?
        LIMIT 1
    `).get(projectName);

    return Boolean(result);
}