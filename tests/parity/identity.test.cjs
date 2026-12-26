const assert = require('node:assert/strict');
const { test } = require('node:test');
const { server } = require('./lib/server.cjs');
const { session } = require('./lib/session.cjs');

test('S05-ID-01 changing identities, rejoining and moving rooms update the right rosters', async (t) => {
	const url = await server(t);
	const room = await session(t, url, ['A', 'B']);
	const { A, B } = room.ids;
	const a = { playerId: 1, clientId: 21 };
	const b = { playerId: 2, clientId: 22 };
	const changed = { playerId: 4, clientId: 24 };
	await room.step('A', ['id', 3, 23], {});
	await room.step('A', ['join', 'SAME', 1, 21], { A: [['setClients', {}]] });
	await room.step('B', ['join', 'SAME', 2, 22], {
		A: [['join', B, b]], B: [['setClients', { [A]: a }]],
	});
	await room.step('B', ['setHost', 'SAME', 22], { A: [['setHost', 22]] });
	await room.step('B', ['id', 2, 22], {});
	await room.step('B', ['id', 4, 24], { A: [['setClient', B, changed], ['setHost', 24]] });
	await room.step('B', ['join', 'SAME', 4, 24], { B: [['setClients', { [A]: a }], ['setHost', 24]] });
	await room.step('A', ['join', 'SAME', 5, 25], {
		B: [['setClient', A, { playerId: 5, clientId: 25 }]],
		A: [['setClients', { [B]: changed }], ['setHost', 24]],
	});
	await room.step('B', ['join', 'ELSE', 2, 22], {
		A: [['setHost', -1], ['setClients', {}]], B: [['setClients', {}]],
	});
	await room.counts(2, 2);
	await room.step('A', ['leave'], {});
	await room.counts(2, 1);
	await room.step('B', ['leave'], {});
	await room.counts(2, 0);
	assert.deepStrictEqual(await room.list(), []);
	await room.finish();
});

test('S04-DISCONNECT-01 a returning socket gets fresh identity and no stale offer', async (t) => {
	const url = await server(t);
	const room = await session(t, url, ['A', 'B']);
	const { A, B } = room.ids;
	const a = { playerId: 1, clientId: 21 };
	const b = { playerId: 2, clientId: 22 };
	await room.step('A', ['join', 'SAME', 1, 21, true], { A: [['setClients', {}]] });
	await room.step('B', ['join', 'SAME', 2, 22], {
		A: [['join', B, b]], B: [['setClients', { [A]: a }], ['setHost', 21]],
	});
	await room.disconnect('A', { B: [['setHost', -1], ['setClients', {}]] });
	await room.counts(1, 1);
	await room.reconnect('A');
	const next = room.ids.A;
	assert.notEqual(next, A);
	await room.step('A', ['join', 'SAME', 1, 21, true], {
		A: [['setClients', { [B]: b }]], B: [['setHost', 21], ['join', next, a]],
	});
	const data = { type: 'offer', sdp: 'fresh' };
	await room.step('B', ['signal', { to: A, data }], {});
	await room.step('B', ['signal', { to: next, data }], {
		A: [['signal', { from: B, data, client: b }]],
	});
	await room.counts(2, 1);
	await room.finish();
});
