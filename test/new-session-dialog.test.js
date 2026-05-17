import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

test('new session opens a dialog with name path and yolo controls', () => {
  const html = fs.readFileSync('public/index.html', 'utf8');
  const appSource = fs.readFileSync('public/app.js', 'utf8');
  const css = fs.readFileSync('public/styles.css', 'utf8');

  assert.match(html, /id="new-session-button"/);
  assert.match(html, /<dialog id="create-dialog"/);
  assert.match(html, /id="session-name"/);
  assert.match(html, /id="cwd"/);
  assert.match(html, /id="yolo"/);
  assert.match(html, /id="yolo"[^>]*checked/);
  assert.match(appSource, /createDialog\.showModal\(\)/);
  assert.match(appSource, /name: sessionNameInput\.value/);
  assert.match(appSource, /yolo: yoloInput\.checked/);
  assert.match(css, /#create-dialog/);
});
