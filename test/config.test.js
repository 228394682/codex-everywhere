import assert from 'node:assert/strict';
import { test } from 'node:test';

import { assertWorkspaceAllowed, loadConfig } from '../src/config.js';
import { isValidSessionId, makeSessionId } from '../src/tmux.js';

test('workspace allowlist accepts repo root', () => {
  const config = loadConfig({ CODEX_WEB_WORKSPACE_ROOTS: process.cwd() });
  assert.equal(assertWorkspaceAllowed(process.cwd(), config.workspaceRoots), process.cwd());
});

test('workspace allowlist rejects paths outside root', () => {
  const config = loadConfig({ CODEX_WEB_WORKSPACE_ROOTS: process.cwd() });
  assert.throws(() => assertWorkspaceAllowed('/tmp', config.workspaceRoots), /outside configured allowlist/);
});

test('session ids are constrained to the configured prefix', () => {
  const id = makeSessionId('codex-web-');
  assert.equal(isValidSessionId(id, 'codex-web-'), true);
  assert.equal(isValidSessionId(id.replace('codex-web-', 'other-'), 'codex-web-'), false);
  assert.equal(isValidSessionId('codex-web-../../bad', 'codex-web-'), false);
});
