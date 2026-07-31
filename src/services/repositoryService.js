import { runIndexTask } from "../workers/workerManager.js";

import {
    watchProject,
    unwatchProject
} from "../watcher/watchManager.js";

import {
    listProjects,
    removeProject
} from "../indexer/projectManager.js";

import {
    searchSymbols,
    searchRoutes,
    findCallers,
    findCallees,
    getProjectOverview
} from "../search/search.js";

import { analyzeImpact } from "../search/impact.js";
import { buildImpactSummary } from "../search/summary.js";

class RepositoryService {

    async indexProject(
    projectName,
    rootPath
) {

    const result =
        await runIndexTask(
            "index_project",
            {
                projectName,
                rootPath
            }
        );

    watchProject(
        projectName,
        rootPath
    );

    return result;

}

    listProjects() {
        return listProjects();
    }

    async removeProject(
    projectName
) {

    await unwatchProject(
        projectName
    );

    return removeProject(
        projectName
    );

}
    projectOverview(projectName) {
        return getProjectOverview(projectName);
    }

    searchSymbols(
        query,
        projectName,
        limit = 50,
        offset = 0
    ) {
        return searchSymbols(
            query,
            projectName,
            limit,
            offset
        );
    }

    searchRoutes(
        query,
        projectName,
        limit = 50,
        offset = 0
    ) {
        return searchRoutes(
            query,
            projectName,
            limit,
            offset
        );
    }

    findCallers(
        projectName,
        symbol
    ) {
        return findCallers(
            symbol,
            projectName
        );
    }

    findCallees(
        projectName,
        symbol
    ) {
        return findCallees(
            symbol,
            projectName
        );
    }

    analyzeImpact(
        projectName,
        symbol
    ) {
        const impact = analyzeImpact(
            projectName,
            symbol
        );

        return buildImpactSummary(
            impact
        );
    }

}

export default new RepositoryService();