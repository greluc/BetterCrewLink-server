const offer = { type: 'offer', sdp: 'sample offer', connectionId: 'one' };
const answer = { type: 'answer', sdp: 'sample answer', connectionId: 'two' };
const candidate = {
	type: 'candidate',
	connectionId: 'three',
	candidate: { candidate: '', sdpMLineIndex: 0, sdpMid: 'audio' },
};
const next = { ...candidate, candidate: { ...candidate.candidate, sdpMLineIndex: 1 } };
const client = { playerId: 1, clientId: 11 };

function delivery(data, target = 'receiver', from = 'sender', identity = client) {
	return { [target]: [['signal', { from, client: identity, data }]] };
}

function signal(id, line, field, vector, alternative) {
	return { id, source: 'src/signaling.ts:' + line, operation: 'wire.signal', field, vector, alternative };
}

function configuration(relayPacketTimeMs) {
	const input = {
		forceRelayOnly: true,
		relayPacketTimeMs,
		iceServers: [{ urls: 'turn:relay.invalid:3478', username: 'fixture', credential: 'fixture' }],
	};
	return { input, expected: [['clientPeerConfig', structuredClone(input)]] };
}

export const cases = [
	signal(
		'S04-WIRE-01',
		111,
		'ClientEvents/signal',
		{ input: { target: 'receiver', data: offer }, expected: delivery(offer) },
		{ input: { target: 'other', data: offer }, expected: delivery(offer, 'other') }
	),
	signal(
		'S04-WIRE-02',
		119,
		'ServerEvents/signal',
		{ input: { sameRoom: true, data: answer }, expected: delivery(answer) },
		{ input: { sameRoom: false, data: answer }, expected: {} }
	),
	signal(
		'S04-WIRE-03',
		119,
		'IncomingSignal/from',
		{ input: { actor: 'sender', data: offer }, expected: delivery(offer) },
		{ input: { actor: 'alternate', data: offer }, expected: delivery(offer, 'receiver', 'alternate') }
	),
	signal(
		'S04-WIRE-04',
		116,
		'IncomingSignal/client',
		{ input: { update: 11, data: answer }, expected: delivery(answer) },
		{
			input: { update: 19, data: answer },
			expected: delivery(answer, 'receiver', 'sender', { playerId: 1, clientId: 19 }),
		}
	),
	signal(
		'S04-WIRE-05',
		119,
		'IncomingSignal/data',
		{ input: { data: candidate }, expected: delivery(candidate) },
		{ input: { data: next }, expected: delivery(next) }
	),
	{
		id: 'S03-WIRE-06',
		source: 'src/signaling.ts:32',
		operation: 'wire.config',
		field: 'ServerEvents/clientPeerConfig',
		vector: configuration(20),
		alternative: configuration(40),
	},
];
