import assert from "node:assert/strict";
import test from "node:test";
import { loadOpenProjectConfig, parseEnvContent } from "../config.js";
import { buildWorkPackagePayload } from "../tools/common.js";

test("parseEnvContent parses quoted and unquoted entries", () => {
  const raw = '# comment\nOPENPROJECT_URL="https://op.example.com"\nOPENPROJECT_API_KEY=\'secret123\'\n';
  const parsed = parseEnvContent(raw);
  assert.equal(parsed.OPENPROJECT_URL, "https://op.example.com");
  assert.equal(parsed.OPENPROJECT_API_KEY, "secret123");
});

test("loadOpenProjectConfig throws when credentials are missing", () => {
  assert.throws(
    () => loadOpenProjectConfig({}, "/nonexistent/credentials.env"),
    /Missing OPENPROJECT_URL or OPENPROJECT_API_KEY/
  );
});

test("buildWorkPackagePayload maps fields and links correctly", () => {
  const payload = buildWorkPackagePayload({
    subject: "Sub-tarefa teste",
    description: "Evidência aplicada",
    typeId: 16,
    statusId: 12,
    parentId: 3640,
  });
  assert.equal(payload.subject, "Sub-tarefa teste");
  assert.deepEqual(payload.description, { format: "markdown", raw: "Evidência aplicada" });
  assert.deepEqual(payload._links, {
    type: { href: "/api/v3/types/16" },
    status: { href: "/api/v3/statuses/12" },
    parent: { href: "/api/v3/work_packages/3640" },
  });
});
