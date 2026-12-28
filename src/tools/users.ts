import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { OpenProjectClient } from "../client.js";
import { textResult } from "./common.js";

interface EmbeddedList<T> {
  _embedded?: { elements?: T[] };
}

function summarizeUser(user: Record<string, unknown>) {
  return {
    id: user.id,
    name: user.name ?? null,
    login: user.login ?? null,
    email: user.email ?? null,
    status: user.status ?? null,
  };
}

/** Builds the query string for listing OpenProject users with an optional name filter. */
export function buildUsersQuery(search?: string, pageSize = 100): string {
  const filters: Array<Record<string, unknown>> = [];
  if (search && search.trim()) {
    filters.push({ name: { operator: "~", values: [search.trim()] } });
  }
  const filterParam =
    filters.length > 0 ? `&filters=${encodeURIComponent(JSON.stringify(filters))}` : "";
  return `?pageSize=${pageSize}${filterParam}`;
}

/** Fetches a map of statusId -> isClosed from OpenProject statuses. */
export async function fetchStatusClosedMap(client: OpenProjectClient): Promise<Map<number, boolean>> {
  const res = await client.get<EmbeddedList<{ id: number; isClosed?: boolean }>>("/api/v3/statuses");
  const map = new Map<number, boolean>();
  for (const status of res._embedded?.elements ?? []) {
    if (typeof status.id === "number") {
      map.set(status.id, Boolean(status.isClosed));
    }
  }
  return map;
}

/** Registers user and status discovery tools on the MCP server. */
export function registerUserTools(server: McpServer, client: OpenProjectClient): void {
  server.tool(
    "get_current_user",
    "Get the authenticated OpenProject user (useful to discover your own assigneeId).",
    {},
    async () => {
      const me = await client.get<Record<string, unknown>>("/api/v3/users/me");
      return textResult(summarizeUser(me));
    }
  );

  server.tool(
    "list_users",
    "List OpenProject users with optional name search (useful to discover assigneeId).",
    {
      search: z.string().optional(),
      pageSize: z.number().int().min(1).max(100).default(100),
    },
    async ({ search, pageSize }) => {
      const query = buildUsersQuery(search, pageSize);
      const data = await client.get<EmbeddedList<Record<string, unknown>>>(`/api/v3/users${query}`);
      return textResult((data._embedded?.elements ?? []).map(summarizeUser));
    }
  );

  server.tool(
    "list_statuses",
    "List OpenProject work package statuses including whether each status is closed/finalized.",
    {},
    async () => {
      const data = await client.get<EmbeddedList<Record<string, unknown>>>("/api/v3/statuses");
      const statuses = (data._embedded?.elements ?? []).map((s) => ({
        id: s.id,
        name: s.name ?? null,
        isClosed: Boolean(s.isClosed),
        isDefault: Boolean(s.isDefault),
        position: s.position ?? null,
      }));
      return textResult(statuses);
    }
  );
}
