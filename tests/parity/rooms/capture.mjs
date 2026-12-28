import { writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { profile, readInputs } from '../../../reference/inputs.mjs';
import { requests } from './cases.mjs';
import { execute } from './execute.mjs';
import { check } from './compare.mjs';

test('route held answers and candidates after ownership and membership changes', async () => {
	const data = profile(readInputs());
	for (const direction of ['forward', 'reverse']) {
		const rows = direction === 'forward' ? requests : requests.toReversed();
		data[direction] = await execute(rows);
		check(data[direction], direction);
	}
	if (process.env.BCL_ROOMS_REPORT)
		writeFileSync(process.env.BCL_ROOMS_REPORT, JSON.stringify(data) + '\n', { flag: 'wx' });
});
