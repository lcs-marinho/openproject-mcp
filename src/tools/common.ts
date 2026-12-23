export interface WorkPackageInput {
  subject?: string;
  description?: string;
  typeId?: number;
  statusId?: number;
  assigneeId?: number;
  versionId?: number;
  priorityId?: number;
  parentId?: number;
  customFields?: Record<string, unknown>;
}

/** Formats any JSON-serializable value into an MCP text tool response. */
export function textResult(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

function addLinkIfPresent(
  links: Record<string, { href: string }>,
  key: string,
  resource: string,
  id?: number
): void {
  if (id !== undefined) {
    links[key] = { href: `/api/v3/${resource}/${id}` };
  }
}

/** Builds an OpenProject API v3 work package payload from structured inputs. */
export function buildWorkPackagePayload(input: WorkPackageInput): Record<string, unknown> {
  const payload: Record<string, unknown> = { ...(input.customFields ?? {}) };
  if (input.subject !== undefined) payload.subject = input.subject;
  if (input.description !== undefined) {
    payload.description = { format: "markdown", raw: input.description };
  }
  const links: Record<string, { href: string }> = {};
  addLinkIfPresent(links, "type", "types", input.typeId);
  addLinkIfPresent(links, "status", "statuses", input.statusId);
  addLinkIfPresent(links, "assignee", "users", input.assigneeId);
  addLinkIfPresent(links, "version", "versions", input.versionId);
  addLinkIfPresent(links, "priority", "priorities", input.priorityId);
  addLinkIfPresent(links, "parent", "work_packages", input.parentId);
  if (Object.keys(links).length > 0) payload._links = links;
  return payload;
}

/** Extracts a concise summary object from a raw OpenProject work package. */
export function summarizeWorkPackage(wp: Record<string, unknown>) {
  const links = (wp._links ?? {}) as Record<string, { title?: string; href?: string }>;
  return {
    id: wp.id,
    subject: wp.subject,
    type: links.type?.title ?? null,
    status: links.status?.title ?? null,
    assignee: links.assignee?.title ?? null,
    version: links.version?.title ?? null,
    parent: links.parent?.title ?? null,
    lockVersion: wp.lockVersion,
    description: (wp.description as { raw?: string } | undefined)?.raw ?? "",
  };
}
