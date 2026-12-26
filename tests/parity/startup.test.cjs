const assert = require('node:assert/strict');
const { test } = require('node:test');
const { server, running, rejectsStartup } = require('./lib/server.cjs');
const { get, request, open, fence } = require('./lib/session.cjs');

test('S01-START-01 a configured listener exposes health and can reuse its port after exit', async (t) => {
	const listener = await running(t, { dotEnv: 'NAME=FromFile\nHTTPS=off\n', env: { NAME: 'FromEnvironment' } });
	const health = await get(listener.url, '/health');
	assert.ok(health.uptime > 0);
	assert.deepStrictEqual(health, {
		uptime: health.uptime, name: 'FromEnvironment', address: 'http://127.0.0.1',
		connectionCount: 0, lobbiesCount: 0,
	});
	const port = new URL(listener.url).port;
	await rejectsStartup(t, { env: { PORT: port } }, /EADDRINUSE/);
	await listener.stop();
	const same = await server(t, { dotEnv: 'NAME=FromFile\n', env: { PORT: port } });
	assert.equal(same, listener.url);
	assert.equal((await get(same, '/health')).name, 'FromFile');
});

test('S01-FLAGS-01 invalid HTTPS settings and missing TLS material reject startup', async (t) => {
	await rejectsStartup(t, { env: { HTTPS: 'invalid' } }, /HTTPS must be a boolean flag/);
	await rejectsStartup(t, { env: { HTTPS: 'yes' } }, /ENOENT.+privkey\.pem/);
});

test('S01-PROXY-01 forwarded address is effective only behind a configured local proxy', async (t) => {
	const forwarded = { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'crew.example:9443' };
	for (const [env, expected] of [[{}, 'http://127.0.0.1'], [{ TRUSTED_PROXIES: 'loopback' }, 'https://crew.example']]) {
		const url = await server(t, { env });
		const data = await get(url, '/health', forwarded);
		assert.equal(data.address, expected);
	}
});

test('S02-PAGES-01 actual HTML, static assets, cache policy and missing routes', async (t) => {
	const url = await server(t);
	const { socket } = await open(t, url);
	await fence(socket);
	const query = '?server=https%3A%2F%2Fcrew.example%3A9443%2F';
	const response = await request(url + '/' + query);
	assert.equal(response.status, 200);
	assert.match(response.headers.get('content-type'), /^text\/html/);
	assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
	assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
	assert.equal(response.headers.has('x-powered-by'), false);
	assert.ok(response.headers.get('content-security-policy').includes("frame-ancestors 'none'"));
	const html = await response.text();
	assert.ok(html.includes('currently 1 connected user'));
	assert.ok(html.includes('bettercrewlink://open?server=https%3A%2F%2Fcrew.example%3A9443'));
	for (const address of ['http://crew.example', 'https://crew.example:0', 'https://crew.example/x']) {
		const invalid = await request(url + '/?server=' + encodeURIComponent(address));
		assert.equal(invalid.status, 200);
		assert.ok(!(await invalid.text()).includes('bettercrewlink://open'));
	}
	const directory = await request(url + '/lobbies');
	assert.equal(directory.headers.get('cache-control'), 'no-store');
	assert.deepStrictEqual(await directory.json(), []);
	for (const file of ['styles', 'home', 'directory']) {
		const css = await request(url + '/public/' + file + '.css');
		assert.equal(css.status, 200);
		assert.match(css.headers.get('content-type'), /^text\/css/);
		assert.ok((await css.text()).length > 0);
	}
	const missing = await request(url + '/absent');
	assert.equal(missing.status, 404);
	await missing.text();
});
