import fs from "node:fs";
import path from "node:path";
import { OpenProjectConfig } from "./config.js";

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".txt": "text/plain",
  ".log": "text/plain",
  ".json": "application/json",
};

function detectMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_BY_EXT[ext] ?? "application/octet-stream";
}

function buildAuthHeader(apiKey: string): string {
  const encoded = Buffer.from(`apikey:${apiKey}`, "utf8").toString("base64");
  return `Basic ${encoded}`;
}

/** HTTP client for OpenProject API v3 with JSON and multipart attachment support. */
export class OpenProjectClient {
  private readonly baseUrl: string;
  private readonly authHeader: string;

  constructor(config: OpenProjectConfig) {
    this.baseUrl = config.url;
    this.authHeader = buildAuthHeader(config.apiKey);
  }

  private async handleResponse<T>(response: Response): Promise<T> {
    if (response.ok) {
      return (await response.json()) as T;
    }
    const detail = await response.text();
    throw new Error(`OpenProject API ${response.status} ${response.statusText}: ${detail}`);
  }

  private async requestJson<T>(method: string, endpoint: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = {
      Authorization: this.authHeader,
      Accept: "application/json",
    };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return this.handleResponse<T>(response);
  }

  get<T>(endpoint: string): Promise<T> {
    return this.requestJson<T>("GET", endpoint);
  }

  post<T>(endpoint: string, body: unknown): Promise<T> {
    return this.requestJson<T>("POST", endpoint, body);
  }

  patch<T>(endpoint: string, body: unknown): Promise<T> {
    return this.requestJson<T>("PATCH", endpoint, body);
  }

  async uploadAttachment<T>(
    workPackageId: number,
    filePath: string,
    description = ""
  ): Promise<T> {
    if (!fs.existsSync(filePath)) {
      throw new Error(`Attachment file not found: ${filePath}`);
    }
    const form = this.buildAttachmentForm(filePath, description);
    const response = await fetch(
      `${this.baseUrl}/api/v3/work_packages/${workPackageId}/attachments`,
      { method: "POST", headers: { Authorization: this.authHeader }, body: form }
    );
    return this.handleResponse<T>(response);
  }

  private buildAttachmentForm(filePath: string, description: string): FormData {
    const fileName = path.basename(filePath);
    const fileBytes = fs.readFileSync(filePath);
    const blob = new Blob([fileBytes], { type: detectMimeType(filePath) });
    const form = new FormData();
    form.append("metadata", JSON.stringify({ fileName, description }));
    form.append("file", blob, fileName);
    return form;
  }
}
