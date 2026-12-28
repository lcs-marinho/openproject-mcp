import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { OpenProjectClient } from "../client.js";
import { summarizeWorkPackage, textResult } from "./common.js";

interface GridWidget {
  identifier?: string;
  options?: { queryId?: number | string };
}

interface GridRecord {
  id: number;
  name?: string;
  _links?: { scope?: { href?: string } };
  widgets?: GridWidget[];
}

function summarizeGrid(grid: GridRecord) {
  return {
    id: grid.id,
    name: grid.name ?? "",
    scope: grid._links?.scope?.href ?? "",
    columns: (grid.widgets ?? [])
      .filter((w) => w.options?.queryId !== undefined)
      .map((w) => ({ queryId: Number(w.options?.queryId) })),
  };
}

async function fetchQueryOrder(client: OpenProjectClient, queryId: number): Promise<number[]> {
  const query = await client.get<{
    _embedded?: { results?: { _embedded?: { elements?: Array<{ id: number }> } } };
  }>(`/api/v3/queries/${queryId}?pageSize=200`);
  const elements = query._embedded?.results?._embedded?.elements ?? [];
  return elements.map((el) => el.id);
}

/** Registers board listing and card movement tools on the MCP server. */
export function registerBoardTools(server: McpServer, client: OpenProjectClient): void {
  server.tool(
    "list_boards",
    "List OpenProject boards (grids) optionally filtered by project identifier.",
    { projectIdentifier: z.string().optional() },
    async ({ projectIdentifier }) => {
      const res = await client.get<{ _embedded?: { elements?: GridRecord[] } }>(
        "/api/v3/grids?pageSize=100"
      );
      const boards = (res._embedded?.elements ?? [])
        .filter((g) => (g._links?.scope?.href ?? "").endsWith("/boards"))
        .filter((g) => !projectIdentifier || (g._links?.scope?.href ?? "").includes(`/${projectIdentifier}/`))
        .map(summarizeGrid);
      return textResult(boards);
    }
  );

  server.tool(
    "list_board_cards",
    "List cards in a board column by its queryId.",
    { queryId: z.number().int().positive() },
    async ({ queryId }) => {
      const query = await client.get<{
        name?: string;
        _embedded?: { results?: { _embedded?: { elements?: Array<Record<string, unknown>> } } };
      }>(`/api/v3/queries/${queryId}?pageSize=100`);
      const cards = (query._embedded?.results?._embedded?.elements ?? []).map((wp) =>
        summarizeWorkPackage(wp)
      );
      return textResult({ queryId, columnName: query.name ?? "", cards });
    }
  );

  server.tool(
    "move_board_card",
    "Move a card from one manual board column (fromQueryId) to another (toQueryId).",
    {
      workPackageId: z.number().int().positive(),
      fromQueryId: z.number().int().positive(),
      toQueryId: z.number().int().positive(),
    },
    async ({ workPackageId, fromQueryId, toQueryId }) => {
      const fromIds = (await fetchQueryOrder(client, fromQueryId)).filter((id) => id !== workPackageId);
      const toIds = (await fetchQueryOrder(client, toQueryId)).filter((id) => id !== workPackageId);
      toIds.unshift(workPackageId);
      await client.patch(`/api/v3/queries/${fromQueryId}/order`, { delta: fromIds });
      await client.patch(`/api/v3/queries/${toQueryId}/order`, { delta: toIds });
      return textResult({ moved: workPackageId, fromQueryId, toQueryId });
    }
  );
}
