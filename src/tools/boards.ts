import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { OpenProjectClient } from "../client.js";
import { summarizeWorkPackage, textResult } from "./common.js";
import { fetchStatusClosedMap } from "./users.js";

const DEFAULT_BOARD_PAGE_SIZE = 100;
const DEFAULT_QUERY_PAGE_SIZE = 200;
const DEFAULT_SEARCH_LIMIT = 20;
const MIN_TOKEN_LENGTH = 2;
const MAX_SUMMARY_LENGTH = 240;

interface GridWidget {
  identifier?: string;
  options?: { queryId?: number | string };
}

export interface GridRecord {
  id: number;
  name?: string;
  _links?: { scope?: { href?: string } };
  widgets?: GridWidget[];
}

interface BoardQueryResponse {
  name?: string;
  _embedded?: { results?: { _embedded?: { elements?: Array<Record<string, unknown>> } } };
}

export interface BoardCardMatch {
  id: unknown;
  subject: unknown;
  summary: string;
  createdAt: string | null;
  updatedAt: string | null;
  assignee: string | null;
  status: string | null;
  isClosed: boolean | null;
  type: string | null;
  project: string | null;
  version: string | null;
  parentId: number | null;
  children: Array<{ id: number; title: string | null }>;
  boardId: number;
  boardName: string;
  queryId: number;
  columnName: string;
  score: number;
}

function summarizeGrid(grid: GridRecord) {
  return {
    id: grid.id,
    name: grid.name ?? "",
    scope: grid._links?.scope?.href ?? "",
    columns: extractBoardQueryIds(grid).map((queryId) => ({ queryId })),
  };
}

function extractBoardQueryIds(grid: GridRecord): number[] {
  return (grid.widgets ?? [])
    .filter((widget) => widget.options?.queryId !== undefined)
    .map((widget) => Number(widget.options?.queryId));
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Splits a context query into unique normalized search tokens. */
export function extractContextTokens(context: string): string[] {
  const tokens = normalizeText(context)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= MIN_TOKEN_LENGTH);
  return [...new Set(tokens)];
}

/** Filters board grids by optional project identifier and explicit board IDs. */
export function filterBoardsByTarget(
  grids: GridRecord[],
  boardIds?: number[],
  projectIdentifier?: string
): GridRecord[] {
  const allowedIds = boardIds && boardIds.length > 0 ? new Set(boardIds) : null;
  return grids
    .filter((grid) => (grid._links?.scope?.href ?? "").endsWith("/boards"))
    .filter((grid) => !allowedIds || allowedIds.has(grid.id))
    .filter(
      (grid) =>
        !projectIdentifier ||
        (grid._links?.scope?.href ?? "").includes(`/${projectIdentifier}/`)
    );
}

function buildSearchableText(
  card: ReturnType<typeof summarizeWorkPackage>,
  boardName: string,
  columnName: string
): string {
  return normalizeText(
    [
      card.subject,
      card.description,
      card.assignee,
      card.status,
      card.project,
      card.type,
      boardName,
      columnName,
    ]
      .filter(Boolean)
      .join(" ")
  );
}

/** Scores how many context tokens appear in a card and its board location. */
export function scoreCardContext(
  card: ReturnType<typeof summarizeWorkPackage>,
  tokens: string[],
  boardName = "",
  columnName = ""
): number {
  if (tokens.length === 0) return 0;
  const searchable = buildSearchableText(card, boardName, columnName);
  return tokens.reduce((total, token) => total + (searchable.includes(token) ? 1 : 0), 0);
}

function truncateSummary(description: string): string {
  const compact = description.replace(/\s+/g, " ").trim();
  if (compact.length <= MAX_SUMMARY_LENGTH) return compact;
  return `${compact.slice(0, MAX_SUMMARY_LENGTH - 3)}...`;
}

function toBoardCardMatch(
  card: ReturnType<typeof summarizeWorkPackage>,
  board: GridRecord,
  queryId: number,
  columnName: string,
  score: number
): BoardCardMatch {
  return {
    id: card.id,
    subject: card.subject,
    summary: truncateSummary(card.description),
    createdAt: card.createdAt,
    updatedAt: card.updatedAt,
    assignee: card.assignee,
    status: card.status,
    isClosed: card.isClosed,
    type: card.type,
    project: card.project,
    version: card.version,
    parentId: card.parentId,
    children: card.children,
    boardId: board.id,
    boardName: board.name ?? "",
    queryId,
    columnName,
    score,
  };
}

async function fetchQueryOrder(client: OpenProjectClient, queryId: number): Promise<number[]> {
  const query = await client.get<BoardQueryResponse>(
    `/api/v3/queries/${queryId}?pageSize=${DEFAULT_QUERY_PAGE_SIZE}`
  );
  const elements = query._embedded?.results?._embedded?.elements ?? [];
  return elements.map((element) => Number(element.id));
}

async function searchColumnCards(
  client: OpenProjectClient,
  board: GridRecord,
  queryId: number,
  tokens: string[],
  statusClosedMap: Map<number, boolean>
): Promise<BoardCardMatch[]> {
  const query = await client.get<BoardQueryResponse>(
    `/api/v3/queries/${queryId}?pageSize=${DEFAULT_QUERY_PAGE_SIZE}`
  );
  const columnName = query.name ?? "";
  const elements = query._embedded?.results?._embedded?.elements ?? [];
  return elements
    .map((wp) => summarizeWorkPackage(wp, statusClosedMap))
    .map((card) => ({ card, score: scoreCardContext(card, tokens, board.name ?? "", columnName) }))
    .filter(({ score }) => score > 0)
    .map(({ card, score }) => toBoardCardMatch(card, board, queryId, columnName, score));
}

async function searchBoardCards(
  client: OpenProjectClient,
  board: GridRecord,
  tokens: string[],
  statusClosedMap: Map<number, boolean>
): Promise<BoardCardMatch[]> {
  const queryIds = extractBoardQueryIds(board);
  const columnMatches = await Promise.all(
    queryIds.map((queryId) => searchColumnCards(client, board, queryId, tokens, statusClosedMap))
  );
  return columnMatches.flat();
}

function deduplicateMatches(matches: BoardCardMatch[]): BoardCardMatch[] {
  const bestById = new Map<string, BoardCardMatch>();
  for (const match of matches) {
    const key = String(match.id);
    const existing = bestById.get(key);
    if (!existing || match.score > existing.score) {
      bestById.set(key, match);
    }
  }
  return [...bestById.values()].sort((first, second) => second.score - first.score);
}

/** Registers board listing, context search, and card movement tools on the MCP server. */
export function registerBoardTools(server: McpServer, client: OpenProjectClient): void {
  server.tool(
    "list_boards",
    "List OpenProject boards (grids) optionally filtered by project identifier.",
    { projectIdentifier: z.string().optional() },
    async ({ projectIdentifier }) => {
      const res = await client.get<{ _embedded?: { elements?: GridRecord[] } }>(
        `/api/v3/grids?pageSize=${DEFAULT_BOARD_PAGE_SIZE}`
      );
      const boards = filterBoardsByTarget(res._embedded?.elements ?? [], undefined, projectIdentifier).map(
        summarizeGrid
      );
      return textResult(boards);
    }
  );

  server.tool(
    "list_board_cards",
    "List cards in a board column by its queryId.",
    { queryId: z.number().int().positive() },
    async ({ queryId }) => {
      const query = await client.get<BoardQueryResponse>(
        `/api/v3/queries/${queryId}?pageSize=${DEFAULT_BOARD_PAGE_SIZE}`
      );
      const cards = (query._embedded?.results?._embedded?.elements ?? []).map((wp) =>
        summarizeWorkPackage(wp)
      );
      return textResult({ queryId, columnName: query.name ?? "", cards });
    }
  );

  server.tool(
    "search_board_cards",
    "Search cards across specified boards (or all boards) by context text and return summaries with createdAt, assignee, status, and board location.",
    {
      context: z.string().min(1),
      boardIds: z.array(z.number().int().positive()).optional(),
      projectIdentifier: z.string().optional(),
      limit: z.number().int().min(1).max(100).default(DEFAULT_SEARCH_LIMIT),
    },
    async ({ context, boardIds, projectIdentifier, limit }) => {
      const tokens = extractContextTokens(context);
      const [gridRes, statusClosedMap] = await Promise.all([
        client.get<{ _embedded?: { elements?: GridRecord[] } }>(
          `/api/v3/grids?pageSize=${DEFAULT_BOARD_PAGE_SIZE}`
        ),
        fetchStatusClosedMap(client),
      ]);
      const targetBoards = filterBoardsByTarget(gridRes._embedded?.elements ?? [], boardIds, projectIdentifier);
      const allMatches = (
        await Promise.all(targetBoards.map((board) => searchBoardCards(client, board, tokens, statusClosedMap)))
      ).flat();
      const cards = deduplicateMatches(allMatches);
      return textResult({
        context,
        searchedBoards: targetBoards.map((board) => ({ id: board.id, name: board.name ?? "" })),
        totalMatches: cards.length,
        cards: cards.slice(0, limit),
      });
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
