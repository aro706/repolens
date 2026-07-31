import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerTools } from "./tools.js";

export async function startMCPServer() {
    console.error("Creating MCP server...");

    const server = new McpServer({
        name: "repolens",
        version: "1.0.0"
    });

    console.error("Registering tools...");
    registerTools(server);

    console.error("Creating stdio transport...");
    const transport = new StdioServerTransport();

    console.error("Connecting...");
    await server.connect(transport);

    console.error("Connected.");
}