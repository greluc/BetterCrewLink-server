import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { globSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { profile, readInputs } from '../inputs.mjs';
import { checkGroups, checkModules, ranges } from './verify.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const reporter = new URL('./single.mjs', import.meta.url);
const groups = JSON.parse(readFileSync(new URL('./groups.json', import.meta.url)));
const portable = (base, file) => relative(base, file).replaceAll('\\', '/');
const digest = data => createHash('sha256').update(data).digest('hex');
const timeoutMs = 60_000;
const repeatIds = ['S-B0-03-03', 'S10-DRAIN-01', 'S-B0-05-02', 'S07-BIND-01', 'S10-SPLIT-01', 'S08-INDEPENDENT-01'];
const repeatCount = 2;

function compiled() {
	const paths = globSync('dist/**/*.js', { cwd: root }).sort();
	assert.ok(paths.length, 'Compile the server first');
	return Object.fromEntries(paths.map(name => {
		const file = join(root, name);
		const code = readFileSync(file, 'utf8');
		return [portable(root, file), {
			length: code.length, jsSha256: digest(code), mapSha256: digest(readFileSync(file + '.map')),
		}];
	}));
}

function samples(folder, modules) {
	const results = [];
	for (const name of readdirSync(folder).sort()) {
		if (!/^coverage-\d+-\d+-\d+\.json$/.test(name)) continue;
		for (const { url, functions } of JSON.parse(readFileSync(join(folder, name))).result) {
			if (!url.startsWith('file:')) continue;
			const file = fileURLToPath(url);
			const copy = /^bcl-reference-[A-Za-z0-9]{6}\/(dist\/.*)$/.exec(portable(tmpdir(), file));
			const path = copy ? copy[1] : portable(root, file);
			if (!Object.hasOwn(modules, path)) continue;
			results.push({ path, isolated: Boolean(copy), blocks: ranges(functions, modules[path].length) });
		}
	}
	return results;
}

function measure({ id, scope, title, file }, expected, modules) {
	const folder = mkdtempSync(join(tmpdir(), 'bcl-counters-'));
	try {
		const args = ['--test', '--test-reporter=' + reporter.href, '--test-name-pattern=^' + RegExp.escape(title) + '$', file];
		const output = execFileSync(process.execPath, args, {
			cwd: root, encoding: 'utf8', windowsHide: true, timeout: timeoutMs,
			env: { ...process.env, NODE_V8_COVERAGE: folder, BCL_PARITY_COVERAGE_DIR: folder },
		});
		assert.deepEqual(JSON.parse(output), { title, file });
		const captures = samples(folder, modules);
		checkModules(expected, captures);
		return { id, scope, captures };
	} catch (cause) {
		throw new Error(id, { cause });
	} finally {
		rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
	}
}

delete process.env.BCL_PARITY_HOST_URL;
const inputs = readInputs();
const expected = checkGroups(inputs.cases, groups);
const modules = compiled();
const run = item => measure(item, expected.get(item.id), modules);
const results = inputs.cases.map(run);
const subset = inputs.cases.filter(item => repeatIds.includes(item.id));
assert.equal(subset.length, repeatIds.length);
const repeats = Array.from({ length: repeatCount }, () => subset.map(run));
assert.deepEqual(compiled(), modules);
assert.deepEqual(readInputs(), inputs);
const report = { ...profile(inputs), modules, results, repeats };
writeFileSync(process.argv[2], JSON.stringify(report) + '\n', { flag: 'wx' });
console.log('Verified case captures', results.length, 'repeated measurements', repeats.flat().length);
