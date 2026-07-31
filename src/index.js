import { initDatabase } from "./database/database.js";
import { initParser } from "./parser/parser.js";

import { startIndexWorker } from "./workers/workerManager.js";

import { startMCPServer } from "./mcp/server.js";

import { shutdownWatchers } from "./watcher/watchManager.js";
import { stopIndexWorker } from "./workers/workerManager.js";

async function bootstrap() {
    console.error("Starting RepoLens...");

    console.error("1");
    initDatabase();

    console.error("2");
    await initParser();

    console.error("3");
    await startIndexWorker();

    console.error("4");
    await startMCPServer();

    console.error("5");
}


async function shutdown() {

    console.error(
        "Shutting down RepoLens..."
    );

    await shutdownWatchers();

    await stopIndexWorker();

    process.exit(0);

}

bootstrap().catch(error => {
    console.error(error);
    process.exit(1);
});