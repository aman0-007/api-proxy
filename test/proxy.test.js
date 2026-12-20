import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';

// --- A local target server to proxy to -------------------------------------
let slowRequestClosed = false;
const target = http.createServer((req, res) => {
    switch (req.url) {
        case '/json':
            res.writeHead(200, { 'content-type': 'application/json' });
            return res.end(JSON.stringify({ ok: true, method: req.method }));
        case '/204':
            res.writeHead(204);
            return res.end();
        case '/redirect':
            res.writeHead(302, { location: '/json' });
            return res.end();
        case '/cookies':
            res.writeHead(200, { 'set-cookie': ['a=1; Expires=Wed, 21 Oct 2037 07:28:00 GMT', 'b=2; Path=/'] });
            return res.end('ok');
        case '/slow':
            req.on('close', () => { slowRequestClosed = true; });
            return; // never responds
        default:
            res.writeHead(404);
            res.end();
    }
});

const listen = (server) => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
let targetBase, proxyBase, tokenProxyBase, proxyServer, tokenServer;

before(async () => {
    targetBase = `http://127.0.0.1:${await listen(target)}`;
    proxyServer = http.createServer(createApp());
    proxyBase = `http://127.0.0.1:${await listen(proxyServer)}`;
    tokenServer = http.createServer(createApp({ token: 's3cret' }));
    tokenProxyBase = `http://127.0.0.1:${await listen(tokenServer)}`;
});

after(() => {
    target.closeAllConnections();
    [target, proxyServer, tokenServer].forEach(s => s.close());
});

const proxy = (payload, { base = proxyBase, headers = {}, signal } = {}) =>
    fetch(`${base}/api/proxy`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify(payload),
        signal
    });

// --- Proxying ---------------------------------------------------------------
test('proxies a JSON response with the real status in the payload', async () => {
    const res = await proxy({ targetUrl: `${targetBase}/json`, method: 'POST', body: '{}' });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 200);
    assert.deepEqual(body.data, { ok: true, method: 'POST' });
});

test('204 responses come back as a readable payload', async () => {
    const body = await (await proxy({ targetUrl: `${targetBase}/204`, method: 'DELETE' })).json();
    assert.equal(body.status, 204);
    assert.equal(body.data, '');
});

test('follows redirects by default and reports it', async () => {
    const body = await (await proxy({ targetUrl: `${targetBase}/redirect` })).json();
    assert.equal(body.status, 200);
    assert.equal(body.redirected, true);
    assert.equal(body.url, `${targetBase}/json`);
});

test('returns the 3xx itself when followRedirects is false', async () => {
    const body = await (await proxy({ targetUrl: `${targetBase}/redirect`, followRedirects: false })).json();
    assert.equal(body.status, 302);
    assert.equal(body.headers.location, '/json');
});

test('keeps multiple Set-Cookie headers separate', async () => {
    const body = await (await proxy({ targetUrl: `${targetBase}/cookies` })).json();
    assert.deepEqual(body.headers['set-cookie'], ['a=1; Expires=Wed, 21 Oct 2037 07:28:00 GMT', 'b=2; Path=/']);
});

test('times out slow targets with a 504', async () => {
    const res = await proxy({ targetUrl: `${targetBase}/slow`, timeoutMs: 1000 });
    assert.equal(res.status, 504);
    assert.equal((await res.json()).error, 'Request timed out');
});

test('aborts the upstream request when the client cancels', async () => {
    slowRequestClosed = false;
    const ctrl = new AbortController();
    const pending = proxy({ targetUrl: `${targetBase}/slow` }, { signal: ctrl.signal }).catch(e => e);
    await new Promise(r => setTimeout(r, 200));
    ctrl.abort();
    assert.equal((await pending).name, 'AbortError');
    await new Promise(r => setTimeout(r, 300));
    assert.equal(slowRequestClosed, true);
});

test('unreachable targets give a 502 with details', async () => {
    const res = await proxy({ targetUrl: 'http://127.0.0.1:1/' });
    assert.equal(res.status, 502);
    assert.ok((await res.json()).details);
});

test('rejects invalid and non-http URLs', async () => {
    assert.equal((await proxy({ targetUrl: 'not a url' })).status, 400);
    assert.equal((await proxy({ targetUrl: 'file:///etc/passwd' })).status, 400);
    assert.equal((await proxy({})).status, 400);
});

// --- Request guard ------------------------------------------------------------
test('blocks cross-origin requests', async () => {
    const res = await proxy({ targetUrl: `${targetBase}/json` }, { headers: { origin: 'https://evil.example' } });
    assert.equal(res.status, 403);
});

test('allows same-origin requests', async () => {
    const res = await proxy({ targetUrl: `${targetBase}/json` }, { headers: { origin: proxyBase } });
    assert.equal(res.status, 200);
});

test('rejects non-JSON bodies (cross-site form posts)', async () => {
    const res = await fetch(`${proxyBase}/api/proxy`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: `targetUrl=${encodeURIComponent(targetBase + '/json')}`
    });
    assert.equal(res.status, 415);
});

test('rejects unknown Host headers (DNS rebinding)', async () => {
    const status = await new Promise((resolve, reject) => {
        const url = new URL(proxyBase);
        http.get({ host: url.hostname, port: url.port, path: '/health', headers: { host: 'evil.example' } }, res => {
            res.resume();
            resolve(res.statusCode);
        }).on('error', reject);
    });
    assert.equal(status, 403);
});

test('requires the token when PROXY_TOKEN is set', async () => {
    const payload = { targetUrl: `${targetBase}/json` };
    const missing = await proxy(payload, { base: tokenProxyBase });
    assert.equal(missing.status, 401);
    assert.equal((await missing.json()).code, 'token_required');
    assert.equal((await proxy(payload, { base: tokenProxyBase, headers: { 'x-proxy-token': 'wrong' } })).status, 401);
    assert.equal((await proxy(payload, { base: tokenProxyBase, headers: { 'x-proxy-token': 's3cret' } })).status, 200);
});

test('serves the UI without a token', async () => {
    const res = await fetch(`${tokenProxyBase}/`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /API Client Pro/);
});
