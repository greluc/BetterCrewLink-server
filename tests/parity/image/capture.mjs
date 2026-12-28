import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { port, verify } from './verify.mjs';

const [id, image, report] = process.argv.slice(2);
assert.match(id, /^[a-f0-9]{64}$/);
const code = readFileSync(new URL('./probe.mjs', import.meta.url));
const css = createHash('sha256').update(readFileSync('public/home.css')).digest('hex');
const docker = (args, input) => execFileSync('docker', args, { input, encoding: 'utf8', timeout: 30000 }).trim();

function stop() {
	const origin = 'http://127.0.0.1:' + port;
	const result = JSON.parse(docker(['exec', '-i', id, '/nodejs/bin/node', '--input-type=module', '-', origin], code));
	assert.equal(docker(['stop', '--timeout', '10', id]), id);
	const [{ Id, Image, State, HostConfig }] = JSON.parse(docker(['inspect', '--type', 'container', id]));
	return {
		id: Id, image: Image, network: HostConfig.NetworkMode, readonly: HostConfig.ReadonlyRootfs,
		dropped: HostConfig.CapDrop, init: HostConfig.Init, limit: HostConfig.PidsLimit, security: HostConfig.SecurityOpt,
		start: State.StartedAt, stop: State.FinishedAt,
		status: State.Status, exit: State.ExitCode, oom: State.OOMKilled, error: State.Error, probe: result,
	};
}

const first = stop();
assert.equal(docker(['start', id]), id);
const rows = [first, stop()];
writeFileSync(report, JSON.stringify(rows, null, 2) + '\n', { flag: 'wx' });
verify(rows, image, process.arch, css);
