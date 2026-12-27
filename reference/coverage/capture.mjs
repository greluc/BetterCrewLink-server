import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { globSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { ranges } from './verify.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url));
const portable = (base, file) => relative(base, file).replaceAll('\\', '/');
const digest = (data) => createHash('sha256').update(data).digest('hex');
const timeoutMs = 60_000;
export function compiled() {
	const paths = globSync('dist/**/*.js', { cwd: root }).sort();
	assert.ok(paths.length, 'Compile the server first');
	return Object.fromEntries(
		paths.map((name) => {
			const file = join(root, name);
			const code = readFileSync(file, 'utf8');
			return [
				portable(root, file),
				{
					length: code.length,
					jsSha256: digest(code),
					mapSha256: digest(readFileSync(file + '.map')),
				},
			];
		})
	);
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

export function capture(args, modules) {
	const folder = mkdtempSync(join(tmpdir(), 'bcl-counters-'));
	try {
		const output = execFileSync(process.execPath, args, {
			cwd: root,
			encoding: 'utf8',
			windowsHide: true,
			timeout: timeoutMs,
			env: { ...process.env, NODE_V8_COVERAGE: folder, BCL_PARITY_COVERAGE_DIR: folder },
		});

		return { output: JSON.parse(output), captures: samples(folder, modules) };
	} finally {
		rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
	}
}
