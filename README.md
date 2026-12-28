<p align="center">
  <img src="./logo.svg" alt="OpenProject" width="72" height="72" />
</p>

<h1 align="center">OpenProject MCP Server (<code>openproject-mcp</code>)</h1>

<p align="center">
  Servidor MCP local (<code>stdio</code>) para integração com a API v3 do OpenProject.<br />
  Compatível com <strong>Antigravity</strong>, <strong>Claude Code</strong>, <strong>Cursor</strong>, <strong>Gemini CLI</strong>, <strong>GitHub Copilot</strong> e <strong>outros</strong>, sem necessidade de hospedagem externa.
</p>

---

## Visão Geral

O `openproject-mcp` conecta agentes de IA diretamente à sua instância do OpenProject para consultar projetos, schemas, quadros e pacotes de trabalho, além de criar, atualizar e evidenciar subtarefas com segurança e padronização.

Atualmente, o plugin conta com **2 skills** prontas para uso, mas o projeto foi desenhado de forma **aberta e extensível**: novas *skills*, regras e ferramentas MCP podem ser adicionadas facilmente para automatizar outros fluxos da sua equipe (como triagem de bugs, relatórios de sprint, gestão de boards, entre outros).

---

## Skills Disponíveis

| Skill | Quando usar |
| --- | --- |
| `openproject-subtasks-evidence` | Cria subtarefas concisas e padronizadas em um card pai (`#ID`) a partir do contexto técnico real da tarefa (alterações, validações e prints locais anexados como evidência). |
| `openproject-subtasks-from-context` | Recebe anotações ou tópicos informais enviados no chat, melhora a redação e cria as subtarefas no card pai (`#ID`) seguindo o padrão em tabela do projeto. |

> Ambas as skills exigem **aprovação explícita** antes de executar qualquer operação de escrita no OpenProject.

---

## Ferramentas MCP Incluídas

- **Projetos e Schemas:** `list_projects`, `get_project_schema`
- **Usuários e Status:** `get_current_user`, `list_users` (com busca opcional por nome), `list_statuses` (com flag `isClosed`)
- **Pacotes de Trabalho e Subtarefas:** `list_work_packages` (global ou por `projectId`, com filtros opcionais por `statusId`, `state`: `all` | `open` | `closed`, `assigneeId` e `parentId`, retornando `isClosed` e `projectId`), `get_work_package` (com retorno de `children` e `isClosed`), `create_work_package`, `create_subtasks_batch`, `update_work_package`
- **Evidências e Anexos:** `attach_evidence` (anexa imagem local e opcionalmente incorpora na descrição)
- **Quadros (Boards):** `list_boards`, `list_board_cards`, `move_board_card`

---

## Credenciais e Segurança

Por segurança, suas credenciais **devem permanecer exclusivamente na sua máquina local**:

- Nunca versione tokens de API no repositório Git (`.gitignore` e arquivos externos de configuração existem para evitar exposição acidental).
- O token pessoal (`OPENPROJECT_API_KEY`) concede acesso direto à sua conta no OpenProject; mantê-lo fora do projeto impede vazamentos em commits, logs ou compartilhamentos.

### Onde salvar o arquivo de credenciais

Por padrão, o servidor lê as variáveis de ambiente do processo ou o arquivo:

```text
~/.config/openproject/credentials.env
```

Crie o arquivo nesse caminho com o seguinte conteúdo:

```bash
OPENPROJECT_URL="https://sua-instancia-openproject.com"
OPENPROJECT_API_KEY="seu-token-api-aqui"
```

> Caso `OPENPROJECT_URL` e `OPENPROJECT_API_KEY` também estejam definidas nas variáveis de ambiente do sistema ou do `mcp_config.json`, elas terão prioridade sobre o arquivo `credentials.env`.

---

## Build e Testes

Sempre que alterar o código-fonte em `src/`, compile e execute a suíte de testes unitários para validar tudo rapidamente:

```bash
npm install
npm run build
npm test
```

- `npm run build`: compila o TypeScript para `dist/` e aplica permissão de execução em `dist/index.js`.
- `npm test`: executa os testes unitários compilados com `node --test`.

> Após recompilar (`npm run build`), reinicie/recarregue o servidor MCP no seu agente para que ele passe a usar o novo `dist/index.js`.

---

## Como Usar no Seu Agente via MCP

Adicione a configuração abaixo no `mcp_config.json` (ou bloco `mcpServers`) do seu agente, apontando para o caminho absoluto de `dist/index.js` na sua máquina:

```json
{
  "mcpServers": {
    "openproject": {
      "command": "node",
      "args": [
        "/caminho/absoluto/para/openproject-mcp/dist/index.js"
      ]
    }
  }
}
```

### No Antigravity

Este repositório já inclui `plugin.json`, `mcp_config.json` e a pasta `skills/`. Ao instalá-lo ou vinculá-lo como plugin local, o servidor MCP e as skills são carregados automaticamente.
