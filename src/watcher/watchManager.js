import path from "node:path";

import {
    startWatcher,
    stopWatcher,
    stopAllWatchers
} from "./watcher.js";

import {
    runIndexTask
} from "../workers/workerManager.js";

const activeProjects = new Map();

const pendingTimers = new Map();

const DEBOUNCE_DELAY = 500;

export function watchProject(
    projectName,
    rootPath
) {
    if (activeProjects.has(projectName)) {
        return;
    }

    const absoluteRoot = path.resolve(rootPath);

    activeProjects.set(
        projectName,
        absoluteRoot
    );

    startWatcher(
        projectName,
        absoluteRoot,
        onFileChange,
        onFileDelete
    );
}

export async function unwatchProject(
    projectName
) {
    activeProjects.delete(projectName);

    const timer = pendingTimers.get(projectName);

    if (timer) {
        clearTimeout(timer);
        pendingTimers.delete(projectName);
    }

    await stopWatcher(projectName);
}

export async function shutdownWatchers() {

    pendingTimers.forEach(clearTimeout);

    pendingTimers.clear();

    activeProjects.clear();

    await stopAllWatchers();
}

function onFileChange(
    projectName,
    rootPath,
    filePath
) {

    const old = pendingTimers.get(filePath);

    if (old) {
        clearTimeout(old);
    }

    const timer = setTimeout(async () => {

        pendingTimers.delete(filePath);

        await runIndexTask(
            "reindex_file",
            {
                projectName,
                rootPath,
                filePath
            }
        );

    }, DEBOUNCE_DELAY);

    pendingTimers.set(
        filePath,
        timer
    );
}

async function onFileDelete(
    projectName,
    rootPath,
    filePath
) {

    const old = pendingTimers.get(filePath);

    if (old) {
        clearTimeout(old);
        pendingTimers.delete(filePath);
    }

    await runIndexTask(
        "remove_file",
        {
            projectName,
            rootPath,
            filePath
        }
    );
}