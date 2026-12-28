import assert from 'node:assert/strict';
import { test } from 'node:test';
import { supplemental } from './supplement.mjs';

async function observe(t, request) {
	if (request.operation === 'listener.renew') {
		const { execute } = await import('../../tests/parity/renewal/execute.mjs');
		return execute([request]);
	}
	if (request.operation === 'rooms.handoff') {
		const { execute } = await import('../../tests/parity/rooms/execute.mjs');
		return execute([request]);
	}
	const { execute } = await import('../../tests/parity/flow/execute.mjs');
	const { id, operation, input } = request;
	return [{ id, output: await execute(t, operation, input) }];
}

for (const { request, answer } of supplemental) {
	test(request.id, async (t) => {
		assert.deepEqual(await observe(t, structuredClone(request)), [answer]);
	});
}
