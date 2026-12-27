const code = 'RIVER';
const listing = {
	title: 'Crew',
	host: 'Reed',
	current_players: 2,
	max_players: 3,
	mods: 'none',
	language: 'en',
	gameState: 0,
	isPublic: true,
	server: 'local',
};
const founder = { playerId: 1, clientId: 11 };
const guest = { playerId: 2, clientId: 12 };

function voice(number, line, operation, options, expected) {
	const input = { code, listing, founder, guest, hosted: true, ...options };
	return {
		id: 'S05-CLAIM-' + number,
		source: 'src/voiceLobby.ts:' + line,
		operation: 'VoiceLobby.' + operation,
		vector: { input, expected },
	};
}

const blocked = { host: false, allowed: false };
const member = { host: false, allowed: true };
const owner = { host: true, allowed: true };
const removed = ['lobbybrowser', 'remove_lobby', 0];
const claim = ['voice:RIVER', 'setHost', 12];
export const voices = [
	voice(
		'01',
		56,
		'claim',
		{ membership: 'absent' },
		{ before: blocked, after: blocked, size: 1, founderHost: true, visible: [0], events: [] }
	),
	voice(
		'02',
		57,
		'claim',
		{ membership: 'joined' },
		{ before: blocked, after: owner, size: 2, founderHost: false, visible: [], events: [removed, claim] }
	),
	voice(
		'03',
		74,
		'claim',
		{ membership: 'joined', hosted: false },
		{ before: member, after: owner, size: 2, founderHost: false, visible: [], events: [claim] }
	),
	voice(
		'04',
		56,
		'claim',
		{ membership: 'departed', hosted: false },
		{ before: blocked, after: blocked, size: 1, founderHost: false, visible: [], events: [] }
	),
	voice(
		'05',
		42,
		'join',
		{ founder: { playerId: 1 } },
		{
			before: blocked,
			after: blocked,
			size: 2,
			founderHost: true,
			visible: [0],
			events: [
				['B', 'setClients', { A: { playerId: 1 } }],
				['B', 'setHost', -1],
				['voice:RIVER', 'join', 'B', guest],
			],
		}
	),
	voice(
		'06',
		42,
		'join',
		{ founder: { playerId: 1, clientId: 0 } },
		{
			before: blocked,
			after: blocked,
			size: 2,
			founderHost: true,
			visible: [0],
			events: [
				['B', 'setClients', { A: { playerId: 1, clientId: 0 } }],
				['B', 'setHost', 0],
				['voice:RIVER', 'join', 'B', guest],
			],
		}
	),
];
const advert = {
	id: 0,
	title: 'Crew',
	host: 'Reed',
	current_players: 2,
	max_players: 3,
	mods: 'NONE',
	language: 'en',
	gameState: 0,
	isPublic: true,
	server: 'local',
	timeValid: true,
};
const fallback = { ...advert, title: 'ERROR' };
const unavailable = [1, 'Lobby unavailable or full'];
const absent = [1, 'Lobby not found :C'];
const accepted = (entry) => [0, 'RIVER', 'local', entry];
const posted = (entry) => ['lobbybrowser', 'update_lobby', entry];

function browse(number, line, options, events, visible, reply) {
	const input = { code, publications: [listing], remove: [], acknowledge: true, id: 0, ...options };
	const expected = { events, visible, replies: reply ? [reply] : [] };
	return {
		id: 'S06-BROWSE-' + number,
		source: 'src/lobbyDirectory.ts:' + line,
		operation: 'LobbyDirectory.join',
		vector: { input, expected },
	};
}

const full = { ...advert, current_players: 3 };
const running = { ...advert, gameState: 1 };
const hidden = { ...listing, isPublic: false };
const republished = { ...advert, id: 1 };
export const browsers = [
	browse('01', 49, { acknowledge: false }, [posted(advert)], [advert], null),
	browse('02', 75, { publications: [{ ...listing, title: null }] }, [posted(fallback)], [fallback], accepted(fallback)),
	browse('03', 69, { publications: [listing, null, 'invalid'] }, [posted(advert)], [advert], accepted(advert)),
	browse('04', 54, { publications: [{ ...listing, current_players: 3 }] }, [posted(full)], [full], unavailable),
	browse(
		'05',
		54,
		{ publications: [listing, { ...listing, gameState: 1 }] },
		[posted(advert), posted(running)],
		[running],
		unavailable
	),
	browse('06', 62, { remove: [code, code] }, [posted(advert), removed], [], absent),
	browse(
		'07',
		51,
		{ publications: [listing, hidden, listing] },
		[posted(advert), removed, posted(republished)],
		[republished],
		absent
	),
	browse(
		'08',
		55,
		{ publications: [listing, hidden, listing], id: 1 },
		[posted(advert), removed, posted(republished)],
		[republished],
		accepted(republished)
	),
];
