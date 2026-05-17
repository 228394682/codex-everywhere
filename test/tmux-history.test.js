import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

import { captureSessionHistory } from '../src/tmux.js';

let tempDir;
let fakeTmux;

before(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cx-tmux-test-'));
  fakeTmux = path.join(tempDir, 'tmux');
  fs.writeFileSync(
    fakeTmux,
    `#!/bin/sh
printf '%s\\n' "$@" > "$TMPDIR/cx-tmux-args.txt"
printf 'one\\ntwo\\n'
`
  );
  fs.chmodSync(fakeTmux, 0o755);
});

after(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('captures pane history from tmux with a bounded line count', async () => {
  const config = {
    tmuxBin: fakeTmux,
    tmuxArgs: [],
    sessionPrefix: 'codex-web-'
  };

  const history = await captureSessionHistory(config, 'codex-web-abc', 25000);
  const args = fs.readFileSync(path.join(os.tmpdir(), 'cx-tmux-args.txt'), 'utf8');

  assert.equal(history, 'one\ntwo\n');
  assert.match(args, /capture-pane/);
  assert.match(args, /-e/);
  assert.match(args, /-S\n-20000/);
  assert.match(args, /-t\ncodex-web-abc/);
});
