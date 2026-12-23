---
name: openproject-subtasks-evidence
description: >-
  Use when the user asks to create subtasks, progress reports, or attach
  screenshots and technical evidence to a specific OpenProject card (#ID).
---

# OpenProject Subtasks & Evidence

Create concise, well-evidenced subtasks on an existing OpenProject parent card
using the `openproject` MCP tools.

## Workflow

1. **Inspect parent card and project schema:**
   - Call `get_work_package` for the target parent `workPackageId`.
   - Call `get_project_schema` for its project to verify allowed `typeId` and
     `statusId` values (e.g. `Novo`, `Em andamento`, `Concluido`, `Rejeitado`).
   - Check if any active workspace rule defines contract-specific wording,
     prefixes, or required fields.

2. **Collect real technical context:**
   - Review what was actually done in the current task (`git diff`, modified
     files, test/build results).
   - Check if the user provided local screenshot paths (prints) to attach as
     evidence. If none were provided and visual evidence makes sense, ask if
     they want to provide local image paths before submitting.

3. **Draft concise subtasks:**
   Keep each subtask short, objective, and free of fluff:
   - **Título:** concise action summary (e.g. `Refatorado método para atender múltiplos usos`).
   - **Descrição:** 1–3 sentences explaining what changed and why, followed by a
     short **Evidências** section describing functional validation and affected
     scope — **do NOT include git commit hashes or technical CLI commands**
     (such as `npm run build`, `npx tsc`, `git ...`).
   - **Tipo (`typeId`):** default to `Tarefa Desenvolvimento` (unless the user
     requests another type).
   - **Status (`statusId`):** default to `Concluido` when completed, or as
     requested.

4. **Approval gate (MANDATORY):**
   - Present a clear summary of the parent card `#ID`, each planned subtask
     (**Título**, **Descrição**, **Status**, **Tipo**), and any local print
     paths to attach.
   - **Wait for explicit user approval** before calling any write tool
     (`create_work_package`, `create_subtasks_batch`, `update_work_package`, or
     `attach_evidence`).

5. **Execute & verify:**
   - After approval, call `create_subtasks_batch` (or `create_work_package`)
     with `parentId`.
   - For each approved local screenshot, call `attach_evidence` on the target
     subtask (or parent card) with `embedInDescription: true`.
   - Confirm the created card IDs and direct links (`<OPENPROJECT_URL>/work_packages/<id>`).
