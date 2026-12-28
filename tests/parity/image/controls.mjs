import assert from 'node:assert/strict';
import { test } from 'node:test';
import { verify } from './verify.mjs';

const image = 'sha256:' + '1'.repeat(64);
const css = '2'.repeat(64);
const record = {
	id: '3'.repeat(64), image, network: 'none', readonly: true, dropped: ['ALL'],
	init: true, limit: 128, security: ['no-new-privileges'],
	status: 'exited', exit: 143, oom: false, error: '',
	probe: { arch: 'x64', uid: 65532, port: 9736, connections: 0, lobbies: 0, directory: [], css },
};
const run = [1, 3].map(second => ({
	...record,
	start: new Date(second * 1000).toISOString(),
	stop: new Date((second + 1) * 1000).toISOString(),
}));

test('S01 checks two independent launches of the same isolated image', () => {
	verify(run, image, 'x64', css);
	for (const rows of [[run[0]], [...run, run[1]], [...run].reverse(), [run[0], run[0]]]) {
		assert.throws(() => verify(rows, image, 'x64', css));
	}
	for (const [field, value] of Object.entries({
		id: '4'.repeat(64), image: 'sha256:' + '5'.repeat(64), network: 'bridge', readonly: false, dropped: [],
		init: false, limit: 0, security: [],
		status: 'running', exit: 137, oom: true, error: 'failed', start: 'invalid', stop: run[0].start,
	})) {
		const rows = structuredClone(run);
		rows[1][field] = value;
		assert.throws(() => verify(rows, image, 'x64', css), field);
	}
	for (const [field, value] of Object.entries({
		arch: 'arm64', uid: 0, port: 9737, connections: 1, lobbies: 1, directory: ['A'], css: '6'.repeat(64),
	})) {
		const rows = structuredClone(run);
		rows[0].probe[field] = value;
		assert.throws(() => verify(rows, image, 'x64', css), field);
	}
});
