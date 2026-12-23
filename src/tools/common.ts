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

interface LinkItem {
  title?: string;
  href?: string;
}

function summarizeChildren(children: unknown): Array<{ id: number; title: string | null }> {
  if (!Array.isArray(children)) return [];
  return children
    .map((item: LinkItem) => {
      const id = Number(item.href?.split("/").pop());
      return Number.isFinite(id) && id > 0 ? { id, title: item.title ?? null } : null;
    })
    .filter((item): item is { id: number; title: string | null } => item !== null);
}

/** Extracts a concise summary object from a raw OpenProject work package. */
export function summarizeWorkPackage(wp: Record<string, unknown>) {
  const links = (wp._links ?? {}) as Record<string, LinkItem | LinkItem[] | undefined>;
  const single = (key: string) => (Array.isArray(links[key]) ? undefined : (links[key] as LinkItem | undefined));
  return {
    id: wp.id,
    subject: wp.subject,
    type: single("type")?.title ?? null,
    status: single("status")?.title ?? null,
    assignee: single("assignee")?.title ?? null,
    version: single("version")?.title ?? null,
    parent: single("parent")?.title ?? null,
    children: summarizeChildren(links.children),
    lockVersion: wp.lockVersion,
    description: (wp.description as { raw?: string } | undefined)?.raw ?? "",
  };
}
