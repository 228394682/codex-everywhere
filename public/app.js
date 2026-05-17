const sessionsEl = document.querySelector('#sessions');
const form = document.querySelector('#create-form');
const cwdInput = document.querySelector('#cwd');
const rootsEl = document.querySelector('#roots');
const refreshButton = document.querySelector('#refresh');
const terminateButton = document.querySelector('#terminate');
const activeTitle = document.querySelector('#active-title');
const terminalEl = document.querySelector('#terminal');

const term = new Terminal({
  cursorBlink: true,
  convertEol: true,
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fontSize: 13,
  theme: {
    background: '#0f1217',
    foreground: '#e8edf2'
  }
});
const fitAddon = new FitAddon.FitAddon();
term.loadAddon(fitAddon);
term.open(terminalEl);

let sessions = [];
let activeId = null;
let socket = null;

const api = async (path, options = {}) => {
  const res = await fetch(path, {
    headers: { 'content-type': 'application/json' },
    ...options
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `request failed: ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
};

const fit = () => {
  fitAddon.fit();
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
  }
};

const renderSessions = () => {
  sessionsEl.replaceChildren();
  for (const session of sessions) {
    const button = document.createElement('button');
    const name = document.createElement('strong');
    const cwd = document.createElement('small');
    const meta = document.createElement('small');

    button.type = 'button';
    button.className = `session${session.id === activeId ? ' active' : ''}`;
    name.textContent = session.id;
    cwd.textContent = session.cwd;
    meta.textContent = `${session.attached} attached - ${new Date(session.createdAt).toLocaleString()}`;
    button.append(name, cwd, meta);
    button.addEventListener('click', () => attach(session.id));
    sessionsEl.append(button);
  }
};

const refresh = async () => {
  const data = await api('/api/sessions');
  sessions = data.sessions;
  renderSessions();
};

const attach = (id) => {
  if (socket) socket.close();
  activeId = id;
  terminateButton.disabled = false;
  activeTitle.textContent = id;
  term.reset();
  term.focus();
  fitAddon.fit();

  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const params = new URLSearchParams({ id, cols: term.cols, rows: term.rows });
  socket = new WebSocket(`${protocol}//${location.host}/ws/attach?${params}`);

  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.type === 'output') term.write(message.data);
    if (message.type === 'exit') term.writeln(`\r\n[attach exited: ${message.exitCode}]`);
  });

  socket.addEventListener('close', () => {
    if (activeId === id) term.writeln('\r\n[detached]');
  });

  socket.addEventListener('error', () => {
    term.writeln('\r\n[websocket error]');
  });

  renderSessions();
};

term.onData((data) => {
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: 'input', data }));
  }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const created = await api('/api/sessions', {
    method: 'POST',
    body: JSON.stringify({ cwd: cwdInput.value, cols: term.cols, rows: term.rows })
  });
  await refresh();
  attach(created.id);
});

refreshButton.addEventListener('click', refresh);

terminateButton.addEventListener('click', async () => {
  if (!activeId) return;
  await api(`/api/sessions/${encodeURIComponent(activeId)}`, { method: 'DELETE' });
  if (socket) socket.close();
  activeId = null;
  terminateButton.disabled = true;
  activeTitle.textContent = 'No session attached';
  await refresh();
});

window.addEventListener('resize', fit);

(async () => {
  const config = await api('/api/config');
  rootsEl.textContent = `Allowed roots: ${config.workspaceRoots.join(', ')}`;
  cwdInput.value = config.workspaceRoots[0] || '';
  fit();
  await refresh();
})().catch((error) => {
  rootsEl.textContent = error.message;
});
