# A2UI vs. MCP Apps

One meeting-room booking flow, built four ways:

| | Setup | Browser code | Server code |
|---|---|---|---|
| 1 | A2UI in our own page | `setups/1-a2ui` | `server/a2ui.ts`, `server/agent.ts`, `server/functions.ts` |
| 2 | MCP App with a drag grid | `setups/2-mcp-app` | `server/mcp-grid.ts` |
| 3 | A2UI inside an MCP App | `setups/3-a2ui-in-mcp-app` | `server/a2ui.ts`, `server/functions.ts`, `server/mcp-screen.ts` |
| 4 | MCP App inside A2UI | `setups/4-mcp-app-in-a2ui` | `server/a2ui.ts`, `server/agent.ts`, `server/mcp-grid.ts` |

`shared/catalog.ts` holds the components the agent may use. Rooms and bookings live in memory in `server/rooms.ts`.

## Run it

You need Node.js 22.18 or later and pnpm.

```sh
pnpm install
pnpm build
pnpm start
```

Open http://localhost:3001 and pick a setup. Setups 2 and 3 run in `host/`, a small MCP Apps host that stands in for Claude or VS Code.

The model's answers are scripted by default, so nothing needs an API key. To use Claude Haiku 5.5, set `ANTHROPIC_API_KEY` and start the server with `MODEL=haiku pnpm start`.

## Use it from an assistant

The MCP server is at http://localhost:3001/mcp.

- **VS Code** with GitHub Copilot reads it from `.mcp.json` when you open this folder.
- **Claude** needs a public URL. Run `cloudflared tunnel --url http://localhost:3001` and add the printed URL, followed by `/mcp`, as a custom connector.

Ask for `open_booking_grid` (setup 2), `show_booking_screen` (setup 3), or `check_sandbox`, which shows what the assistant's iframe allows.

## Measure it

```sh
pnpm lab size       # browser code and lines of code per setup
pnpm lab mistakes   # which of the model's mistakes the A2UI compiler catches
pnpm lab stale      # what a live check on the screen can miss
pnpm lab sandbox    # storage and network access in each iframe
pnpm lab measure    # tokens, render times and whether each screen works, with Claude Haiku 5.5
```

`stale`, `sandbox` and `measure` use your installed Chrome. `pnpm lab measure --scripted` runs without an API key.
