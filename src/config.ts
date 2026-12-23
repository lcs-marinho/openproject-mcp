import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface OpenProjectConfig {
  url: string;
  apiKey: string;
}

export const DEFAULT_CREDENTIALS_PATH = path.join(
  os.homedir(),
  ".config",
  "openproject",
  "credentials.env"
);

function stripQuotes(value: string): string {
  const trimmed = value.trim();
  const isDoubleQuoted = trimmed.startsWith('"') && trimmed.endsWith('"');
  const isSingleQuoted = trimmed.startsWith("'") && trimmed.endsWith("'");
  if (isDoubleQuoted || isSingleQuoted) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function parseEnvContent(content: string): Record<string, string> {
  const parsed: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const eqIndex = line.indexOf("=");
    parsed[line.slice(0, eqIndex).trim()] = stripQuotes(line.slice(eqIndex + 1));
  }
  return parsed;
}

function loadCredentialsFile(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) return {};
  return parseEnvContent(fs.readFileSync(filePath, "utf8"));
}

/** Loads and validates OpenProject URL and API key from env or credentials.env. */
export function loadOpenProjectConfig(
  env: NodeJS.ProcessEnv = process.env,
  filePath: string = DEFAULT_CREDENTIALS_PATH
): OpenProjectConfig {
  const fileValues = loadCredentialsFile(filePath);
  const url = (env.OPENPROJECT_URL || fileValues.OPENPROJECT_URL || "").replace(/\/+$/, "");
  const apiKey = env.OPENPROJECT_API_KEY || fileValues.OPENPROJECT_API_KEY || "";
  if (!url || !apiKey) {
    throw new Error(
      `Missing OPENPROJECT_URL or OPENPROJECT_API_KEY in environment or ${filePath}`
    );
  }
  return { url, apiKey };
}
