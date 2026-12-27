import assert from 'node:assert/strict';
export const paths = [
	'/health',
	'/lobbies',
	'/',
	'/?server=https%3A%2F%2Fcrew.example%3A9443%2F',
	'/public/styles.css',
	'/public/home.css',
	'/public/directory.css',
	'/absent',
];

const volatileHeaders = new Set(['date', 'last-modified', 'etag', 'content-length']);
function headers(row, scheme) {
	assert.equal(row.scheme, scheme);
	assert.equal(row.encrypted, scheme === 'https');
	assert.equal(row.status, row.path === '/absent' ? 404 : 200);
	const h = row.headers;
	assert.equal(h['x-content-type-options'], 'nosniff');
	assert.equal(h['referrer-policy'], 'no-referrer');
	assert.equal(h['x-powered-by'], undefined);
	if (row.status === 404) assert.equal(h['content-security-policy'], "default-src 'none'");
	else assert.ok(h['content-security-policy'].includes("frame-ancestors 'none'"));
	const type = row.path.startsWith('/public/')
		? 'text/css'
		: ['/lobbies', '/health'].includes(row.path)
			? 'application/json'
			: 'text/html';
	assert.equal(h['content-type'].split(';')[0], type);
	if (row.path === '/lobbies') assert.equal(h['cache-control'], 'no-store');
	assert.equal(Number(h['content-length']), row.bytes);
	assert.match(row.digest, /^[0-9a-f]{64}$/);
	assert.match(row.canonical, /^[0-9a-f]{64}$/);
	return Object.fromEntries(Object.entries(h).filter(([key]) => !volatileHeaders.has(key)));
}

export function compareRoute(plain, secure) {
	assert.equal(plain.path, secure.path);
	assert.deepEqual(Object.keys(plain.headers).sort(), Object.keys(secure.headers).sort());
	assert.deepEqual(headers(plain, 'http'), headers(secure, 'https'));
	if (plain.path === '/') assert.deepEqual([plain.link, secure.link], ['none', 'self']);
	else assert.equal(plain.canonical, secure.canonical, plain.path);
	if (plain.path.startsWith('/?')) assert.deepEqual([plain.link, secure.link], ['custom', 'custom']);
}

export const players = {
	A: { playerId: 1, clientId: 11 },
	B: { playerId: 2, clientId: 12 },
	C: { playerId: 3, clientId: 13 },
	X: { playerId: 1, clientId: 11 },
	Y: { playerId: 2, clientId: 12 },
};
const roster = (name) => [['setClients', { [name]: players[name] }]];
const voice = (name) => [['VAD', { activity: true, client: players[name], socketId: name }]];
export function expectedRoom({ move, disconnect }) {
	const primary = { B: roster('C'), C: roster('B') };
	const other = { X: roster('Y'), Y: roster('X') };
	const joined = { playerId: 4, clientId: 14 };
	return {
		change: { A: [['setHost', 12]], C: [['setHost', 12]], W: [['remove_lobby', 0]] },
		switched: move
			? {
					...primary,
					A: [
						['setClients', { X: players.X, Y: players.Y }],
						['setHost', 11],
					],
					X: [['join', 'A', joined]],
					Y: [['join', 'A', joined]],
				}
			: null,
		late: move ? other : primary,
		repeat: disconnect ? null : {},
		firstRoom: { C: voice('B') },
		otherRoom: { Y: voice('X') },
		entries: [
			[1, 'Other'],
			[2, 'New'],
		],
		connected: disconnect ? 5 : 6,
		rooms: 2,
		trailing: {},
	};
}

export function checkRoom(options, actual) {
	assert.deepEqual(actual, expectedRoom(options));
}
