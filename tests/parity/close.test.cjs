const assert = require('node:assert/strict');
const { test } = require('node:test');
const { running } = require('./lib/server.cjs');
const { bind, ports, pool } = require('./lib/relay.cjs');
const { endpoint } = require('./lib/turn.cjs');

test('S07-CLOSE-01 HTTP close permits natural process exit and reuse of the relay and allocation ports', async (t) => {
	const [listener, slot] = await ports(t, 2);
	const config = pool([listener]);
	config.integratedRelay.minPort = slot;
	config.integratedRelay.maxPort = slot;
	const { gracefulClose } = await running(t, { config });
	const client = await endpoint(t, listener);
	assert.equal((await client.allocate()).port, slot);
	assert.deepStrictEqual(await gracefulClose(), [0, null]);
	await bind(t, listener);
	await bind(t, slot);
});
