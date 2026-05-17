import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  createAuthToken,
  getAuthCookieHeader,
  isAuthorizedRequest,
  verifyPassword
} from '../src/auth.js';

const config = {
  authPassword: 'secret',
  authCookieMaxAgeMs: 30 * 24 * 60 * 60 * 1000
};

test('password verification accepts only the configured password', () => {
  assert.equal(verifyPassword(config, 'secret'), true);
  assert.equal(verifyPassword(config, 'wrong'), false);
  assert.equal(verifyPassword(config, ''), false);
});

test('auth cookie header stores a valid token for the configured lifetime', () => {
  const header = getAuthCookieHeader(config, { secure: true });

  assert.match(header, /^codex_web_auth=/);
  assert.match(header, /Max-Age=2592000/);
  assert.match(header, /HttpOnly/);
  assert.match(header, /SameSite=Lax/);
  assert.match(header, /Secure/);
});

test('request authorization is disabled when no password is configured', () => {
  assert.equal(isAuthorizedRequest({ authPassword: '' }, { headers: {} }), true);
});

test('request authorization requires the auth cookie token when password is configured', () => {
  const token = createAuthToken(config);

  assert.equal(isAuthorizedRequest(config, { headers: {} }), false);
  assert.equal(isAuthorizedRequest(config, { headers: { cookie: 'codex_web_auth=bad' } }), false);
  assert.equal(
    isAuthorizedRequest(config, { headers: { cookie: `other=1; codex_web_auth=${token}` } }),
    true
  );
});
