import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

import { createSession } from '../src/tmux.js';

let tempDir;
let fakeTmux;
let argsFile;

before(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cx-tmux-create-test-'));
  fakeTmux = path.join(tempDir, 'tmux');
  argsFile = path.join(tempDir, 'args.txt');
  fs.writeFileSync(
    fakeTmux,
    `#!/bin/sh
printf '%s\\n' '---' >> "${argsFile}"
printf '%s\\n' "$@" >> "${argsFile}"
`
  );
  fs.chmodSync(fakeTmux, 0o755);
});

after(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('creates sessions with a sanitized user name and yolo mode enabled by default', async () => {
  fs.writeFileSync(argsFile, '');
  const config = {
    tmuxBin: fakeTmux,
    tmuxArgs: [],
    sessionPrefix: 'codex-web-',
    codexCommand: 'codex',
    defaultCols: 120,
    defaultRows: 36
  };

  const id = await createSession(config, '/tmp', 80, 24, {
    name: '我的 Demo Session',
    yolo: true
  });
  const commands = fs.readFileSync(argsFile, 'utf8').split('---\n').map((command) => command.trim()).filter(Boolean);

  assert.match(id, /^codex-web-我的-demo-session-[a-f0-9]{6}$/u);
  assert.deepEqual(commands[0].split('\n'), [
    'new-session',
    '-d',
    '-s',
    id,
    '-c',
    '/tmp',
    '-x',
    '80',
    '-y',
    '24',
    'codex --dangerously-bypass-approvals-and-sandbox'
  ]);
  assert.deepEqual(commands[1].split('\n'), [
    'set-window-option',
    '-t',
    id,
    'window-size',
    'largest'
  ]);
});

test('creates sessions without yolo when disabled', async () => {
  fs.writeFileSync(argsFile, '');
  const config = {
    tmuxBin: fakeTmux,
    tmuxArgs: [],
    sessionPrefix: 'codex-web-',
    codexCommand: 'codex',
    defaultCols: 120,
    defaultRows: 36
  };

  await createSession(config, '/tmp', 80, 24, {
    name: 'review',
    yolo: false
  });
  const args = fs.readFileSync(argsFile, 'utf8');

  assert.doesNotMatch(args, /dangerously-bypass-approvals-and-sandbox/);
});
