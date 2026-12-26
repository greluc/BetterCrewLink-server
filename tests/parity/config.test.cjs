const assert = require('node:assert/strict');
const { test } = require('node:test');
const { server, rejectsStartup } = require('./lib/server.cjs');
const { session } = require('./lib/session.cjs');

const fallback = { forceRelayOnly: false, iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const credentials = { username: 'fixture', credential: 'synthetic' };

for (const [label, config, expected] of [
	['MISSING', null, fallback],
	['PARTIAL', 'forceRelayOnly: false\n', fallback],
	['EMPTY', 'iceServers: []\n', { forceRelayOnly: false, iceServers: [] }],
]) {
	test('S03-' + label + '-01 initial ICE configuration is explicit', async (t) => {
		const room = await session(t, await server(t, { config }), ['client'], expected);
		await room.finish();
	});
}

const endpoints = [
	{ urls: 'stun:127.0.0.1:1' },
	{ urls: ['turn:[::1]:65535?transport=udp', 'turn:127.0.0.1:3478?transport=tcp'], ...credentials },
	{ urls: 'turns:localhost:5349?transport=tcp', ...credentials },
];

for (const duration of [undefined, 20, 40]) {
	test('S03-PTIME-' + (duration ?? 'DEFAULT') + ' forced TURN preserves optional packet duration', async (t) => {
		const config = { forceRelayOnly: true, iceServers: endpoints };
		if (duration !== undefined) config.relayPacketTimeMs = duration;
		const room = await session(t, await server(t, { config }), ['A', 'B'], config);
		await room.finish();
	});
}

test('S03-REJECT-01 malformed YAML, policy conflicts and invalid ICE inputs fail before listening', async (t) => {
	const policy = /Invalid ICE servers or relay policy/;
	const packetTime = /relayPacketTimeMs requires forceRelayOnly and must be 20 or 40/;
	const invalid = [
		['iceServers: [', /Invalid peerConfig.yml syntax/],
		[{ forceRelayOnly: true, iceServers: [] }, /Relay-only mode requires TURN/],
		[{ forceRelayOnly: true, relayPacketTimeMs: 30, iceServers: endpoints }, packetTime],
		[{ relayPacketTimeMs: 40, iceServers: endpoints }, packetTime],
		[{ iceServers: [{ urls: 'stun:localhost:0' }] }, policy],
		[{ iceServers: [{ urls: 'turn:localhost:65536', ...credentials }] }, policy],
		[{ iceServers: [{ urls: 'turn:localhost:3478', username: 'fixture' }] }, policy],
		[{ iceServers: [{ urls: 'turns:localhost:5349?transport=udp', ...credentials }] }, policy],
	];
	for (const [config, expected] of invalid) await rejectsStartup(t, { config }, expected);
});

function relaySettings(overrides) {
	const { parsePeerConfig } = require('../../dist/peerConfig');
	const integratedRelay = {
		enabled: true, defaultUsername: credentials.username, defaultPassword: credentials.credential, ...overrides,
	};
	return parsePeerConfig(JSON.stringify({ iceServers: [], integratedRelay })).integratedRelay;
}

test('S03-LEVEL-01 relay logging defaults to INFO and accepts only the eight exact levels', () => {
	for (const enabled of [false, true]) {
		assert.equal(relaySettings({ enabled }).debugLevel, 'INFO');
		for (const debugLevel of ['OFF', 'FATAL', 'ERROR', 'WARN', 'INFO', 'DEBUG', 'TRACE', 'ALL']) {
			assert.equal(relaySettings({ enabled, debugLevel }).debugLevel, debugLevel);
		}
		for (const debugLevel of ['info', 'WARN ', 'NOTICE', '', null, 0, true, ['DEBUG']]) {
			assert.throws(() => relaySettings({ enabled, debugLevel }), { message: 'Invalid relay mode or log level' });
		}
	}
});

test('S03-ADDRESS-01 address settings pass through while one concrete IPv4 determines local routing', () => {
	const { canRouteLocally } = require('../../dist/localRelay');
	const defaults = relaySettings({});
	assert.deepStrictEqual(defaults.listeningIps, ['0.0.0.0']);
	assert.deepStrictEqual(defaults.relayIps, []);
	assert.equal(defaults.externalIps, null);
	assert.equal(canRouteLocally(defaults.relayIps, defaults.listeningIps), false);

	const listener = '127.0.0.1';
	const relay = '127.0.0.2';
	const publicIp = '192.0.2.10';
	const mapping = { [listener]: publicIp, [relay]: '192.0.2.11', default: '192.0.2.12' };
	for (const [options, local] of [
		[{ listeningIps: [listener] }, true],
		[{ listeningIps: [listener, relay], externalIps: mapping }, false],
		[{ relayIps: [relay], externalIps: publicIp }, true],
		[{ relayIps: [relay], listeningIps: [listener, relay], externalIps: mapping }, true],
		[{ relayIps: [], listeningIps: [listener], externalIps: null }, true],
		[{ relayIps: [listener, relay], listeningIps: [listener] }, false],
		[{ relayIps: ['0.0.0.0'], listeningIps: [listener] }, false],
		[{ relayIps: ['::1'] }, false],
		[{ relayIps: ['invalid'], listeningIps: [listener] }, false],
		[{ relayIps: relay, listeningIps: [listener] }, false],
		[{ relayIps: [relay], externalIps: 'invalid' }, true],
		[{ relayIps: [relay], externalIps: { [listener]: 42 } }, true],
		[{ relayIps: [relay], externalIps: [publicIp] }, true],
	]) {
		const parsed = relaySettings(options);
		for (const [name, value] of Object.entries(options)) assert.deepStrictEqual(parsed[name], value, name);
		assert.equal(canRouteLocally(parsed.relayIps, parsed.listeningIps), local, JSON.stringify(options));
	}
});
