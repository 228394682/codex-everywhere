import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import express from 'express';
import pty from 'node-pty';
import { WebSocket, WebSocketServer } from 'ws';

import {
  getAuthCookieHeader,
  isAuthorizedRequest,
  verifyPassword
} from './auth.js';
import { assertWorkspaceAllowed, loadConfig } from './config.js';
import {
  captureSessionHistory,
  createSession,
  hasSession,
  isValidSessionId,
  listSessions,
  renameSession,
  stabilizeSessionWindowSize,
  terminateSession
} from './tmux.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const config = loadConfig();
const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));
app.use('/vendor/xterm', express.static(path.join(rootDir, 'node_modules/@xterm/xterm/css')));
app.use('/vendor/xterm', express.static(path.join(rootDir, 'node_modules/@xterm/xterm/lib')));
app.use('/vendor/xterm-fit', express.static(path.join(rootDir, 'node_modules/@xterm/addon-fit/lib')));

app.post('/api/auth/login', (req, res) => {
  if (!config.authPassword) {
    res.status(204).end();
    return;
  }
  if (!verifyPassword(config, req.body?.password)) {
    res.status(401).json({ error: 'invalid password' });
    return;
  }
  res.setHeader('set-cookie', getAuthCookieHeader(config, { secure: req.secure }));
  res.status(204).end();
});

app.use((req, res, next) => {
  if (isAuthorizedRequest(config, req)) {
    next();
    return;
  }

  if (req.path.startsWith('/api/')) {
    res.status(401).json({ error: 'authentication required' });
    return;
  }

  res.status(200).sendFile(path.join(rootDir, 'public/login.html'));
});

app.use(express.static(path.join(rootDir, 'public')));

const asyncRoute = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

app.get('/api/config', (_req, res) => {
  res.json({
    workspaceRoots: config.workspaceRoots,
    sessionPrefix: config.sessionPrefix,
    defaultCols: config.defaultCols,
    defaultRows: config.defaultRows
  });
});

app.get(
  '/api/sessions',
  asyncRoute(async (_req, res) => {
    res.json({ sessions: await listSessions(config) });
  })
);

app.post(
  '/api/sessions',
  asyncRoute(async (req, res) => {
    const cwd = assertWorkspaceAllowed(req.body?.cwd, config.workspaceRoots);
    const cols = Number.parseInt(req.body?.cols, 10) || config.defaultCols;
    const rows = Number.parseInt(req.body?.rows, 10) || config.defaultRows;
    const id = await createSession(config, cwd, cols, rows, {
      name: req.body?.name,
      yolo: req.body?.yolo !== false
    });
    res.status(201).json({ id, cwd });
  })
);

app.get(
  '/api/sessions/:id/history',
  asyncRoute(async (req, res) => {
    const lines = Number.parseInt(req.query.lines || '10000', 10);
    const history = await captureSessionHistory(config, req.params.id, lines);
    res.json({ id: req.params.id, history });
  })
);

app.patch(
  '/api/sessions/:id',
  asyncRoute(async (req, res) => {
    const id = req.params.id;
    if (!(await hasSession(config, id))) {
      throw Object.assign(new Error('unknown session'), { status: 404 });
    }
    const nextId = await renameSession(config, id, req.body?.name);
    res.json({ id: nextId, previousId: id });
  })
);

app.delete(
  '/api/sessions/:id',
  asyncRoute(async (req, res) => {
    await terminateSession(config, req.params.id);
    res.status(204).end();
  })
);

app.use((error, _req, res, _next) => {
  const status = error.status || 500;
  const message = status >= 500 ? 'internal server error' : error.message;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: message });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname !== '/ws/attach') {
    socket.destroy();
    return;
  }
  if (!isAuthorizedRequest(config, req)) {
    socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req, url);
  });
});

wss.on('connection', async (ws, _req, url) => {
  const id = url.searchParams.get('id');
  const cols = Number.parseInt(url.searchParams.get('cols') || '', 10) || config.defaultCols;
  const rows = Number.parseInt(url.searchParams.get('rows') || '', 10) || config.defaultRows;

  if (!isValidSessionId(id, config.sessionPrefix) || !(await hasSession(config, id))) {
    ws.close(1008, 'unknown session');
    return;
  }
  await stabilizeSessionWindowSize(config, id);

  const term = pty.spawn(config.tmuxBin, [...config.tmuxArgs, 'attach-session', '-t', id], {
    name: 'xterm-256color',
    cols,
    rows,
    cwd: rootDir,
    env: {
      ...process.env,
      TERM: 'xterm-256color'
    }
  });

  const send = (payload) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
  };

  term.onData((data) => send({ type: 'output', data }));
  term.onExit(({ exitCode }) => {
    send({ type: 'exit', exitCode });
    ws.close();
  });

  ws.on('message', (raw) => {
    let message;
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }
    if (message.type === 'input' && typeof message.data === 'string') {
      term.write(message.data);
    }
    if (message.type === 'resize') {
      const nextCols = Number.parseInt(message.cols, 10);
      const nextRows = Number.parseInt(message.rows, 10);
      if (nextCols > 0 && nextRows > 0) term.resize(nextCols, nextRows);
    }
  });

  ws.on('close', () => {
    term.kill();
  });
});

export function start() {
  server.on('error', (error) => {
    console.error(`Failed to start server: ${error.message}`);
    process.exitCode = 1;
  });

  server.listen(config.port, config.host, () => {
    console.log(`Codex web sessions listening on http://${config.host}:${config.port}`);
    console.log(`Allowed workspace roots: ${config.workspaceRoots.join(', ')}`);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  start();
}

export { app, server };
