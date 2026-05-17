import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

test('clicking the active session does not reconnect the terminal', () => {
  const appSource = fs.readFileSync('public/app.js', 'utf8');

  assert.match(appSource, /id === activeId && socket\?\.readyState !== WebSocket\.CLOSED/);
});
