const assert = require('node:assert/strict');
const { fork } = require('node:child_process');
const { cp, mkdir, mkdtemp, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { isAbsolute, join, resolve } = require('node:path');
const { once } = require('node:events');

const root = resolve(__dirname, '../../..');
const loopback = '127.0.0.1';
const startupDeadline = 15000;
const coverage = process.env.BCL_PARITY_COVERAGE_DIR;
if (coverage) assert.ok(isAbsolute(coverage), 'An absolute coverage directory is required');

async function workspace(dir, { config = { iceServers: [] }, dotEnv, prepare }) {
	for (const name of ['dist', 'views', 'public']) {
		await cp(join(root, name), join(dir, name), { recursive: true });
	}
	if (config !== null) {
		await mkdir(join(dir, 'config'));
		const source = typeof config === 'string' ? config : JSON.stringify(config);
		await writeFile(join(dir, 'config/peerConfig.yml'), source);
	}
	if (dotEnv !== undefined) await writeFile(join(dir, '.env'), dotEnv);
	if (prepare) await prepare(dir);
}

async function launch(t, options) {
	const dir = await mkdtemp(join(tmpdir(), 'bcl-reference-'));
	let child;
	let closed;
	async function stop() {
		if (!child) return;
		try {
			if (coverage && child.connected && child.exitCode === null && child.signalCode === null) {
				const reply = once(child, 'message', { signal: AbortSignal.timeout(startupDeadline) });
				child.send('capture');
				const [message] = await reply;
				assert.equal(message, 'captured');
			}
		} finally {
			if (child.exitCode === null && child.signalCode === null) child.kill();
			await closed;
		}
	}
	async function gracefulClose() {
		const exit = once(child, 'close', { signal: AbortSignal.timeout(startupDeadline) });
		child.send('close');
		return exit;
	}
	t.after(async () => {
		try {
			await stop();
		} finally {
			await rm(dir, { recursive: true, force: true, maxRetries: 3 });
		}
	});
	await workspace(dir, options);
	child = fork(join(dir, 'dist/index.js'), [], {
		cwd: dir,
		silent: true,
		execArgv: ['--require', join(__dirname, 'loopback.cjs')],
		env: {
			NODE_PATH: join(root, 'node_modules'),
			TEMP: dir, TMP: dir, TMPDIR: dir, SystemRoot: process.env.SystemRoot,
			HOSTNAME: loopback, PORT: '0',
			...options.env,
			BCL_OBSERVE_PORT: options.observePort ? '1' : undefined,
			NODE_V8_COVERAGE: coverage || '',
		},
	});
	let diagnostic = '';
	const collect = (chunk) => { diagnostic += chunk; };
	child.stdout.on('data', collect);
	child.stderr.on('data', collect);
	closed = once(child, 'close');
	const signal = AbortSignal.timeout(startupDeadline);
	const result = await Promise.race([
		once(child, 'message', { signal }).then(([address]) => ({ address })),
		closed.then(([exitCode]) => ({ exitCode, diagnostic })),
	]);
	child.stdout.off('data', collect).resume();
	child.stderr.off('data', collect).resume();
	return { ...result, stop, gracefulClose };
}

async function running(t, options = {}) {
	const { address, diagnostic, stop, gracefulClose } = await launch(t, options);
	assert.ok(address, diagnostic);
	assert.equal(address.address, loopback);
	const url = 'http://' + loopback + ':' + address.port;
	await checkReady(url);
	return { url, stop, gracefulClose };
}

async function rejectsStartup(t, options, expected) {
	const { address, exitCode, diagnostic } = await launch(t, options);
	assert.equal(address, undefined, 'unexpected listening socket');
	assert.ok(exitCode > 0, 'expected a failed process exit');
	assert.match(diagnostic, expected);
}

async function server(t, options) {
	return (await running(t, options)).url;
}

async function cleanTarget(t) {
	const url = process.env.BCL_PARITY_HOST_URL;
	if (!url) return server(t);
	const target = new URL(url);
	assert.equal(target.hostname, loopback);
	assert.equal(target.protocol, 'http:');
	assert.ok(target.port && target.origin === url, 'expected a dedicated loopback origin');
	await checkReady(url);
	return url;
}

async function checkReady(url) {
	const response = await fetch(url + '/health', { redirect: 'error', signal: AbortSignal.timeout(startupDeadline) });
	assert.equal(response.status, 200);
	const initial = await response.json();
	assert.equal(initial.connectionCount, 0);
	assert.equal(initial.lobbiesCount, 0);
}

module.exports = { server, running, rejectsStartup, launch, loopback, cleanTarget };
