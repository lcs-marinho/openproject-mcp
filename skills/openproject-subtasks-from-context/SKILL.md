---
name: openproject-subtasks-from-context
description: >-
  Use when the user provides rough context, notes, or bullet points in chat
  and asks to refine the text and create subtasks on an OpenProject card (#ID).
---

# OpenProject Subtasks from Context

Refine informal chat context provided by the user into clear, standardized
subtasks on an existing OpenProject parent card using the `openproject` MCP
tools.

## Workflow

1. **Inspect parent card and project schema:**
   - Call `get_work_package` for the target parent `workPackageId` (ask for the
     `#ID` if the user did not provide one).
   - Call `get_project_schema` for its project to verify allowed `typeId` and
     `statusId` values (e.g. `Novo`, `Em andamento`, `Concluido`, `Rejeitado`).
   - Check if any active workspace rule defines contract-specific wording,
     prefixes, or required fields.

2. **Collect and clarify chat context:**
   - Use the rough context, notes, or topics provided by the user in chat as the
     primary source (do not rely on `git diff` unless the user asks).
   - If the target `#ID`, intended status, or scope split is ambiguous, ask
     briefly before drafting.
   - Check if the user provided local screenshot paths (prints) to attach.

3. **Refine text & draft concise subtasks:**
   Rewrite the user's rough notes into clear, objective text without inventing
   technical details that were not provided:
   - **Título (`subject`):** concise action summary (e.g. `Refatorado método para atender múltiplos usos`).
   - **Descrição (`description` — subtasks only):** always format the subtask
     `description` in Markdown as a 2-column table containing **Título**,
     **Descrição** (1–2 concise sentences explaining what changed or needs to be
     done and why), and **Evidências** *(optional — include only when
     applicable, such as functional validation or screenshots; **do NOT include
     git commit hashes or technical CLI commands** such as `npm run build`,
     `npx tsc`, `git ...`)*:
     ```markdown
     | **Título** | <título da subtarefa> |
     | --- | --- |
     | **Descrição** | <o que foi/será feito e por quê> |
     | **Evidências** | <validação funcional e escopo afetado> |
     ```
   - **Tipo (`typeId`):** default to `Tarefa Desenvolvimento` (unless the user
     requests another type).
   - **Status (`statusId`):** match the context provided by the user (e.g.
     `Novo`, `Em andamento`, or `Concluido`; default to `Concluido` when the
     user describes completed work).

4. **Approval gate (MANDATORY):**
   - Present the parent card `#ID`, default **Tipo** / **Status**, any local
     print paths to attach, and **always** format the planned subtasks as a
     Markdown table with the columns `Título`, `Descrição`, and `Evidências`:
     ```markdown
     | Título | Descrição | Evidências |
     | --- | --- | --- |
     | ... | ... | ... |
     ```
   - **Wait for explicit user approval** before calling any write tool
     (`create_work_package`, `create_subtasks_batch`, `update_work_package`, or
     `attach_evidence`).

5. **Execute & verify:**
   - After approval, call `create_subtasks_batch` (or `create_work_package`)
     with `parentId`.
   - For each approved local screenshot, call `attach_evidence` on the target
     subtask (or parent card) with `embedInDescription: true`.
   - Confirm the created card IDs and direct links (`<OPENPROJECT_URL>/work_packages/<id>`).
