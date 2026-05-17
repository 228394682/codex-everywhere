# Codex Web Session

A small Node.js service for browser-accessible Codex sessions. Sessions are hosted inside `tmux`, so closing or refreshing the browser only detaches the web terminal; the underlying Codex process keeps running until you terminate the session.

## Requirements

- Node.js 20+
- `tmux` on `PATH`
- `codex` on `PATH`, or set `CODEX_WEB_CODEX_COMMAND`

## Setup

```sh
npm install
npm start
```

Open `http://127.0.0.1:3000`.

## Configuration

Environment variables:

- `HOST`: bind address, default `127.0.0.1`
- `PORT`: HTTP port, default `3000`
- `CODEX_WEB_WORKSPACE_ROOTS`: comma-separated allowlist of workspace roots. Defaults to this repo.
- `CODEX_WEB_CODEX_COMMAND`: command started in each new tmux session. Defaults to `codex`.
- `CODEX_WEB_SESSION_PREFIX`: tmux session prefix. Defaults to `codex-web-`.
- `CODEX_WEB_PASSWORD`: optional access password. When set, browsers must log in before accessing the app, API, or WebSocket attach endpoint.
- `CODEX_WEB_AUTH_DAYS`: number of days a successful browser login stays valid. Defaults to `30`.
- `TMUX_BIN`: tmux executable. Defaults to `tmux`.
- `CODEX_WEB_TMUX_SOCKET`: optional absolute tmux socket path passed as `tmux -S`.
- `CODEX_WEB_TMUX_SOCKET_NAME`: optional tmux socket name passed as `tmux -L`.

Example:

```sh
CODEX_WEB_WORKSPACE_ROOTS="$HOME/src,$HOME/work" PORT=3000 npm start
```

The server resolves real paths before creating sessions and rejects workspaces outside the configured allowlist.

In restricted environments where the default tmux socket directory is unavailable, set a socket inside a writable directory:

```sh
CODEX_WEB_TMUX_SOCKET="$PWD/.tmux/codex-web.sock" npm start
```

## API

- `GET /api/config`: show client configuration.
- `GET /api/sessions`: list managed tmux sessions.
- `POST /api/sessions` with JSON `{ "cwd": "/allowed/repo" }`: create a new Codex session.
- `DELETE /api/sessions/:id`: terminate a session.
- `WS /ws/attach?id=<session-id>&cols=120&rows=36`: attach a browser terminal to a managed tmux session.

Only tmux sessions whose names start with `CODEX_WEB_SESSION_PREFIX` are listed and attachable.

## Validation

Run syntax checks with:

```sh
npm run check
```

For a manual smoke test, start the server, create a session from an allowed workspace, refresh the browser, and reattach to the same session.
