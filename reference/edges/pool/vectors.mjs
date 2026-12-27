const two = [true, true];
const balanced = [0, 1, 0, 1, 0, 0];
const shifted = [0, 1, 0, 1, 1, 0];

function launch(n, line, options, expected) {
	const input = { count: 2, relayAddresses: 1, release: 0, occupied: false, empty: false, ...options };
	const file = input.empty ? 'relayWorker' : 'relayPool';
	return {
		id: 'S07-POOL-0' + n,
		source: 'src/' + file + '.ts:' + line,
		operation: 'relayPool.start',
		vector: { input, expected },
	};
}

export const cases = [
	launch(1, 31, { count: 1 }, { local: true, error: null, assignments: [0, 0, 0, 0, 0, 0], rebound: [true] }),
	launch(2, 31, { relayAddresses: 0 }, { local: true, error: null, assignments: balanced, rebound: two }),
	launch(3, 40, { release: 1 }, { local: true, error: null, assignments: shifted, rebound: two }),
	launch(4, 41, { relayAddresses: 2 }, { local: false, error: null, assignments: balanced, rebound: two }),
	launch(5, 47, { occupied: true }, { local: true, error: 'EADDRINUSE', assignments: balanced, rebound: two }),
	launch(
		6,
		47,
		{ occupied: true, relayAddresses: 2, release: 1 },
		{ local: false, error: 'EADDRINUSE', assignments: shifted, rebound: two }
	),
	launch(
		7,
		27,
		{ count: 1, relayAddresses: 0, empty: true },
		{ local: false, error: 'No TURN listener configured', assignments: [], rebound: [true] }
	),
];
