<<<<<<< HEAD
# openproject-mcp
=======
# OpenProject MCP Server (`openproject-mcp`)

Local `stdio` MCP server for the OpenProject API v3. Works across Antigravity, Claude Code, Cursor, Gemini CLI, and VS Code with zero hosting cost.

## Credentials

By default, it reads `OPENPROJECT_URL` and `OPENPROJECT_API_KEY` from environment variables or from `~/.config/openproject/credentials.env`:

```bash
OPENPROJECT_URL="https://your-openproject-instance.com"
OPENPROJECT_API_KEY="your-api-token"
```

## Build & Test

```bash
npm install
npm run build
npm test
```

## Use in Any Agent

Add to your agent's `mcp_config.json` / `mcpServers` config:

```json
{
  "mcpServers": {
    "openproject": {
      "command": "node",
      "args": ["/path/to/openproject-mcp/dist/index.js"]
    }
  }
}
```
>>>>>>> 39849cd (feat: initial OpenProject MCP server and subtasks evidence plugin)
