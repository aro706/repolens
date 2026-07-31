import { getDatabase } from "../database/database.js";

export function analyzeImpact(projectName, startSymbol) {
    const db = getDatabase();

    const start = resolveInitialSymbol(
        db,
        projectName,
        startSymbol
    );

    if (!start) {
        return {
            found: false,
            projectName,
            startSymbol,
            message: `Symbol not found: ${startSymbol}`
        };
    }

    const downstream = traverse(
        db,
        projectName,
        start,
        "downstream"
    );

    const upstream = traverse(
        db,
        projectName,
        start,
        "upstream"
    );

    const files = new Set([start.filePath]);

    for (const item of downstream.symbols) {
        files.add(item.filePath);
    }

    for (const item of upstream.symbols) {
        files.add(item.filePath);
    }

    const routes = findAffectedRoutes(
        db,
        projectName,
        start,
        upstream.symbols
    );

    for (const route of routes) {
        files.add(route.filePath);
    }

    return {
        found: true,

        projectName,

        start: {
            name: start.name,
            qualifiedName: start.qualifiedName,
            type: start.type,
            filePath: start.filePath,
            startLine: start.startLine,
            endLine: start.endLine
        },

        summary: {
            upstreamSymbols: upstream.symbols.length,
            downstreamSymbols: downstream.symbols.length,
            affectedFiles: files.size,
            affectedRoutes: routes.length
        },

        upstream: upstream.symbols,
        downstream: downstream.symbols,
        routes,
        files: [...files].sort()
    };
}

function traverse(db, projectName, start, direction) {
    const visited = new Set();
    const discovered = new Map();

    const stack = [start];

    while (stack.length > 0) {
        const current = stack.pop();

        const currentKey = symbolKey(current);

        if (visited.has(currentKey)) {
            continue;
        }

        visited.add(currentKey);

        const neighbours =
            direction === "downstream"
                ? getCallees(db, projectName, current)
                : getCallers(db, projectName, current);

        for (const neighbour of neighbours) {
            const key = symbolKey(neighbour);

            if (key === symbolKey(start)) {
                continue;
            }

            if (!discovered.has(key)) {
                discovered.set(key, neighbour);
            }

            if (!visited.has(key)) {
                stack.push(neighbour);
            }
        }
    }

    return {
        symbols: [...discovered.values()]
    };
}

function getCallees(db, projectName, symbol) {
    const calls = db.prepare(`
        SELECT
            c.callee,
            c.line,
            f.path AS callerFile
        FROM calls c
        JOIN files f
            ON c.file_id = f.id
        JOIN projects p
            ON f.project_id = p.id
        WHERE p.name = ?
          AND f.path = ?
          AND c.caller IN (?, ?)
    `).all(
        projectName,
        symbol.filePath,
        symbol.name,
        symbol.qualifiedName
    );

    const result = [];

    for (const call of calls) {
        const resolved = resolveCallee(
            db,
            projectName,
            symbol.filePath,
            call.callee
        );

        for (const target of resolved) {
            result.push({
                ...target,
                relation: "callee",
                calledFrom: symbol.qualifiedName,
                callLine: call.line
            });
        }
    }

    return deduplicateSymbols(result);
}

function getCallers(db, projectName, symbol) {
    const candidates = getPossibleReferenceNames(symbol);

    if (candidates.length === 0) {
        return [];
    }

    const placeholders =
        candidates.map(() => "?").join(", ");

    const calls = db.prepare(`
        SELECT
            c.caller,
            c.callee,
            c.line,
            f.path AS callerFile
        FROM calls c
        JOIN files f
            ON c.file_id = f.id
        JOIN projects p
            ON f.project_id = p.id
        WHERE p.name = ?
          AND c.callee IN (${placeholders})
    `).all(
        projectName,
        ...candidates
    );

    const result = [];

    for (const call of calls) {
        if (
            !callActuallyTargetsSymbol(
                db,
                projectName,
                call.callerFile,
                call.callee,
                symbol
            )
        ) {
            continue;
        }

        const callers = resolveSymbolInFile(
            db,
            projectName,
            call.callerFile,
            call.caller
        );

        for (const caller of callers) {
            result.push({
                ...caller,
                relation: "caller",
                calls: symbol.qualifiedName,
                callLine: call.line
            });
        }
    }

    return deduplicateSymbols(result);
}

function resolveCallee(
    db,
    projectName,
    callerFile,
    callee
) {
    const direct = resolveSymbolInFile(
        db,
        projectName,
        callerFile,
        callee
    );

    if (direct.length > 0) {
        return direct;
    }

    const parts = callee.split(".");

    const rootName = parts[0];

    const importInfo = db.prepare(`
        SELECT
            i.local_name AS localName,
            i.imported_name AS importedName,
            i.source
        FROM imports i
        JOIN files f
            ON i.file_id = f.id
        JOIN projects p
            ON f.project_id = p.id
        WHERE p.name = ?
          AND f.path = ?
          AND i.local_name = ?
    `).get(
        projectName,
        callerFile,
        rootName
    );

    if (!importInfo) {
        return [];
    }

    if (!isLocalImport(importInfo.source)) {
        return [];
    }

    const targetFiles = resolveImportFiles(
        db,
        projectName,
        callerFile,
        importInfo.source
    );

    if (targetFiles.length === 0) {
        return [];
    }

    let targetName;

    if (importInfo.importedName === "*") {
        targetName =
            parts.length > 1
                ? parts.slice(1).join(".")
                : rootName;
    } else if (importInfo.importedName === "default") {
        targetName =
            parts.length > 1
                ? parts.slice(1).join(".")
                : rootName;
    } else {
        targetName =
            parts.length > 1
                ? `${importInfo.importedName}.${parts.slice(1).join(".")}`
                : importInfo.importedName;
    }

    const result = [];

    for (const targetFile of targetFiles) {
        result.push(
            ...resolveSymbolInFile(
                db,
                projectName,
                targetFile,
                targetName
            )
        );
    }

    return deduplicateSymbols(result);
}

function resolveInitialSymbol(
    db,
    projectName,
    symbolName
) {
    const exact = db.prepare(`
        SELECT
            s.name,
            s.qualified_name AS qualifiedName,
            s.type,
            s.start_line AS startLine,
            s.end_line AS endLine,
            f.path AS filePath
        FROM symbols s
        JOIN files f
            ON s.file_id = f.id
        JOIN projects p
            ON f.project_id = p.id
        WHERE p.name = ?
          AND (
                s.qualified_name = ?
                OR s.name = ?
          )
        ORDER BY
            CASE
                WHEN s.qualified_name = ? THEN 0
                ELSE 1
            END
        LIMIT 1
    `).get(
        projectName,
        symbolName,
        symbolName,
        symbolName
    );

    return exact ?? null;
}

function resolveSymbolInFile(
    db,
    projectName,
    filePath,
    name
) {
    const shortName =
        name.includes(".")
            ? name.split(".").at(-1)
            : name;

    return db.prepare(`
        SELECT
            s.name,
            s.qualified_name AS qualifiedName,
            s.type,
            s.start_line AS startLine,
            s.end_line AS endLine,
            f.path AS filePath
        FROM symbols s
        JOIN files f
            ON s.file_id = f.id
        JOIN projects p
            ON f.project_id = p.id
        WHERE p.name = ?
          AND f.path = ?
          AND (
                s.qualified_name = ?
                OR s.name = ?
          )
    `).all(
        projectName,
        filePath,
        name,
        shortName
    );
}

function resolveImportFiles(
    db,
    projectName,
    callerFile,
    source
) {
    const callerDirectory =
        callerFile.includes("/")
            ? callerFile.slice(
                0,
                callerFile.lastIndexOf("/")
            )
            : "";

    const raw = normalizePath(
        `${callerDirectory}/${source}`
    );

    const candidates = new Set([
        raw,
        `${raw}.js`,
        `${raw}.mjs`,
        `${raw}.cjs`,
        `${raw}.jsx`,
        `${raw}/index.js`,
        `${raw}/index.mjs`,
        `${raw}/index.cjs`,
        `${raw}/index.jsx`
    ]);

    const files = db.prepare(`
        SELECT f.path
        FROM files f
        JOIN projects p
            ON f.project_id = p.id
        WHERE p.name = ?
    `).all(projectName);

    return files
        .map(row => row.path)
        .filter(file => candidates.has(file));
}

function callActuallyTargetsSymbol(
    db,
    projectName,
    callerFile,
    callee,
    target
) {
    const resolved = resolveCallee(
        db,
        projectName,
        callerFile,
        callee
    );

    return resolved.some(
        item =>
            item.filePath === target.filePath &&
            item.qualifiedName === target.qualifiedName
    );
}

function getPossibleReferenceNames(symbol) {
    const names = new Set();

    names.add(symbol.name);
    names.add(symbol.qualifiedName);

    if (symbol.qualifiedName?.includes(".")) {
        names.add(symbol.qualifiedName.split(".").at(-1));
    }

    return [...names].filter(Boolean);
}

function findAffectedRoutes(
    db,
    projectName,
    start,
    upstream
) {
    const handlers = new Set([
        start.name,
        start.qualifiedName
    ]);

    for (const symbol of upstream) {
        handlers.add(symbol.name);
        handlers.add(symbol.qualifiedName);
    }

    const routes = db.prepare(`
        SELECT
            r.method,
            r.path,
            r.handler,
            r.line,
            f.path AS filePath
        FROM routes r
        JOIN files f
            ON r.file_id = f.id
        JOIN projects p
            ON f.project_id = p.id
        WHERE p.name = ?
    `).all(projectName);

    return routes.filter(route => {
        if (!route.handler) {
            return false;
        }

        if (handlers.has(route.handler)) {
            return true;
        }

        const shortHandler =
            route.handler.split(".").at(-1);

        return [...handlers].some(
            handler =>
                handler &&
                handler.split(".").at(-1) === shortHandler
        );
    });
}

function isLocalImport(source) {
    return (
        source.startsWith("./") ||
        source.startsWith("../")
    );
}

function normalizePath(input) {
    const parts = input
        .replaceAll("\\", "/")
        .split("/");

    const stack = [];

    for (const part of parts) {
        if (!part || part === ".") {
            continue;
        }

        if (part === "..") {
            stack.pop();
            continue;
        }

        stack.push(part);
    }

    return stack.join("/");
}

function symbolKey(symbol) {
    return `${symbol.filePath}::${symbol.qualifiedName}`;
}

function deduplicateSymbols(symbols) {
    const result = new Map();

    for (const symbol of symbols) {
        result.set(
            symbolKey(symbol),
            symbol
        );
    }

    return [...result.values()];
}