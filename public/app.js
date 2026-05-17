import { getInitialActiveSessionId, getInitialDrawerOpen } from './drawer-state.js';
import { ansiToHtml } from './ansi.js';

const sessionsEl = document.querySelector('#sessions');
const form = document.querySelector('#create-form');
const newSessionButton = document.querySelector('#new-session-button');
const createDialog = document.querySelector('#create-dialog');
const createCancel = document.querySelector('#create-cancel');
const sessionNameInput = document.querySelector('#session-name');
const cwdInput = document.querySelector('#cwd');
const yoloInput = document.querySelector('#yolo');
const editForm = document.querySelector('#edit-form');
const editDialog = document.querySelector('#edit-dialog');
const editCancel = document.querySelector('#edit-cancel');
const editSessionNameInput = document.querySelector('#edit-session-name');
const rootsEl = document.querySelector('#roots');
const statusEl = document.querySelector('#status');
const refreshButton = document.querySelector('#refresh');
const terminateButton = document.querySelector('#terminate');
const drawerToggle = document.querySelector('#drawer-toggle');
const scrim = document.querySelector('#scrim');
const activeTitle = document.querySelector('#active-title');
const terminalEl = document.querySelector('#terminal');
const historyToggle = document.querySelector('#history-toggle');
const historyRefresh = document.querySelector('#history-refresh');
const historyClose = document.querySelector('#history-close');
const historyContent = document.querySelector('#history-content');
const mobileInput = document.querySelector('#mobile-input');
const mobileSend = document.querySelector('#mobile-send');
const mobileEnter = document.querySelector('#mobile-enter');
const mobileTab = document.querySelector('#mobile-tab');
const mobileCtrlC = document.querySelector('#mobile-ctrl-c');
const mobileUp = document.querySelector('#mobile-up');
const mobileDown = document.querySelector('#mobile-down');
const mobileLeft = document.querySelector('#mobile-left');
const mobileRight = document.querySelector('#mobile-right');
const mobileQuery = window.matchMedia('(max-width: 760px)');

const term = new window.Terminal({
  cursorBlink: true,
  convertEol: true,
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fontSize: 13,
  scrollback: 10000,
  theme: {
    background: '#0f1217',
    foreground: '#e8edf2'
  }
});
const fitAddon = new window.FitAddon.FitAddon();
term.loadAddon(fitAddon);
term.open(terminalEl);

let sessions = [];
let activeId = null;
let socket = null;
let mobileInputComposing = false;
let editingSessionId = null;
let sessionPrefix = '';

const isMobile = () => mobileQuery.matches;

const setStatus = (message = '') => {
  statusEl.textContent = message;
};

const setDrawerOpen = (open) => {
  document.body.classList.toggle('drawer-open', open);
  drawerToggle.setAttribute('aria-expanded', String(open));
};

const setHistoryOpen = (open) => {
  document.body.classList.toggle('history-open', open);
};

const focusTerminal = () => {
  if (isMobile()) return;
  if (!activeId) return;
  term.focus();
};

const sendInput = (data) => {
  if (!activeId) {
    setStatus('请先进入一个会话');
    return false;
  }
  if (socket?.readyState !== WebSocket.OPEN) {
    setStatus('会话连接尚未就绪');
    return false;
  }
  socket.send(JSON.stringify({ type: 'input', data }));
  setStatus('');
  return true;
};

const getEditableSessionName = (id) => {
  const withoutPrefix = sessionPrefix && id.startsWith(sessionPrefix)
    ? id.slice(sessionPrefix.length)
    : id;
  return withoutPrefix.replace(/-[a-f0-9]{6}$/i, '');
};

const preventPageZoom = (event) => {
  event.preventDefault();
};

const handleTerminalWheel = (event) => {
  event.preventDefault();
  event.stopPropagation();
  if (event.stopImmediatePropagation) event.stopImmediatePropagation();
};

window.addEventListener(
  'wheel',
  (event) => {
    if (event.ctrlKey || event.metaKey) preventPageZoom(event);
  },
  { passive: false }
);

window.addEventListener('keydown', (event) => {
  const shortcutPressed = event.ctrlKey || event.metaKey;
  const zoomKeys = ['+', '-', '=', '_', '0'];
  if (shortcutPressed && zoomKeys.includes(event.key)) preventPageZoom(event);
});

window.addEventListener('gesturestart', preventPageZoom);
window.addEventListener('gesturechange', preventPageZoom);
window.addEventListener('gestureend', preventPageZoom);

const api = async (path, options = {}) => {
  const res = await fetch(path, {
    headers: { 'content-type': 'application/json' },
    ...options
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `请求失败：${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
};

const fit = () => {
  requestAnimationFrame(() => {
    fitAddon.fit();
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
    }
  });
};

const renderSessions = () => {
  sessionsEl.replaceChildren();
  if (sessions.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = '暂无会话';
    sessionsEl.append(empty);
    return;
  }
  for (const session of sessions) {
    const item = document.createElement('div');
    const button = document.createElement('button');
    const name = document.createElement('strong');
    const cwd = document.createElement('small');
    const meta = document.createElement('small');
    const actions = document.createElement('div');
    const editButton = document.createElement('button');

    item.className = `session${session.id === activeId ? ' active' : ''}`;
    button.type = 'button';
    button.className = 'session-main';
    name.textContent = session.id;
    cwd.textContent = session.cwd;
    meta.textContent = `${session.attached} 个连接 - ${new Date(session.createdAt).toLocaleString()}`;
    button.append(name, cwd, meta);
    button.addEventListener('click', () => attach(session.id));

    actions.className = 'session-actions';
    editButton.type = 'button';
    editButton.textContent = '编辑';
    editButton.addEventListener('click', () => openEditDialog(session));
    actions.append(editButton);

    item.append(button, actions);
    sessionsEl.append(item);
  }
};

const openEditDialog = (session) => {
  setStatus('');
  editingSessionId = session.id;
  editSessionNameInput.value = getEditableSessionName(session.id);
  editDialog.showModal();
  editSessionNameInput.focus();
  editSessionNameInput.select();
};

const refresh = async () => {
  const data = await api('/api/sessions');
  sessions = data.sessions;
  renderSessions();
};

const attach = (id) => {
  if (id === activeId && socket?.readyState !== WebSocket.CLOSED) return;
  if (socket) socket.close();
  setStatus('');
  activeId = id;
  terminateButton.disabled = false;
  historyToggle.disabled = false;
  activeTitle.textContent = id;
  setHistoryOpen(false);
  term.reset();
  if (!isMobile()) term.focus();
  fitAddon.fit();
  if (isMobile()) setDrawerOpen(false);

  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const params = new URLSearchParams({ id, cols: term.cols, rows: term.rows });
  socket = new WebSocket(`${protocol}//${location.host}/ws/attach?${params}`);

  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.type === 'output') term.write(message.data);
    if (message.type === 'exit') term.writeln(`\r\n[连接已退出：${message.exitCode}]`);
  });

  socket.addEventListener('close', () => {
    if (activeId === id) term.writeln('\r\n[已断开]');
  });

  socket.addEventListener('error', () => {
    term.writeln('\r\n[WebSocket 错误]');
  });

  renderSessions();
};

const loadHistory = async () => {
  if (!activeId) {
    setStatus('请先进入一个会话');
    return;
  }
  setHistoryOpen(true);
  historyContent.textContent = '正在加载历史记录...';
  const data = await api(`/api/sessions/${encodeURIComponent(activeId)}/history?lines=10000`);
  historyContent.innerHTML = ansiToHtml(data.history || '暂无历史记录');
  if (historyContent.scrollTop === 0) {
    historyContent.scrollTop = historyContent.scrollHeight;
  }
};

term.onData((data) => {
  sendInput(data);
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    setStatus('');
    const created = await api('/api/sessions', {
      method: 'POST',
      body: JSON.stringify({
        name: sessionNameInput.value,
        cwd: cwdInput.value,
        yolo: yoloInput.checked,
        cols: term.cols,
        rows: term.rows
      })
    });
    createDialog.close();
    await refresh();
    attach(created.id);
  } catch (error) {
    setStatus(error.message);
  }
});

newSessionButton.addEventListener('click', () => {
  setStatus('');
  sessionNameInput.value = '';
  yoloInput.checked = true;
  createDialog.showModal();
  sessionNameInput.focus();
});

createCancel.addEventListener('click', () => {
  createDialog.close();
});

editForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!editingSessionId) return;
  try {
    setStatus('');
    const renamed = await api(`/api/sessions/${encodeURIComponent(editingSessionId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: editSessionNameInput.value })
    });
    editDialog.close();
    if (activeId === editingSessionId) {
      activeId = renamed.id;
      activeTitle.textContent = renamed.id;
    }
    editingSessionId = null;
    await refresh();
  } catch (error) {
    setStatus(error.message);
  }
});

editCancel.addEventListener('click', () => {
  editingSessionId = null;
  editDialog.close();
});

refreshButton.addEventListener('click', async () => {
  try {
    setStatus('');
    await refresh();
  } catch (error) {
    setStatus(error.message);
  }
});

terminateButton.addEventListener('click', async () => {
  if (!activeId) return;
  try {
    setStatus('');
    await api(`/api/sessions/${encodeURIComponent(activeId)}`, { method: 'DELETE' });
    if (socket) socket.close();
    activeId = null;
    terminateButton.disabled = true;
    historyToggle.disabled = true;
    activeTitle.textContent = '未连接会话';
    setHistoryOpen(false);
    await refresh();
    if (isMobile()) setDrawerOpen(true);
  } catch (error) {
    setStatus(error.message);
  }
});

drawerToggle.addEventListener('click', () => {
  setDrawerOpen(!document.body.classList.contains('drawer-open'));
});

scrim.addEventListener('click', () => setDrawerOpen(false));

terminalEl.addEventListener('pointerdown', focusTerminal);

terminalEl.addEventListener('wheel', handleTerminalWheel, { passive: false, capture: true });

historyToggle.addEventListener('click', () => {
  if (document.body.classList.contains('history-open')) {
    setHistoryOpen(false);
  } else {
    void loadHistory();
  }
});

historyRefresh.addEventListener('click', () => {
  void loadHistory();
});

historyClose.addEventListener('click', () => {
  setHistoryOpen(false);
});

terminalEl.addEventListener(
  'touchend',
  (event) => {
    if (event.cancelable) event.preventDefault();
    focusTerminal();
  },
  { passive: false }
);

mobileSend.addEventListener('click', () => {
  if (!mobileInput.value) return;
  if (sendInput(mobileInput.value)) {
    mobileInput.value = '';
  }
});

mobileEnter.addEventListener('click', () => {
  sendInput('\r');
});

mobileTab.addEventListener('click', () => {
  sendInput('\t');
});

mobileCtrlC.addEventListener('click', () => {
  sendInput('\u0003');
});

mobileUp.addEventListener('click', () => {
  sendInput('\x1b[A');
});

mobileDown.addEventListener('click', () => {
  sendInput('\x1b[B');
});

mobileLeft.addEventListener('click', () => {
  sendInput('\x1b[D');
});

mobileRight.addEventListener('click', () => {
  sendInput('\x1b[C');
});

mobileInput.addEventListener('compositionstart', () => {
  mobileInputComposing = true;
});

mobileInput.addEventListener('compositionend', () => {
  mobileInputComposing = false;
});

mobileInput.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.shiftKey || mobileInputComposing) return;
  event.preventDefault();
  mobileSend.click();
});

mobileQuery.addEventListener('change', () => {
  setDrawerOpen(getInitialDrawerOpen({ isMobile: isMobile(), sessionCount: sessions.length }));
  fit();
});

window.addEventListener('resize', fit);

(async () => {
  const config = await api('/api/config');
  sessionPrefix = config.sessionPrefix || '';
  rootsEl.textContent = `允许的工作区：${config.workspaceRoots.join(', ')}`;
  cwdInput.value = config.workspaceRoots[0] || '';
  fit();
  await refresh();
  setDrawerOpen(getInitialDrawerOpen({ isMobile: isMobile(), sessionCount: sessions.length }));
  const initialId = getInitialActiveSessionId({ isMobile: isMobile(), sessions });
  if (initialId) attach(initialId);
})().catch((error) => {
  rootsEl.textContent = error.message;
});
