import assert from 'node:assert/strict';
import process from 'node:process';
import { relative } from 'node:path';

/** Accept one successful leaf from the selected test file. */
export default async function* singleCase(events) {
	let result;
	for await (const { type, data } of events) {
		if (type === 'test:fail') throw data.details.error;
		if (type === 'test:pass') {
			assert.ok(!data.skip && !data.todo && !result);
			result = { title: data.name, file: relative(process.cwd(), data.file).replaceAll('\\', '/') };
		}
	}
	assert.ok(result);
	yield JSON.stringify(result);
}
