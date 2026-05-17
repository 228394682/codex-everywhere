import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

test('server maps xterm stylesheet from the package css directory', () => {
  const serverSource = fs.readFileSync('src/server.js', 'utf8');

  assert.equal(fs.existsSync('node_modules/@xterm/xterm/css/xterm.css'), true);
  assert.match(serverSource, /node_modules\/@xterm\/xterm\/css/);
});
