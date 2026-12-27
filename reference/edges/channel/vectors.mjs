const first = [0x4001];
const both = [...first, 0x4002];
const left = 4101;
const right = 4102;
function lifetime(n, input, channels, released, final) {
	const expected = {
		accepted: input.renewMs === null ? 2 : 3,
		bound:
			input.local === false
				? []
				: [
						[4100, left],
						[4100, right],
					],
		channels,
		released,
		final,
	};
	return {
		id: 'S09-LIFETIME-0' + n,
		source: 'src/turnChannels.ts:' + (input.close ? 28 : 60),
		operation: 'channel.timeline',
		vector: { input, expected },
	};
}

const linked = [
	[1, 2, 3, 4, 5, 6, 7],
	[0, 2, 3, 4, 5, 6, 7],
	[0, 1, 3, 4, 5, 6, 7],
	[0, 1, 2, 4, 5, 6, 7],
	[0, 1, 2, 3, 5, 6, 7],
	[0, 1, 2, 3, 4, 6, 7],
	[0, 1, 2, 3, 4, 5, 7],
	[0, 1, 2, 3, 4, 5, 6],
];
function workers(n, count, expected) {
	return {
		id: 'S10-TOPOLOGY-0' + n,
		source: 'src/localRelay.ts:28',
		operation: 'routes.workers',
		vector: { input: { count }, expected },
	};
}
function replacement(n, releasePrior, accepted, deliveries, linked = true) {
	return {
		id: 'S10-REPLACE-0' + n,
		source: 'src/localRelay.ts:76',
		operation: 'routes.replace',
		vector: {
			input: { releasePrior, linked },
			expected: { accepted, deliveries, advertised: linked ? [1, 2, null] : [] },
		},
	};
}
const original = { renewMs: null, close: false };
const renewed = { renewMs: 240_000, close: false };
export const cases = [
	lifetime(1, { ...original, atMs: 599_999 }, both, [], [left, right]),
	lifetime(2, { ...original, atMs: 600_000 }, [], [left, right], [left, right]),
	lifetime(3, { ...renewed, atMs: 600_000 }, first, [right], [right, left]),
	lifetime(4, { ...renewed, atMs: 839_999 }, first, [right], [right, left]),
	lifetime(5, { ...renewed, atMs: 840_000 }, [], [right, left], [right, left]),
	lifetime(6, { ...renewed, atMs: 300_000, close: true }, both, [left, right], [left, right]),
	lifetime(7, { ...renewed, atMs: 600_000, close: true }, first, [right, left], [right, left]),
	lifetime(8, { ...original, local: false, atMs: 600000 }, [], [], []),
	lifetime(9, { ...original, local: false, atMs: 300000, close: true }, both, [], []),
	replacement(3, true, [true, true, false], ['primary', 'replacement'], false),
	workers(1, 8, linked),
	workers(2, 9, [[], [], [], [], [], [], [], [], []]),
	replacement(1, true, [true, true, false], ['primary', 'replacement']),
	replacement(2, false, [true, false, false], ['primary']),
];
