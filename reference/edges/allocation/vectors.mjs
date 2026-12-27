const source = (line) => 'src/turnAllocations.ts:' + line;

function attach(n, handlers, ready) {
	const expected = ready
		? { ready: true, handlers: 1, channels: 1, defaultSeconds: 30, maximumSeconds: 120 }
		: { ready: false, handlers, channels: 0, error: 'Expected one TURN allocation handler' };
	return {
		id: 'S08-ATTACH-0' + n,
		source: source(35),
		operation: 'allocation.attach',
		vector: { input: { handlers }, expected },
	};
}
function lifecycle(n, replace, expected) {
	const input = { replace };
	return { id: 'S08-RELEASE-0' + n, source: source(22), operation: 'allocation.release', vector: { input, expected } };
}

export const cases = [
	attach(1, 0, false),
	attach(2, 1, true),
	attach(3, 2, false),
	lifecycle(1, false, {
		afterAssign: [],
		afterRemoval: ['first'],
		afterExpiry: ['first', 'other'],
		expired: ['other'],
		remaining: [],
	}),
	lifecycle(2, true, {
		afterAssign: ['first'],
		afterRemoval: ['first', 'next'],
		afterExpiry: ['first', 'next', 'other'],
		expired: ['other'],
		remaining: [],
	}),
];
