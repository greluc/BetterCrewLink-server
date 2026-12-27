const host = { playerId: 1, clientId: 11 };
const guest = { playerId: 2, clientId: 22 };
const remote = { playerId: 3, clientId: 33 };
const mate = { playerId: 4, clientId: 44 };
const joined = ['join', 'guest', guest];
const welcome = [
	['setClients', { host }],
	['setHost', 11],
];
const active = { host: [joined], guest: welcome };
const both = { host: [['setHost', 22]], remote: [['remove_lobby', 0]] };
const listing = {
	title: 'Board',
	host: 'North',
	current_players: 2,
	max_players: 8,
	language: 'en',
	mods: 'NONE',
	server: 'local',
	isPublic: true,
	gameState: 0,
};
const published = { ...listing, id: 0, mobileHost: false, stateTime: 'published' };
function activity(flag) {
	return { host: [['VAD', { activity: flag, client: guest, socketId: 'guest' }]] };
}
function example(id, source, field, action, input, expected, alternative, output) {
	return {
		id,
		source: 'src/' + source,
		field,
		operation: 'room.' + action,
		vector: { input, expected },
		alternative: { input: alternative, expected: output },
	};
}
export const cases = [
	example(
		'S04-ROOM-01',
		'signaling.ts:68',
		'ClientEvents/join',
		'join',
		{ target: 'ACTIVE' },
		active,
		{ target: 'REMOTE' },
		{
			remote: [joined],
			guest: [
				['setClients', { remote }],
				['setHost', 33],
			],
		}
	),
	example(
		'S04-ROOM-02',
		'signaling.ts:93',
		'ClientEvents/leave',
		'leave',
		{ actor: 'host' },
		{
			guest: [
				['setHost', -1],
				['setClients', {}],
			],
		},
		{ actor: 'guest' },
		{ host: [['setClients', {}]] }
	),
	example(
		'S04-ROOM-03',
		'signaling.ts:85',
		'ClientEvents/id',
		'id',
		{ actor: 'host', playerId: 1, clientId: 15 },
		{
			guest: [
				['setClient', 'host', { playerId: 1, clientId: 15 }],
				['setHost', 15],
			],
		},
		{ actor: 'host', playerId: 1, clientId: 11 },
		{}
	),
	example(
		'S04-ROOM-04',
		'signaling.ts:96',
		'ClientEvents/VAD',
		'vad',
		{ activity: true },
		activity(true),
		{ activity: false },
		activity(false)
	),
	example(
		'S05-ROOM-05',
		'signaling.ts:89',
		'ClientEvents/setHost',
		'claim',
		{ listing, target: 'ACTIVE' },
		both,
		{ listing, target: 'REMOTE' },
		{}
	),
	example(
		'S05-ROOM-06',
		'signaling.ts:102',
		'ClientEvents/lobby',
		'publish',
		{ listing, isPublic: true },
		{ remote: [['update_lobby', published]] },
		{ listing, isPublic: false },
		{ remote: [['remove_lobby', 0]] }
	),
	example(
		'S06-ROOM-07',
		'lobbyDirectory.ts:47',
		'ClientEvents/join_lobby',
		'lookup',
		{ listing, id: 0 },
		[0, 'ACTIVE', 'local', published],
		{ listing, id: 1 },
		[1, 'Lobby not found :C']
	),
	example(
		'S04-ROOM-08',
		'voiceLobby.ts:40',
		'ServerEvents/setClients',
		'join',
		{ target: 'ACTIVE', mateRoom: 'ACTIVE' },
		{
			host: [joined],
			mate: [joined],
			guest: [
				['setClients', { host, mate }],
				['setHost', 11],
			],
		},
		{ target: 'ACTIVE', mateRoom: 'REMOTE' },
		active
	),
	example(
		'S04-ROOM-09',
		'voiceLobby.ts:50',
		'ServerEvents/setClient',
		'id',
		{ actor: 'guest', playerId: 5, clientId: 22 },
		{ host: [['setClient', 'guest', { playerId: 5, clientId: 22 }]] },
		{ actor: 'guest', playerId: 6, clientId: 22 },
		{ host: [['setClient', 'guest', { playerId: 6, clientId: 22 }]] }
	),
	example(
		'S04-ROOM-10',
		'voiceLobby.ts:43',
		'ServerEvents/join',
		'join',
		{ target: 'ACTIVE', repeat: false },
		active,
		{ target: 'ACTIVE', repeat: true },
		{ guest: welcome }
	),
];
