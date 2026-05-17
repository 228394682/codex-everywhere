import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

import { ansiToHtml } from '../public/ansi.js';

test('ansi history output is escaped and rendered with color spans', () => {
  const html = ansiToHtml('\x1b[31mred <text>\x1b[0m plain');

  assert.equal(
    html,
    '<span style="color: #f7768e">red &lt;text&gt;</span> plain'
  );
});

test('history panel renders ansi html instead of plain text', () => {
  const appSource = fs.readFileSync('public/app.js', 'utf8');

  assert.match(appSource, /import \{ ansiToHtml \} from '.\/ansi\.js'/);
  assert.match(appSource, /historyContent\.innerHTML = ansiToHtml\(data\.history/);
});
