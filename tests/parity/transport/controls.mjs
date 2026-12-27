import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkRoom, compareRoute, expectedRoom } from './contracts.mjs';

test('reject delivery to the wrong room and changes to either listing', () => {
	for (const move of [true, false])
		for (const disconnect of [true, false]) {
			const options = { move, disconnect };
			const expected = expectedRoom(options);
			checkRoom(options, structuredClone(expected));
			for (const mutate of [
				(s) => s.entries.pop(),
				(s) => (s.late.W = [['remove_lobby', 2]]),
				(s) => s.connected++,
				(s) => s.rooms--,
				(s) => (s.change.A[0][1] = -1),
				(s) => (s.firstRoom.Y = s.firstRoom.C),
				(s) => (s.otherRoom.C = s.otherRoom.Y),
				(s) => (s.trailing.B = [['setHost', -1]]),
				(s) => (s.late = {}),
				(s) => (s.switched = move ? null : {}),
			]) {
				const altered = structuredClone(expected);
				mutate(altered);
				assert.throws(() => checkRoom(options, altered), assert.AssertionError);
			}
		}
});
const plain = {
	scheme: 'http',
	encrypted: false,
	path: '/lobbies',
	status: 200,
	bytes: 2,
	digest: 'a'.repeat(64),
	canonical: 'a'.repeat(64),
	headers: {
		'content-type': 'application/json',
		'content-length': '2',
		'cache-control': 'no-store',
		'content-security-policy': "frame-ancestors 'none'",
		'referrer-policy': 'no-referrer',
		'x-content-type-options': 'nosniff',
	},
};
const secure = { ...plain, scheme: 'https', encrypted: true };

test('reject mismatched headers, routes, status and payload', () => {
	compareRoute(plain, secure);
	for (const patch of [
		{ status: 204 },
		{ bytes: 1 },
		{ canonical: 'b'.repeat(64) },
		{ scheme: 'http' },
		{ encrypted: false },
		{ path: '/health' },
	]) {
		assert.throws(() => compareRoute(plain, { ...secure, ...patch }), assert.AssertionError);
	}
	for (const key of Object.keys(plain.headers)) {
		assert.throws(
			() => compareRoute(plain, { ...secure, headers: { ...plain.headers, [key]: 'wrong' } }),
			assert.AssertionError
		);
	}
});
test('distinguish the missing page policy from the application policy', () => {
	const missing = (row) => ({
		...row,
		path: '/absent',
		status: 404,
		headers: { ...row.headers, 'content-security-policy': "default-src 'none'", 'content-type': 'text/html' },
	});
	compareRoute(missing(plain), missing(secure));
	assert.throws(
		() =>
			compareRoute(missing(plain), {
				...missing(secure),
				headers: { ...missing(secure).headers, 'content-security-policy': "frame-ancestors 'none'" },
			}),
		assert.AssertionError
	);
});
