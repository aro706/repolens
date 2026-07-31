import chokidar from "chokidar";
import path from "node:path";

const watchers = new Map();

const SUPPORTED_EXTENSIONS = new Set([
    ".js",
    ".mjs",
    ".cjs",
    ".jsx"
]);

export function startWatcher(
    projectName,
    rootPath,
    onFileChange,
    onFileDelete
) {
    if (watchers.has(projectName)) {
        return;
    }

    const absoluteRoot = path.resolve(rootPath);

    const watcher = chokidar.watch(absoluteRoot, {
        ignored: [
            /(^|[\/\\])\../,
            /node_modules/,
            /dist/,
            /build/,
            /coverage/,
            /\.next/,
            /\.cache/
        ],

        ignoreInitial: true,
        persistent: true
    });

    watcher.on("add", filePath => {
        if (!isSupported(filePath)) {
            return;
        }

        onFileChange(
            projectName,
            absoluteRoot,
            filePath
        );
    });

    watcher.on("change", filePath => {
        if (!isSupported(filePath)) {
            return;
        }

        onFileChange(
            projectName,
            absoluteRoot,
            filePath
        );
    });

    watcher.on("unlink", filePath => {
        if (!isSupported(filePath)) {
            return;
        }

        onFileDelete(
            projectName,
            absoluteRoot,
            filePath
        );
    });

    watcher.on("error", error => {
        console.error(
            `[RepoLens] Watcher error (${projectName}):`,
            error
        );
    });

    watchers.set(projectName, watcher);
}

export async function stopWatcher(projectName) {
    const watcher = watchers.get(projectName);

    if (!watcher) {
        return;
    }

    await watcher.close();

    watchers.delete(projectName);
}

export async function stopAllWatchers() {
    const closing = [];

    for (const watcher of watchers.values()) {
        closing.push(watcher.close());
    }

    await Promise.all(closing);

    watchers.clear();
}

function isSupported(filePath) {
    return SUPPORTED_EXTENSIONS.has(
        path.extname(filePath).toLowerCase()
    );
}