import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { OpenProjectClient } from "../client.js";
import { textResult } from "./common.js";

interface EmbeddedList<T> {
  _embedded?: { elements?: T[] };
}

function formatAllowedValues(fieldSchema: Record<string, unknown>) {
  const embedded = fieldSchema._embedded as { allowedValues?: Array<Record<string, unknown>> } | undefined;
  const values = embedded?.allowedValues ?? [];
  return values.map((item) => ({
    id: item.id ?? item.value ?? null,
    name: item.name ?? item.title ?? item.value ?? null,
  }));
}

function extractSchemaFields(schema: Record<string, Record<string, unknown>>) {
  const result: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(schema)) {
    const isRelevant = key.startsWith("customField") ||
      ["type", "status", "version", "priority", "assignee", "parent"].includes(key);
    if (!isRelevant) continue;
    result[key] = {
      name: field.name,
      type: field.type,
      required: field.required,
      writable: field.writable,
      allowedValues: formatAllowedValues(field),
    };
  }
  return result;
}

/** Registers project discovery and schema inspection tools on the MCP server. */
export function registerProjectTools(server: McpServer, client: OpenProjectClient): void {
  server.tool("list_projects", "List accessible OpenProject projects.", {}, async () => {
    const data = await client.get<EmbeddedList<Record<string, unknown>>>("/api/v3/projects?pageSize=100");
    const projects = (data._embedded?.elements ?? []).map((p) => ({
      id: p.id,
      identifier: p.identifier,
      name: p.name,
    }));
    return textResult(projects);
  });

  server.tool(
    "get_project_schema",
    "Inspect allowed types, statuses, versions, priorities, and custom fields for a project.",
    { projectId: z.number().int().positive(), typeId: z.number().int().positive().optional() },
    async ({ projectId, typeId }) => {
      const body = typeId ? { _links: { type: { href: `/api/v3/types/${typeId}` } } } : {};
      const form = await client.post<Record<string, unknown>>(
        `/api/v3/projects/${projectId}/work_packages/form`,
        body
      );
      const schema = (form._embedded as { schema?: Record<string, Record<string, unknown>> })?.schema ?? {};
      return textResult(extractSchemaFields(schema));
    }
  );
}
