import assert from 'node:assert/strict';

export const port = 9736;
const terminated = 143;

export function verify(rows, image, arch, css) {
	assert.match(image, /^sha256:[a-f0-9]{64}$/);
	assert.match(css, /^[a-f0-9]{64}$/);
	assert.ok(['x64', 'arm64'].includes(arch));
	assert.equal(rows.length, 2);
	assert.match(rows[0].id, /^[a-f0-9]{64}$/);
	let previous = 0;
	for (const { start, stop, ...result } of rows) {
		assert.ok(previous <= Date.parse(start) && Date.parse(start) < Date.parse(stop));
		previous = Date.parse(stop);
		assert.deepEqual(result, {
			id: rows[0].id, image, network: 'none', readonly: true, dropped: ['ALL'],
			init: true, limit: 128, security: ['no-new-privileges'],
			status: 'exited', exit: terminated, oom: false, error: '',
			probe: { arch, uid: 65532, port, connections: 0, lobbies: 0, directory: [], css },
		});
	}
}
