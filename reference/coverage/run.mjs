import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { profile, readInputs } from '../inputs.mjs';
import { checkGroups, checkModules } from './verify.mjs';
import { capture, compiled } from './capture.mjs';
import { checkTarget, supplemental } from './supplement.mjs';

const reporter = new URL('./single.mjs', import.meta.url);
const groups = JSON.parse(readFileSync(new URL('./groups.json', import.meta.url)));
const repeatIds = ['S-B0-03-03', 'S10-DRAIN-01', 'S-B0-05-02', 'S07-BIND-01', 'S10-SPLIT-01', 'S08-INDEPENDENT-01'];
const repeatCount = 2;

function measure({ id, scope, title, file }, verify, modules) {
	try {
		const args = [
			'--test',
			'--test-reporter=' + reporter.href,
			'--test-name-pattern=^' + RegExp.escape(title) + '$',
			file,
		];
		const { output, captures } = capture(args, modules);
		assert.deepEqual(output, { title, file });
		verify(captures);
		return { id, scope, captures };
	} catch (cause) {
		throw new Error(id, { cause });
	}
}

delete process.env.BCL_PARITY_HOST_URL;
const inputs = readInputs();
const expected = checkGroups(inputs.cases, groups);
const modules = compiled();
const run = (item) => measure(item, (samples) => checkModules(expected.get(item.id), samples), modules);
const results = inputs.cases.map(run);
const subset = inputs.cases.filter((item) => repeatIds.includes(item.id));
assert.equal(subset.length, repeatIds.length);
const repeats = Array.from({ length: repeatCount }, () => subset.map(run));
const scenarios = supplemental.map(({ request: { id, operation }, answer }) => {
	const item = { id, scope: 'reference', title: id, file: 'reference/coverage/scenario.mjs' };
	return measure(item, (samples) => checkTarget(operation, samples, answer.output), modules);
});
assert.deepEqual(compiled(), modules);
assert.deepEqual(readInputs(), inputs);
const report = { ...profile(inputs), modules, results, repeats, scenarios };
writeFileSync(process.argv[2], JSON.stringify(report) + '\n', { flag: 'wx' });
console.log('Verified case captures', results.length, 'supplemental', scenarios.length, 'repeated measurements', repeats.flat().length);
