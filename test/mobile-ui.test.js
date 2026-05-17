import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

test('page chrome is localized for Chinese users', () => {
  const html = fs.readFileSync('public/index.html', 'utf8');

  assert.match(html, /<html lang="zh-CN">/);
  assert.match(html, /<title>Codex 会话<\/title>/);
  assert.match(html, />刷新</);
  assert.match(html, />新建会话</);
  assert.match(html, />终止会话</);
});

test('drawer starts open and does not auto-attach a session', async () => {
  const { getInitialDrawerOpen, getInitialActiveSessionId } = await import('../public/drawer-state.js');
  const sessions = [{ id: 'codex-web-1' }, { id: 'codex-web-2' }];

  assert.equal(getInitialDrawerOpen({ isMobile: false, sessionCount: sessions.length }), true);
  assert.equal(getInitialDrawerOpen({ isMobile: true, sessionCount: 0 }), true);
  assert.equal(getInitialDrawerOpen({ isMobile: true, sessionCount: sessions.length }), true);
  assert.equal(getInitialActiveSessionId({ isMobile: true, sessions }), null);
  assert.equal(getInitialActiveSessionId({ isMobile: false, sessions }), null);
});

test('terminal focus gestures only apply on desktop so mobile keyboard opens from the input bar', () => {
  const appSource = fs.readFileSync('public/app.js', 'utf8');

  assert.match(appSource, /terminalEl\.addEventListener\('pointerdown'/);
  assert.match(appSource, /terminalEl\.addEventListener\(\s*'touchend'/);
  assert.match(appSource, /passive: false/);
  assert.match(appSource, /if \(isMobile\(\)\) return/);
  assert.match(appSource, /term\.focus\(\)/);
});

test('mobile users get a buffered input bar for reliable sending', () => {
  const html = fs.readFileSync('public/index.html', 'utf8');
  const appSource = fs.readFileSync('public/app.js', 'utf8');
  const css = fs.readFileSync('public/styles.css', 'utf8');

  assert.match(html, /id="mobile-input"/);
  assert.match(html, /id="mobile-send"/);
  assert.match(html, /id="mobile-enter"/);
  assert.match(html, /id="mobile-up"/);
  assert.match(html, /id="mobile-down"/);
  assert.match(html, /id="mobile-left"/);
  assert.match(html, /id="mobile-right"/);
  assert.match(html, /id="mobile-ctrl-c"/);
  assert.match(appSource, /const sendInput = \(data\) =>/);
  assert.match(appSource, /sendInput\(mobileInput\.value\)/);
  assert.doesNotMatch(appSource, /mobileInput\.value \+ '\\r'/);
  assert.match(appSource, /sendInput\('\\x1b\[A'\)/);
  assert.match(appSource, /sendInput\('\\x1b\[B'\)/);
  assert.match(appSource, /sendInput\('\\x1b\[D'\)/);
  assert.match(appSource, /sendInput\('\\x1b\[C'\)/);
  assert.match(appSource, /sendInput\('\\u0003'\)/);
  assert.match(css, /#mobile-inputbar/);
});

test('mobile control buttons do not refocus the text input after sending', () => {
  const appSource = fs.readFileSync('public/app.js', 'utf8');

  assert.doesNotMatch(appSource, /mobileInput\.focus\(\)/);
});

test('page zoom is disabled for desktop and mobile browsers', () => {
  const html = fs.readFileSync('public/index.html', 'utf8');
  const appSource = fs.readFileSync('public/app.js', 'utf8');
  const css = fs.readFileSync('public/styles.css', 'utf8');

  assert.match(html, /maximum-scale=1/);
  assert.match(html, /user-scalable=no/);
  assert.match(appSource, /preventPageZoom/);
  assert.match(appSource, /addEventListener\(\s*'wheel'/);
  assert.match(appSource, /addEventListener\('gesturestart'/);
  assert.match(css, /touch-action: pan-x pan-y/);
});

test('terminal mouse wheel is suppressed and does not open history', () => {
  const appSource = fs.readFileSync('public/app.js', 'utf8');
  const css = fs.readFileSync('public/styles.css', 'utf8');

  assert.match(appSource, /scrollback: 10000/);
  assert.match(appSource, /const handleTerminalWheel = \(event\) =>/);
  assert.match(appSource, /event\.preventDefault\(\)/);
  assert.match(appSource, /event\.stopPropagation\(\)/);
  assert.doesNotMatch(appSource, /void loadHistory\(\)\.then/);
  assert.match(appSource, /terminalEl\.addEventListener\(\s*'wheel',\s*handleTerminalWheel/);
  assert.match(appSource, /capture: true/);
  assert.match(css, /#history-content/);
  assert.match(css, /scrollbar-color/);
});

test('history panel loads tmux scrollback into a real scroll container', () => {
  const html = fs.readFileSync('public/index.html', 'utf8');
  const appSource = fs.readFileSync('public/app.js', 'utf8');
  const css = fs.readFileSync('public/styles.css', 'utf8');

  assert.match(html, /id="history-toggle"/);
  assert.match(html, /id="history-panel"/);
  assert.match(html, /id="history-content"/);
  assert.match(appSource, /const loadHistory = async/);
  assert.match(appSource, /\/api\/sessions\/\$\{encodeURIComponent\(activeId\)\}\/history/);
  assert.match(appSource, /setHistoryOpen\(true\)/);
  assert.match(appSource, /historyToggle\.addEventListener\('click'/);
  assert.match(css, /#history-panel/);
  assert.match(css, /overflow: auto/);
});

test('mobile topbar has room for the history action', () => {
  const css = fs.readFileSync('public/styles.css', 'utf8');

  assert.match(css, /grid-template-columns: auto minmax\(0, 1fr\) auto auto/);
  assert.match(css, /#history-toggle/);
});

test('mobile layout is constrained to viewport width without horizontal scrolling', () => {
  const css = fs.readFileSync('public/styles.css', 'utf8');

  assert.match(css, /width: 100vw/);
  assert.match(css, /max-width: 100vw/);
  assert.match(css, /overflow-x: hidden/);
  assert.match(css, /min-width: 0/);
});

test('session text wraps instead of forcing a single line', () => {
  const css = fs.readFileSync('public/styles.css', 'utf8');

  assert.match(css, /\.session strong,\s*\.session small\s*{[^}]*overflow-wrap: anywhere/s);
  assert.match(css, /#active-title\s*{[^}]*overflow-wrap: anywhere/s);
  assert.doesNotMatch(css, /\.session small\s*{[^}]*white-space: nowrap/s);
  assert.doesNotMatch(css, /#active-title\s*{[^}]*white-space: nowrap/s);
});
