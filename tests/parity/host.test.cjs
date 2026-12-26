const assert = require('node:assert/strict');
const { test } = require('node:test');
const { cleanTarget } = require('./lib/server.cjs');
const { session } = require('./lib/session.cjs');

const main = 'ALPHA1';
const other = 'BRAVO2';
const b = { playerId: 2, clientId: 12 };
const c = { playerId: 3, clientId: 13 };

function expectDeparture(actual, expected) {
	assert.deepStrictEqual(actual, expected);
}

test('S05-HOST-01 host departure removes the advert and resets just its own room', async (t) => {
	const url = await cleanTarget(t);
	const room = await session(t, url, ['A', 'B', 'C', 'D', 'E', 'F']);
	const { A, B, C, E, F } = room.ids;
	const a = { playerId: 1, clientId: 11 };
	await room.step('D', ['lobbybrowser', true], { D: [['new_lobbies', []]] });
	await room.step('A', ['join', main, 1, 11, true], { A: [['setClients', {}]] });
	await room.step('B', ['join', main, 2, 12], {
		A: [['join', B, b]],
		B: [['setClients', { [A]: a }], ['setHost', 11]],
	});
	await room.step('C', ['join', main, 3, 13], {
		A: [['join', C, c]],
		B: [['join', C, c]],
		C: [['setClients', { [A]: a, [B]: b }], ['setHost', 11]],
	});
	await room.step('E', ['join', other, 1, 11, true], { E: [['setClients', {}]] });
	await room.step('F', ['join', other, 2, 12], {
		E: [['join', F, b]],
		F: [['setClients', { [E]: a }], ['setHost', 11]],
	});

	const listing = {
		title: 'Crew', host: 'Test', server: 'local', language: 'en', mods: 'NONE',
		isPublic: true, current_players: 3, max_players: 15, gameState: 0,
	};
	const published = await room.observe('A', ['lobby', main, listing]);
	const [advert] = await room.list();
	assert.ok(Number.isSafeInteger(advert.stateTime) && advert.stateTime > 0);
	assert.deepStrictEqual(advert, { ...listing, id: 0, mobileHost: false, stateTime: advert.stateTime });
	assert.deepStrictEqual(published, { D: [['update_lobby', advert]] });
	assert.deepStrictEqual(await room.list(), [advert]);
	await room.counts(6, 2);

	const after = { events: await room.observe('A', ['leave']), listings: await room.list() };
	const expected = {
		events: {
			B: [['setHost', -1], ['setClients', { [C]: c }]],
			C: [['setHost', -1], ['setClients', { [B]: b }]],
			D: [['remove_lobby', 0]],
		},
		listings: [],
	};
	expectDeparture(after, expected);
	assert.throws(() => expectDeparture({ ...after, listings: [advert] }, expected), assert.AssertionError);
	const leaked = { ...after.events, F: [['setHost', -1]] };
	assert.throws(() => expectDeparture({ ...after, events: leaked }, expected), assert.AssertionError);

	await room.step('A', ['leave'], {});
	await room.step('B', ['setHost', other, 12], {});
	await room.step('B', ['setHost', main, 13], {});
	await room.step('B', ['setHost', main, 12], { C: [['setHost', 12]] });
	await room.step('F', ['VAD', true], { E: [['VAD', { activity: true, client: b, socketId: F }]] });
	await room.counts(6, 2);
	await room.finish();
});
