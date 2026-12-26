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
