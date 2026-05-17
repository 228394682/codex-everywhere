import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

test('session list exposes an edit dialog for renaming sessions', () => {
  const html = fs.readFileSync('public/index.html', 'utf8');
  const appSource = fs.readFileSync('public/app.js', 'utf8');
  const css = fs.readFileSync('public/styles.css', 'utf8');

  assert.match(html, /id="edit-dialog"/);
  assert.match(html, /id="edit-session-name"/);
  assert.match(appSource, /const openEditDialog = \(session\) =>/);
  assert.match(appSource, /const getEditableSessionName = \(id\) =>/);
  assert.match(appSource, /editDialog\.showModal\(\)/);
  assert.match(appSource, /method: 'PATCH'/);
  assert.match(appSource, /name: editSessionNameInput\.value/);
  assert.match(appSource, /activeId = renamed\.id/);
  assert.match(css, /\.session-actions/);
});
