# Agents Desktop (Electron)

Electron app that manages multiple X accounts as separate sessions and inserts drafts into the composer.
Connects to a WebSocket server to receive "compose" tasks.

## Dev

```bash
pnpm i
pnpm dev
```

Environment (set by the dev script):
- `APP_URL` – your web dashboard (defaults to http://localhost:3000)
- `WS_URL` – websocket server (defaults to http://localhost:8787)
- `WS_TOKEN` – shared dev token
- `WORKSPACE_ID` – dev workspace id

## Test

- Click **Open Login** with alias `botA`, log in to X in that window.
- Type a draft and **Insert Draft**. You still click Post manually (ToS-safe).

## Build

```bash
pnpm build
pnpm dist   # packages app with electron-builder
```
