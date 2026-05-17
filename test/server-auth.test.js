import assert from 'node:assert/strict';
import net from 'node:net';
import { test } from 'node:test';

const loadServer = async (env) => {
  const previous = {
    CODEX_WEB_AUTH_DAYS: process.env.CODEX_WEB_AUTH_DAYS,
    CODEX_WEB_PASSWORD: process.env.CODEX_WEB_PASSWORD,
    CODEX_WEB_WORKSPACE_ROOTS: process.env.CODEX_WEB_WORKSPACE_ROOTS
  };
  process.env.CODEX_WEB_WORKSPACE_ROOTS = process.cwd();
  process.env.CODEX_WEB_PASSWORD = env.CODEX_WEB_PASSWORD;
  process.env.CODEX_WEB_AUTH_DAYS = env.CODEX_WEB_AUTH_DAYS;

  try {
    return await import(`../src/server.js?auth=${Date.now()}-${Math.random()}`);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
};

const listen = (server) =>
  new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      const address = server.address();
      resolve(`http://${address.address}:${address.port}`);
    });
  });

const close = (server) =>
  new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });

const requestUpgrade = (baseUrl) =>
  new Promise((resolve, reject) => {
    const url = new URL(baseUrl);
    const socket = net.createConnection(Number(url.port), url.hostname, () => {
      socket.write(
        [
          'GET /ws/attach?id=bad HTTP/1.1',
          `Host: ${url.host}`,
          'Connection: Upgrade',
          'Upgrade: websocket',
          'Sec-WebSocket-Version: 13',
          'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
          '',
          ''
        ].join('\r\n')
      );
    });
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => {
      resolve(chunk);
      socket.destroy();
    });
    socket.on('error', reject);
  });

test('password protected server requires login and accepts the auth cookie', async () => {
  const { server } = await loadServer({
    CODEX_WEB_PASSWORD: 'secret',
    CODEX_WEB_AUTH_DAYS: '7'
  });
  const baseUrl = await listen(server);

  try {
    const apiDenied = await fetch(`${baseUrl}/api/config`);
    assert.equal(apiDenied.status, 401);
    assert.deepEqual(await apiDenied.json(), { error: 'authentication required' });

    const pageDenied = await fetch(`${baseUrl}/`);
    assert.equal(pageDenied.status, 200);
    assert.match(await pageDenied.text(), /访问密码/);

    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'wrong' })
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'secret' })
    });
    assert.equal(goodLogin.status, 204);
    const cookie = goodLogin.headers.get('set-cookie');
    assert.match(cookie, /codex_web_auth=/);
    assert.match(cookie, /Max-Age=604800/);

    const apiAllowed = await fetch(`${baseUrl}/api/config`, {
      headers: { cookie }
    });
    assert.equal(apiAllowed.status, 200);
    assert.equal((await apiAllowed.json()).sessionPrefix, 'codex-web-');
  } finally {
    await close(server);
  }
});

test('password protected server rejects unauthenticated websocket upgrades', async () => {
  const { server } = await loadServer({
    CODEX_WEB_PASSWORD: 'secret',
    CODEX_WEB_AUTH_DAYS: '30'
  });
  const baseUrl = await listen(server);

  try {
    const response = await requestUpgrade(baseUrl);
    assert.match(response, /^HTTP\/1\.1 401 Unauthorized/);
  } finally {
    await close(server);
  }
});
