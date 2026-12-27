const offer = { type: 'offer', sdp: 'sample', connectionId: 'test' };
const overlay = { overlayState: { phase: 'meeting' }, localTalking: true, mod: 'NONE' };
const sender = { playerId: 1, clientId: 11 };
const before = { joined: false, destination: 'peer', data: offer };
const remote = { joined: true, destination: 'display', data: { ...overlay, unused: 'ignored' } };
function delivery(number, line, input, data) {
	const events = data ? { receiver: [['signal', { data, from: 'sender', client: sender }]] } : {};
	const expected = { events, lobbies: input.destination === 'display' && input.present ? 2 : 1 };
	return example('S04-ARRIVAL-' + number, line, 'voice.delivery', input, expected);
}
function example(id, line, operation, input, expected) {
	return { id, source: 'src/signaling.ts:' + line, operation, vector: { input, expected } };
}
const listing = {
	title: 'Crew',
	host: 'One',
	current_players: 2,
	max_players: 15,
	language: 'en',
	mods: 'NONE',
	server: 'local',
	isPublic: true,
	gameState: 0,
};
const advert = { ...listing, id: 0, mobileHost: false, stateTime: 'published' };
function publish(number, host, claim, listed) {
	const events = {};
	if (host === false) events.receiver = [['setHost', 11]];
	events.watcher = [['update_lobby', advert]];
	const after = claim ? { sender: [['setHost', 22]], watcher: [['remove_lobby', 0]] } : {};
	return example(
		'S05-PUBLISH-' + number,
		104,
		'voice.publication',
		{ host, claim, listing },
		{ events, after, listings: listed ? [advert] : [] }
	);
}
function identity(number, event, clientId, connected) {
	return example(
		'S04-CLIENTID-' + number,
		event === 'join' ? 70 : 86,
		'voice.identity',
		{ event, clientId },
		{
			connected,
			lobbies: connected ? 1 : 0,
			events: [
				...(event === 'id' || connected ? [['setClients', {}]] : []),
				...(connected ? [] : [['disconnect', 'io server disconnect']]),
			],
		}
	);
}

export const cases = [
	identity('01', 'join', 11, true),
	identity('02', 'join', 1.5, false),
	identity('03', 'id', 13, true),
	identity('04', 'id', null, false),
	example(
		'S07-ASSIGN-01',
		30,
		'voice.config',
		{ relay: false },
		{ config: { forceRelayOnly: false, iceServers: [] }, acquired: 0, released: 0 }
	),
	example(
		'S07-ASSIGN-02',
		35,
		'voice.config',
		{ relay: true },
		{ config: { forceRelayOnly: false, iceServers: [{ urls: 'turn:relay.invalid:3478' }] }, acquired: 1, released: 1 }
	),
	delivery('01', 117, before),
	delivery('02', 118, { ...before, joined: true }, offer),
	delivery('03', 112, { ...before, joined: true, data: null }),
	delivery('04', 124, { ...remote, present: false }),
	delivery('05', 124, { ...remote, present: true }, overlay),
	delivery('06', 121, { ...remote, present: true, data: { localTalking: false } }),
	delivery('07', 76, { ...before, joined: true, previous: 'PREV01' }, offer),
	publish('01', false, false, true),
	publish('02', false, true, false),
	publish('03', true, true, false),
];
