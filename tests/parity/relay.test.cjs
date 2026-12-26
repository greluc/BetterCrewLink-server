const assert = require('node:assert/strict');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const { server, running, rejectsStartup } = require('./lib/server.cjs');
const { get, open, fence, ack, responseDeadline } = require('./lib/session.cjs');
const { bind, ports, pool } = require('./lib/relay.cjs');

async function assigned(t, url, port) {
	const { socket, events } = await open(t, url);
	await fence(socket);
	assert.deepStrictEqual(events.splice(0), [['clientPeerConfig', {
		forceRelayOnly: true,
		iceServers: [{
			urls: 'turn:127.0.0.1:' + port + '?transport=udp', username: 'fixture', credential: 'synthetic',
		}],
	}]]);
	return { socket, events };
}

test('S07-LEASE-01 probes, room changes and disconnects preserve listener balancing', async (t) => {
	const [first, second] = await ports(t, 2);
	const config = pool([first, second]);
	const { url, stop } = await running(t, { config });
	const probe = await open(t, url, { auth: { capabilitiesOnly: true } });
	await ack(probe.socket, 'voice_capabilities');
	const a = await assigned(t, url, first);
	const b = await assigned(t, url, second);
	await assigned(t, url, first);
	a.socket.emit('join', 'BEFORE', 1, 21);
	a.socket.emit('join', 'AFTER', 1, 21);
	await fence(a.socket);
	assert.deepStrictEqual(a.events, [['setClients', {}], ['setClients', {}]]);
	await assigned(t, url, second);
	b.socket.close();
	const deadline = AbortSignal.timeout(responseDeadline);
	while ((await get(url, '/health')).connectionCount !== 4) {
		await delay(10, undefined, { signal: deadline });
	}
	await assigned(t, url, second);
	assert.deepStrictEqual(probe.events, []);
	await stop();
	await bind(t, first);
	await bind(t, second);
});

test('S07-BIND-01 partial listener startup leaves all ports reusable', async (t) => {
	const held = await bind(t);
	const [first] = await ports(t, 1);
	const second = held.address().port;
	assert.notEqual(first, second);
	const config = pool([first, second]);
	await rejectsStartup(t, { config }, /EADDRINUSE/);
	await new Promise((resolve) => held.close(resolve));
	const url = await server(t, { config });
	await assigned(t, url, first);
	await assigned(t, url, second);
});

test('S07-POLICY-01 invalid listener plans and a missing hostname reject startup', async (t) => {
	const [first, second] = await ports(t, 2);
	const invalid = /TURN listener ports must be unique/;
	await rejectsStartup(t, { config: pool([first, first]) }, invalid);
	const config = pool([first, second]);
	config.integratedRelay.maxPort = config.integratedRelay.minPort;
	await rejectsStartup(t, { config }, invalid);
	await rejectsStartup(t, { config: pool([first]), env: { HOSTNAME: '' } }, /must set the HOSTNAME/);
});
