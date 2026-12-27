const assert = require('node:assert/strict');
const { test } = require('node:test');
const { launch, loopback } = require('./lib/server.cjs');
const { certificate, read } = require('./lib/tls.cjs');

test('S02-TLS-01 TLS listener serves its own origin, directory, entry point and stylesheet', async (t) => {
	let ca;
	const { address, diagnostic } = await launch(t, {
		env: { HTTPS: 'on', NAME: 'Reference' },
		prepare: async (dir) => { ca = await certificate(dir); },
	});
	assert.ok(address, diagnostic);
	assert.equal(address.address, loopback);
	const origin = 'https://' + loopback + ':' + address.port;
	const status = JSON.parse(await read(origin + '/health', ca));
	assert.equal(status.address, 'https://' + loopback);
	assert.equal(status.name, 'Reference');
	assert.deepStrictEqual(JSON.parse(await read(origin + '/lobbies', ca)), []);
	const homepage = await read(origin + '/', ca);
	assert.ok(homepage.includes('bettercrewlink://open?server=' + encodeURIComponent(origin)));
	assert.ok((await read(origin + '/public/home.css', ca)).length > 0);
});
