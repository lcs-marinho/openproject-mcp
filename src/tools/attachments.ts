import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { OpenProjectClient } from "../client.js";
import { textResult } from "./common.js";

const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);

function formatAttachmentMarkdown(attachmentId: number, filePath: string): string {
  const fileName = path.basename(filePath);
  const contentUrl = `/api/v3/attachments/${attachmentId}/content`;
  const isImage = IMAGE_EXTENSIONS.has(path.extname(filePath).toLowerCase());
  return isImage ? `![${fileName}](${contentUrl})` : `[${fileName}](${contentUrl})`;
}

async function appendToDescription(
  client: OpenProjectClient,
  workPackageId: number,
  markdownLine: string
): Promise<void> {
  const wp = await client.get<Record<string, unknown>>(`/api/v3/work_packages/${workPackageId}`);
  const current = (wp.description as { raw?: string } | undefined)?.raw ?? "";
  const nextRaw = current ? `${current}\n\n${markdownLine}` : markdownLine;
  await client.patch(`/api/v3/work_packages/${workPackageId}`, {
    lockVersion: wp.lockVersion,
    description: { format: "markdown", raw: nextRaw },
  });
}

/** Registers attachment/screenshot evidence tools on the MCP server. */
export function registerAttachmentTools(server: McpServer, client: OpenProjectClient): void {
  server.tool(
    "attach_evidence",
    "Upload a local screenshot/file to a work package and optionally embed it in its description.",
    {
      workPackageId: z.number().int().positive(),
      filePath: z.string().min(1),
      description: z.string().default(""),
      embedInDescription: z.boolean().default(true),
    },
    async ({ workPackageId, filePath, description, embedInDescription }) => {
      const uploaded = await client.uploadAttachment<{ id: number; fileName: string }>(
        workPackageId,
        filePath,
        description
      );
      const markdown = formatAttachmentMarkdown(uploaded.id, filePath);
      if (embedInDescription) {
        await appendToDescription(client, workPackageId, markdown);
      }
      return textResult({ attachmentId: uploaded.id, fileName: uploaded.fileName, markdown });
    }
  );
}
