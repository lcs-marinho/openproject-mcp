import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { OpenProjectClient } from "../client.js";
import { buildWorkPackagePayload, summarizeWorkPackage, textResult } from "./common.js";

const workPackageFieldsSchema = {
  subject: z.string().min(1),
  description: z.string().optional(),
  typeId: z.number().int().positive().optional(),
  statusId: z.number().int().positive().optional(),
  assigneeId: z.number().int().positive().optional(),
  versionId: z.number().int().positive().optional(),
  priorityId: z.number().int().positive().optional(),
  parentId: z.number().int().positive().optional(),
  customFields: z.record(z.unknown()).optional(),
};

export interface WorkPackageFilters {
  statusId?: number;
  assigneeId?: number;
  parentId?: number;
}

/** Serializes optional OpenProject work package filters into a query string. */
export function buildFiltersQuery({ statusId, assigneeId, parentId }: WorkPackageFilters): string {
  const filters: Array<Record<string, unknown>> = [];
  if (statusId !== undefined) filters.push({ status: { operator: "=", values: [String(statusId)] } });
  if (assigneeId !== undefined) filters.push({ assignee: { operator: "=", values: [String(assigneeId)] } });
  if (parentId !== undefined) filters.push({ parent: { operator: "=", values: [String(parentId)] } });
  return filters.length > 0 ? `&filters=${encodeURIComponent(JSON.stringify(filters))}` : "";
}

async function fetchLockVersion(client: OpenProjectClient, workPackageId: number): Promise<number> {
  const wp = await client.get<Record<string, unknown>>(`/api/v3/work_packages/${workPackageId}`);
  return Number(wp.lockVersion ?? 0);
}

/** Registers work package CRUD and batch subtask tools on the MCP server. */
export function registerWorkPackageTools(server: McpServer, client: OpenProjectClient): void {
  server.tool(
    "list_work_packages",
    "List work packages in a project with optional status, assignee, or parent filters.",
    {
      projectId: z.number().int().positive(),
      statusId: z.number().int().positive().optional(),
      assigneeId: z.number().int().positive().optional(),
      parentId: z.number().int().positive().optional(),
      pageSize: z.number().int().min(1).max(100).default(50),
    },
    async ({ projectId, statusId, assigneeId, parentId, pageSize }) => {
      const query = buildFiltersQuery({ statusId, assigneeId, parentId });
      const res = await client.get<{ _embedded?: { elements?: Array<Record<string, unknown>> } }>(
        `/api/v3/projects/${projectId}/work_packages?pageSize=${pageSize}${query}`
      );
      return textResult((res._embedded?.elements ?? []).map(summarizeWorkPackage));
    }
  );

  server.tool(
    "get_work_package",
    "Get full details of a single work package by ID.",
    { workPackageId: z.number().int().positive() },
    async ({ workPackageId }) => {
      const wp = await client.get<Record<string, unknown>>(`/api/v3/work_packages/${workPackageId}`);
      return textResult(summarizeWorkPackage(wp));
    }
  );

  server.tool(
    "create_work_package",
    "Create a new work package (or subtask when parentId is provided) in a project.",
    { projectId: z.number().int().positive(), ...workPackageFieldsSchema },
    async ({ projectId, ...fields }) => {
      const payload = buildWorkPackagePayload(fields);
      const created = await client.post<Record<string, unknown>>(
        `/api/v3/projects/${projectId}/work_packages`,
        payload
      );
      return textResult(summarizeWorkPackage(created));
    }
  );

  server.tool(
    "create_subtasks_batch",
    "Create multiple subtasks linked to a parent work package in one call.",
    {
      projectId: z.number().int().positive(),
      parentId: z.number().int().positive(),
      subtasks: z.array(z.object(workPackageFieldsSchema)).min(1),
    },
    async ({ projectId, parentId, subtasks }) => {
      const results = [];
      for (const item of subtasks) {
        const payload = buildWorkPackagePayload({ ...item, parentId });
        const created = await client.post<Record<string, unknown>>(
          `/api/v3/projects/${projectId}/work_packages`,
          payload
        );
        results.push(summarizeWorkPackage(created));
      }
      return textResult(results);
    }
  );

  server.tool(
    "update_work_package",
    "Update an existing work package (subject, description, status, selects, assignee).",
    {
      workPackageId: z.number().int().positive(),
      subject: z.string().min(1).optional(),
      description: z.string().optional(),
      typeId: z.number().int().positive().optional(),
      statusId: z.number().int().positive().optional(),
      assigneeId: z.number().int().positive().optional(),
      versionId: z.number().int().positive().optional(),
      priorityId: z.number().int().positive().optional(),
      parentId: z.number().int().positive().optional(),
      customFields: z.record(z.unknown()).optional(),
    },
    async ({ workPackageId, ...fields }) => {
      const lockVersion = await fetchLockVersion(client, workPackageId);
      const payload = { lockVersion, ...buildWorkPackagePayload(fields) };
      const updated = await client.patch<Record<string, unknown>>(
        `/api/v3/work_packages/${workPackageId}`,
        payload
      );
      return textResult(summarizeWorkPackage(updated));
    }
  );
}
