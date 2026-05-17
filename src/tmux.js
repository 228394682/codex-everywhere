import { execFile } from 'node:child_process';
import crypto from 'node:crypto';

const execTmux = (config, args) =>
  new Promise((resolve, reject) => {
    execFile(config.tmuxBin, [...config.tmuxArgs, ...args], { timeout: 10000 }, (error, stdout, stderr) => {
      if (error) {
        error.stderr = stderr;
        reject(error);
        return;
      }
      resolve(stdout);
    });
  });

export const isValidSessionId = (id, prefix) =>
  typeof id === 'string' &&
  id.startsWith(prefix) &&
  /^[\p{Letter}\p{Number}_.:-]+$/u.test(id);

const slugSessionName = (name) => {
  if (typeof name !== 'string') return '';
  return name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}_.:-]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
};

export function makeSessionId(prefix, name) {
  const slug = slugSessionName(name);
  if (slug) {
    return `${prefix}${slug}-${crypto.randomBytes(3).toString('hex')}`;
  }
  const stamp = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
  return `${prefix}${stamp}-${crypto.randomBytes(3).toString('hex')}`;
}

export async function listSessions(config) {
  let output = '';
  try {
    output = await execTmux(config, [
      'list-sessions',
      '-F',
      '#{session_name}\t#{session_created}\t#{session_attached}\t#{pane_current_path}\t#{session_windows}'
    ]);
  } catch (error) {
    if (error.code === 1) return [];
    throw error;
  }

  return output
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [id, created, attached, cwd, windows] = line.split('\t');
      return {
        id,
        createdAt: new Date(Number(created) * 1000).toISOString(),
        attached: Number(attached),
        cwd,
        windows: Number(windows)
      };
    })
    .filter((session) => session.id.startsWith(config.sessionPrefix));
}

export async function createSession(config, cwd, cols, rows, options = {}) {
  const id = makeSessionId(config.sessionPrefix, options.name);
  const command = options.yolo === false
    ? config.codexCommand
    : `${config.codexCommand} --dangerously-bypass-approvals-and-sandbox`;
  await execTmux(config, [
    'new-session',
    '-d',
    '-s',
    id,
    '-c',
    cwd,
    '-x',
    String(cols || config.defaultCols),
    '-y',
    String(rows || config.defaultRows),
    command
  ]);
  await stabilizeSessionWindowSize(config, id);
  return id;
}

export async function stabilizeSessionWindowSize(config, id) {
  if (!isValidSessionId(id, config.sessionPrefix)) {
    throw Object.assign(new Error('invalid session id'), { status: 400 });
  }
  await execTmux(config, ['set-window-option', '-t', id, 'window-size', 'largest']);
}

export async function renameSession(config, id, name) {
  if (!isValidSessionId(id, config.sessionPrefix)) {
    throw Object.assign(new Error('invalid session id'), { status: 400 });
  }
  const nextId = makeSessionId(config.sessionPrefix, name);
  await execTmux(config, ['rename-session', '-t', id, nextId]);
  return nextId;
}

export async function hasSession(config, id) {
  if (!isValidSessionId(id, config.sessionPrefix)) return false;
  try {
    await execTmux(config, ['has-session', '-t', id]);
    return true;
  } catch {
    return false;
  }
}

export async function captureSessionHistory(config, id, lineCount = 10000) {
  if (!isValidSessionId(id, config.sessionPrefix)) {
    throw Object.assign(new Error('invalid session id'), { status: 400 });
  }
  const boundedLineCount = Math.min(Math.max(Number.parseInt(lineCount, 10) || 10000, 1), 20000);
  return execTmux(config, [
    'capture-pane',
    '-p',
    '-e',
    '-J',
    '-S',
    `-${boundedLineCount}`,
    '-t',
    id
  ]);
}

export async function terminateSession(config, id) {
  if (!isValidSessionId(id, config.sessionPrefix)) {
    throw Object.assign(new Error('invalid session id'), { status: 400 });
  }
  await execTmux(config, ['kill-session', '-t', id]);
}
