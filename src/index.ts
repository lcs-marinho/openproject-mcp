#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { OpenProjectClient } from "./client.js";
import { loadOpenProjectConfig } from "./config.js";
import { registerAttachmentTools } from "./tools/attachments.js";
import { registerBoardTools } from "./tools/boards.js";
import { registerProjectTools } from "./tools/projects.js";
import { registerUserTools } from "./tools/users.js";
import { registerWorkPackageTools } from "./tools/workPackages.js";

function createServer(): McpServer {
  const config = loadOpenProjectConfig();
  const client = new OpenProjectClient(config);
  const server = new McpServer({ name: "openproject-mcp", version: "1.0.0" });
  registerProjectTools(server, client);
  registerUserTools(server, client);
  registerWorkPackageTools(server, client);
  registerAttachmentTools(server, client);
  registerBoardTools(server, client);
  return server;
}

async function main(): Promise<void> {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error("Failed to start openproject-mcp:", error);
  process.exit(1);
});
