import fs from 'node:fs';
import path from 'node:path';

const splitList = (value) =>
  value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

const repoRoot = process.cwd();

export function loadConfig(env = process.env) {
  const configuredRoots = env.CODEX_WEB_WORKSPACE_ROOTS
    ? splitList(env.CODEX_WEB_WORKSPACE_ROOTS)
    : [repoRoot];

  const workspaceRoots = configuredRoots.map((root) => {
    const resolved = path.resolve(root);
    return fs.realpathSync(resolved);
  });

  const tmuxArgs = [];
  if (env.CODEX_WEB_TMUX_SOCKET) {
    tmuxArgs.push('-S', path.resolve(env.CODEX_WEB_TMUX_SOCKET));
  } else if (env.CODEX_WEB_TMUX_SOCKET_NAME) {
    tmuxArgs.push('-L', env.CODEX_WEB_TMUX_SOCKET_NAME);
  }

  return {
    host: env.HOST || '127.0.0.1',
    port: Number.parseInt(env.PORT || '3000', 10),
    workspaceRoots,
    sessionPrefix: env.CODEX_WEB_SESSION_PREFIX || 'codex-web-',
    codexCommand: env.CODEX_WEB_CODEX_COMMAND || 'codex',
    tmuxBin: env.TMUX_BIN || 'tmux',
    tmuxArgs,
    defaultCols: Number.parseInt(env.CODEX_WEB_DEFAULT_COLS || '120', 10),
    defaultRows: Number.parseInt(env.CODEX_WEB_DEFAULT_ROWS || '36', 10),
    authPassword: env.CODEX_WEB_PASSWORD || '',
    authCookieMaxAgeMs: (Number.parseFloat(env.CODEX_WEB_AUTH_DAYS || '30') || 30) * 24 * 60 * 60 * 1000
  };
}

export function assertWorkspaceAllowed(candidatePath, workspaceRoots) {
  if (!candidatePath || typeof candidatePath !== 'string') {
    throw Object.assign(new Error('workspace path is required'), { status: 400 });
  }

  const resolved = path.resolve(candidatePath);
  let real;
  try {
    real = fs.realpathSync(resolved);
  } catch {
    throw Object.assign(new Error('workspace path does not exist'), { status: 400 });
  }

  const stat = fs.statSync(real);
  if (!stat.isDirectory()) {
    throw Object.assign(new Error('workspace path must be a directory'), { status: 400 });
  }

  const allowed = workspaceRoots.some((root) => {
    const relative = path.relative(root, real);
    return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
  });

  if (!allowed) {
    throw Object.assign(new Error('workspace path is outside configured allowlist'), { status: 403 });
  }

  return real;
}
