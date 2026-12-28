const relay = {
	forceRelayOnly: true,
	iceServers: [{ urls: 'turn:127.0.0.1:3478', username: 'fixture', credential: 'fixture' }],
};
const profiles = [
	{ forceRelayOnly: false, iceServers: [] },
	relay,
	...[20, 40].map((relayPacketTimeMs) => ({ ...relay, relayPacketTimeMs })),
];
const changes = [
	[null, false],
	[['ALPHA', 12], true],
	[['BRAVO', 12], false],
	[['ALPHA', 13], false],
	[['BRAVO', 13], false],
];
const frames = {
	offer: { type: 'offer', sdp: 'sample offer', connectionId: 'pending' },
	answer: { type: 'answer', sdp: 'sample answer', connectionId: 'pending' },
	candidate: {
		type: 'candidate',
		connectionId: 'pending',
		candidate: { candidate: '', sdpMLineIndex: 0, sdpMid: 'audio' },
	},
	control: { type: 'offer', sdp: 'current offer', connectionId: 'active' },
};
const client = (playerId) => ({ playerId, clientId: playerId + 10 });
const signal = (to, from, player, data) => [to, 'signal', { data, from, client: client(player) }];
const activity = (peer, from, activity) => [peer, 'VAD', { activity, client: client(4), socketId: from }];
function expectation({ config, move, cut }, changed) {
	const peers = move ? ['F', 'G', 'H', 'J'] : ['A', 'B', 'C', 'E'];
	const sender = cut === 'disconnect' ? 'D2' : 'D';
	const host = changed ? 12 : 11;
	const roster = Object.fromEntries(peers.map((peer, i) => [peer, client([1, 2, 3, 5][i])]));
	const initial = ['A', 'F'];
	const listed = changed ? ['F'] : initial;
	const current = changed ? ['B', 'F'] : initial;
	return {
		configurations: [...'ABCDEFGHIJ', ...(sender === 'D' ? [] : ['D2'])].map((alias) => [alias, config]),
		sizes: [
			[5, 5],
			[5, 5],
		],
		hosts: [initial, listed, listed, current],
		before: [],
		initialHosts: [...'BCDEGHIJ'].map((peer) => [peer, 'setHost', 11]),
		offered: [signal('D', 'A', 1, frames.offer)],
		claim: changed ? [...'ACDE'].map((peer) => [peer, 'setHost', 12]) : [],
		outside: [],
		swapped: move ? [['I', 'setHost', host]] : [],
		rejoined: [
			[sender, 'setClients', roster],
			[sender, 'setHost', move ? 11 : host],
		],
		late: move ? [] : [signal('A', sender, 4, frames.answer), signal('A', sender, 4, frames.candidate)],
		current: [signal(peers[0], sender, 4, frames.control)],
		activity: peers.flatMap((peer) => [activity(peer, sender, true), activity(peer, sender, false)]),
		remaining: [0, 0, 0],
	};
}
export const cases = [];
for (const config of profiles)
	for (const [claim, changed] of changes)
		for (const move of [false, true])
			for (const cut of ['leave', 'disconnect']) {
				const input = { config, claim, move, cut, frames };
				const id = 'ref233/I01-HANDOFF-' + String(cases.length + 1).padStart(2, '0');
				cases.push({ id, operation: 'rooms.handoff', input, expected: expectation(input, changed) });
			}
export const requests = cases.map(({ id, operation, input }) => ({ id, operation, input }));
export const answers = cases.map(({ id, expected }) => ({ id, output: expected }));
