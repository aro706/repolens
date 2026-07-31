import { parentPort } from "node:worker_threads";

import { initDatabase } from "../database/database.js";
import { initParser } from "../parser/parser.js";

import {
    indexProject,
    reindexFile,
    removeIndexedFile
} from "../indexer/indexer.js";

async function initialize() {
    try {
        initDatabase();

        await initParser();

        parentPort.postMessage({
            type: "ready"
        });
    } catch (error) {
        parentPort.postMessage({
            type: "fatal",
            error: error.stack ?? error.message
        });
    }
}

parentPort.on("message", async message => {
    const { id, type, payload } = message;

    try {
        let result;

        switch (type) {

            case "index_project":
                result = await indexProject(
                    payload.projectName,
                    payload.rootPath
                );
                break;

            case "reindex_file":
                result = await reindexFile(
                    payload.projectName,
                    payload.rootPath,
                    payload.filePath
                );
                break;

            case "remove_file":
                result = await removeIndexedFile(
                    payload.projectName,
                    payload.filePath
                );
                break;

            default:
                throw new Error(
                    `Unknown task: ${type}`
                );
        }

        parentPort.postMessage({
            id,
            success: true,
            result
        });

    } catch (error) {

        parentPort.postMessage({
            id,
            success: false,
            error: error.stack ?? error.message
        });

    }
});

initialize();