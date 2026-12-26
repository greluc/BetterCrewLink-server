const assert = require('node:assert/strict');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const { server } = require('./lib/server.cjs');
const { session } = require('./lib/session.cjs');

const code = 'LIST';
const request = {
	isPublic2: true, host: 'Crew', title: 'Expedition', language: 'en', mods: 'none',
	current_players: 3, max_players: 15, gameState: 0, server: 'local',
};
const original = {
	id: 0, isPublic: true, host: 'Crew', title: 'Expedition', language: 'en', mods: 'NONE',
	current_players: 3, max_players: 15, gameState: 0, server: 'local', mobileHost: false,
};

async function directory(t) {
	const room = await session(t, await server(t), ['host', 'peer', 'watcher']);
	const { host, peer } = room.ids;
	await room.step('watcher', ['lobbybrowser', true], { watcher: [['new_lobbies', []]] });
	await room.step('host', ['join', code, 1, 21, true], { host: [['setClients', {}]] });
	await room.step('peer', ['join', code, 2, 22], {
		host: [['join', peer, { playerId: 2, clientId: 22 }]],
		peer: [['setClients', { [host]: { playerId: 1, clientId: 21 } }], ['setHost', 21]],
	});
	return room;
}

async function publish(room, input, expected, subscriber = 'watcher') {
	const events = await room.observe('host', ['lobby', code, input]);
	const rows = await room.list();
	assert.equal(rows.length, 1);
	const { stateTime } = rows[0];
	assert.ok(Number.isSafeInteger(stateTime) && stateTime > 0);
	const listing = { ...expected, stateTime };
	assert.deepStrictEqual(rows, [listing]);
	assert.deepStrictEqual(events, { [subscriber]: [['update_lobby', listing]] });
	return listing;
}

test('S06-LIST-01 host publication, subscription changes, withdrawal and immutable old IDs', async (t) => {
	const room = await directory(t);
	await room.step('peer', ['lobby', code, request], {});
	assert.deepStrictEqual(await room.list(), []);
	const first = await publish(room, request, original);
	await room.step('peer', ['remove_lobby', code], {});
	await room.step('peer', ['lobbybrowser', true], { peer: [['new_lobbies', [first]]] });
	await room.step('watcher', ['lobbybrowser', false], {});
	await room.step('host', ['remove_lobby', 'WRONG'], {});
	assert.deepStrictEqual(await room.list(), [first]);
	await room.step('host', ['lobby', code, { ...request, isPublic2: false }], { peer: [['remove_lobby', 0]] });
	assert.deepStrictEqual(await room.list(), []);
	const next = await publish(room, { ...request, isPublic: true, isPublic2: false }, { ...original, id: 1 }, 'peer');
	assert.deepStrictEqual(await room.reply('peer', 'join_lobby', 0), [1, 'Lobby not found :C']);
	assert.deepStrictEqual(await room.reply('peer', 'join_lobby', 1), [0, code, 'local', next]);
	await room.step('host', ['remove_lobby', code], { peer: [['remove_lobby', 1]] });
	assert.deepStrictEqual(await room.list(), []);
	await room.counts(3, 1);
	await room.finish();
});

test('S06-BOUNDS-01 text and count limits retain exact multi-argument join responses', async (t) => {
	const room = await directory(t);
	const clipped = {
		...request,
		title: '123456789012345678🚀Z', host: 'abcdefghijk', language: 'de-DE-x',
		mods: 'abcdefghijklmnopqrstu', server: 's'.repeat(256), current_players: 2.5, max_players: -1,
	};
	const listing = await publish(room, clipped, {
		...original,
		title: '123456789012345678🚀', host: 'abcdefghij', language: 'de-DE',
		mods: 'ABCDEFGHIJKLMNOPQRST', server: 's'.repeat(255), current_players: 0, max_players: 0,
	});
	assert.deepStrictEqual(await room.reply('watcher', 'join_lobby', 0), [0, code, 's'.repeat(255), listing]);
	const full = await publish(room, { ...request, current_players: 15 }, { ...original, current_players: 15 });
	assert.equal(full.stateTime, listing.stateTime);
	const blocked = [1, 'Lobby unavailable or full'];
	assert.deepStrictEqual(await room.reply('watcher', 'join_lobby', 0), blocked);
	await delay(10);
	const playing = await publish(room, { ...request, gameState: 1 }, { ...original, gameState: 1 });
	assert.ok(playing.stateTime > full.stateTime);
	assert.deepStrictEqual(await room.reply('watcher', 'join_lobby', 0), blocked);
	const meeting = await publish(room, { ...request, gameState: 2 }, { ...original, gameState: 2 });
	assert.equal(meeting.stateTime, playing.stateTime);
	await delay(10);
	const returned = await publish(room, request, original);
	assert.ok(returned.stateTime > meeting.stateTime);
	assert.deepStrictEqual(await room.reply('watcher', 'join_lobby', 0), [0, code, 'local', returned]);
	await room.finish();
});
