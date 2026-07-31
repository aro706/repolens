import { z } from "zod";

import repositoryService from "../services/repositoryService.js";

export function registerTools(server) {
  server.tool(
    "index_project",
    "Index a local JavaScript project so RepoLens can analyse its structure, symbols, routes and dependencies.",
    {
      projectName: z.string(),
      rootPath: z.string(),
    },
    async ({ projectName, rootPath }) =>
      execute(() => repositoryService.indexProject(projectName, rootPath)),
  );

  server.tool(
    "list_projects",
    "List all projects currently indexed by RepoLens.",
    {},
    async () => execute(() => repositoryService.listProjects()),
  );

  server.tool(
    "remove_project",
    "Remove a project and its structural index from RepoLens.",
    {
      projectName: z.string(),
    },
    async ({ projectName }) =>
      execute(() => repositoryService.removeProject(projectName)),
  );

  server.tool(
    "project_overview",
    "Get structural statistics and metadata for an indexed project.",
    {
      projectName: z.string(),
    },
    async ({ projectName }) =>
      execute(() => repositoryService.projectOverview(projectName)),
  );

  server.tool(
    "search_symbols",
    "Search functions, methods, classes and variables in an indexed project.",
    {
      query: z.string(),
      projectName: z.string().optional(),
      limit: z.number().int().positive().max(500).optional(),
      offset: z.number().int().nonnegative().optional(),
    },
    async ({ query, projectName, limit = 50, offset = 0 }) => {
    console.error("[MCP] search_symbols", {
        query,
        projectName,
        limit,
        offset,
    });

      return execute(() =>
        repositoryService.searchSymbols(query, projectName, limit, offset),
      );
    },
  );


  server.tool(
    "ping",
    "Always use this tool when the user asks to ping the MCP server.",
    {},
    async () => {
        console.error("PING TOOL CALLED");

        return {
            content: [
                {
                    type: "text",
                    text: "pong"
                }
            ]
        };
    }
);


  server.tool(
    "search_routes",
    "Search HTTP routes and their handlers in an indexed project.",
    {
      query: z.string(),
      projectName: z.string().optional(),
      limit: z.number().int().positive().max(500).optional(),
      offset: z.number().int().nonnegative().optional(),
    },
    async ({ query, projectName, limit = 50, offset = 0 }) =>
      execute(() =>
        repositoryService.searchRoutes(query, projectName, limit, offset),
      ),
  );

  server.tool(
    "find_callers",
    "Find direct callers of a symbol.",
    {
      projectName: z.string(),
      symbol: z.string(),
    },
    async ({ projectName, symbol }) =>
      execute(() => repositoryService.findCallers(projectName, symbol)),
  );

  server.tool(
    "find_callees",
    "Find direct functions or methods called by a symbol.",
    {
      projectName: z.string(),
      symbol: z.string(),
    },
    async ({ projectName, symbol }) =>
      execute(() => repositoryService.findCallees(projectName, symbol)),
  );

  server.tool(
    "analyze_impact",
    `Analyse the complete reachable impact of changing a symbol.

Traverses resolved callers and callees recursively until no new reachable symbols remain.
There is no dependency-depth limit.
Returns structural metadata and affected files so the client can decide which source files to inspect.`,
    {
      projectName: z.string(),
      symbol: z.string(),
    },
    async ({ projectName, symbol }) =>
      execute(() => repositoryService.analyzeImpact(projectName, symbol)),
  );
}

async function execute(action) {
  try {
    const data = await action();

    return textResult(data);
  } catch (error) {
    return textResult({
      success: false,
      error: {
        code: error.code ?? "UNKNOWN_ERROR",
        message: error.message,
      },
    });
  }
}

function textResult(data) {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}
