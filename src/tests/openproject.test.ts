import assert from "node:assert/strict";
import test from "node:test";
import { loadOpenProjectConfig, parseEnvContent } from "../config.js";
import { buildWorkPackagePayload, summarizeWorkPackage } from "../tools/common.js";
import { buildUsersQuery } from "../tools/users.js";
import { buildFiltersQuery, buildWorkPackagesEndpoint } from "../tools/workPackages.js";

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

test("buildFiltersQuery encodes status, assignee, and parent filters", () => {
  assert.equal(buildFiltersQuery({}), "");
  const query = buildFiltersQuery({ statusId: 12, parentId: 3640 });
  const decoded = JSON.parse(decodeURIComponent(query.replace("&filters=", "")));
  assert.deepEqual(decoded, [
    { status: { operator: "=", values: ["12"] } },
    { parent: { operator: "=", values: ["3640"] } },
  ]);
});

test("summarizeWorkPackage extracts children links, project, parentId, and isClosed", () => {
  const statusClosedMap = new Map<number, boolean>([[12, true]]);
  const summary = summarizeWorkPackage(
    {
      id: 3640,
      subject: "Card pai",
      lockVersion: 1,
      _links: {
        project: { href: "/api/v3/projects/7", title: "Portal" },
        status: { href: "/api/v3/statuses/12", title: "Concluído" },
        parent: { href: "/api/v3/work_packages/3000", title: "Épico" },
        children: [
          { href: "/api/v3/work_packages/3650", title: "Sub 1" },
          { href: "/api/v3/work_packages/3651", title: "Sub 2" },
        ],
      },
    },
    statusClosedMap
  );
  assert.equal(summary.projectId, 7);
  assert.equal(summary.project, "Portal");
  assert.equal(summary.statusId, 12);
  assert.equal(summary.isClosed, true);
  assert.equal(summary.parentId, 3000);
  assert.deepEqual(summary.children, [
    { id: 3650, title: "Sub 1" },
    { id: 3651, title: "Sub 2" },
  ]);
});

test("buildFiltersQuery encodes open and closed states and prioritizes statusId", () => {
  const openQuery = buildFiltersQuery({ state: "open", assigneeId: 42 });
  assert.deepEqual(JSON.parse(decodeURIComponent(openQuery.replace("&filters=", ""))), [
    { status: { operator: "o", values: [] } },
    { assignee: { operator: "=", values: ["42"] } },
  ]);

  const closedQuery = buildFiltersQuery({ state: "closed" });
  assert.deepEqual(JSON.parse(decodeURIComponent(closedQuery.replace("&filters=", ""))), [
    { status: { operator: "c", values: [] } },
  ]);

  const statusOverride = buildFiltersQuery({ statusId: 9, state: "open" });
  assert.deepEqual(JSON.parse(decodeURIComponent(statusOverride.replace("&filters=", ""))), [
    { status: { operator: "=", values: ["9"] } },
  ]);
});

test("buildWorkPackagesEndpoint supports global and project-scoped queries", () => {
  const globalUrl = buildWorkPackagesEndpoint({ assigneeId: 10, state: "open", pageSize: 25 });
  assert.ok(globalUrl.startsWith("/api/v3/work_packages?pageSize=25&filters="));

  const projectUrl = buildWorkPackagesEndpoint({ projectId: 5, pageSize: 50 });
  assert.equal(projectUrl, "/api/v3/projects/5/work_packages?pageSize=50");
});

test("buildUsersQuery encodes optional name search", () => {
  assert.equal(buildUsersQuery(undefined, 50), "?pageSize=50");
  const query = buildUsersQuery("Lucas", 20);
  assert.ok(query.startsWith("?pageSize=20&filters="));
  assert.deepEqual(JSON.parse(decodeURIComponent(query.split("&filters=")[1])), [
    { name: { operator: "~", values: ["Lucas"] } },
  ]);
});
