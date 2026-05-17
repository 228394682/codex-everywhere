import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

import { renameSession } from '../src/tmux.js';

let tempDir;
let fakeTmux;
let argsFile;

before(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cx-tmux-rename-test-'));
  fakeTmux = path.join(tempDir, 'tmux');
  argsFile = path.join(tempDir, 'args.txt');
  fs.writeFileSync(
    fakeTmux,
    `#!/bin/sh
printf '%s\\n' "$@" > "${argsFile}"
`
  );
  fs.chmodSync(fakeTmux, 0o755);
});

after(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('renames a session to a sanitized user supplied name', async () => {
  const config = {
    tmuxBin: fakeTmux,
    tmuxArgs: [],
    sessionPrefix: 'codex-web-'
  };

  const nextId = await renameSession(config, 'codex-web-old-abc123', '我的 Review Session');
  const args = fs.readFileSync(argsFile, 'utf8').trim().split('\n');

  assert.match(nextId, /^codex-web-我的-review-session-[a-f0-9]{6}$/u);
  assert.deepEqual(args, [
    'rename-session',
    '-t',
    'codex-web-old-abc123',
    nextId
  ]);
});

test('rejects invalid session ids before renaming', async () => {
  const config = {
    tmuxBin: fakeTmux,
    tmuxArgs: [],
    sessionPrefix: 'codex-web-'
  };

  await assert.rejects(
    () => renameSession(config, 'codex-web-../../bad', 'next'),
    /invalid session id/
  );
});
