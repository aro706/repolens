export function buildImpactSummary(impact) {
    if (!impact?.found) {
        return {
            found: false,
            message: impact?.message ?? "Impact analysis failed."
        };
    }

    return {
        project: impact.projectName,

        target: {
            symbol: impact.start.qualifiedName,
            type: impact.start.type,
            location: formatLocation(
                impact.start.filePath,
                impact.start.startLine,
                impact.start.endLine
            )
        },

        overview: {
            upstreamSymbols: impact.summary.upstreamSymbols,
            downstreamSymbols: impact.summary.downstreamSymbols,
            affectedFiles: impact.summary.affectedFiles,
            affectedRoutes: impact.summary.affectedRoutes
        },

        entryPoints: formatRoutes(impact.routes),

        upstream: groupSymbolsByFile(
            impact.upstream
        ),

        downstream: groupSymbolsByFile(
            impact.downstream
        ),

        affectedFiles: impact.files
    };
}

function groupSymbolsByFile(symbols) {
    const grouped = new Map();

    for (const symbol of symbols) {
        if (!grouped.has(symbol.filePath)) {
            grouped.set(symbol.filePath, []);
        }

        grouped.get(symbol.filePath).push({
            symbol: symbol.qualifiedName,
            type: symbol.type,
            location: formatLocation(
                symbol.filePath,
                symbol.startLine,
                symbol.endLine
            ),
            relation: symbol.relation,
            callLine: symbol.callLine
        });
    }

    return [...grouped.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([filePath, fileSymbols]) => ({
            filePath,

            symbols: fileSymbols.sort(
                (a, b) =>
                    (a.callLine ?? 0) -
                    (b.callLine ?? 0)
            )
        }));
}

function formatRoutes(routes) {
    return routes
        .map(route => ({
            route: `${route.method} ${route.path}`,
            handler: route.handler,
            location: `${route.filePath}:${route.line}`
        }))
        .sort(
            (a, b) =>
                a.route.localeCompare(b.route)
        );
}

function formatLocation(
    filePath,
    startLine,
    endLine
) {
    if (!startLine) {
        return filePath;
    }

    if (
        !endLine ||
        startLine === endLine
    ) {
        return `${filePath}:${startLine}`;
    }

    return `${filePath}:${startLine}-${endLine}`;
}