import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';

const origin = new URL(process.argv[2]);
async function get(path) {
	const response = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(3000), redirect: 'error' });
	assert.equal(response.status, 200);
	return response;
}

async function ready() {
	for (let attempt = 1; ; attempt++) {
		try {
			return await (await get('/health')).json();
		} catch (error) {
			if (attempt >= 80 || error.cause?.code !== 'ECONNREFUSED') throw error;
			await wait(250);
		}
	}
}

const health = await ready();
assert.equal(health.address, origin.protocol + '//' + origin.hostname);
assert.ok(health.uptime > 0);
const directory = await (await get('/lobbies')).json();
const stylesheet = await (await get('/public/home.css')).arrayBuffer();
assert.ok(stylesheet.byteLength > 0);
console.log(JSON.stringify({
	arch: process.arch,
	uid: process.getuid(),
	port: Number(origin.port),
	connections: health.connectionCount,
	lobbies: health.lobbiesCount,
	directory,
	css: createHash('sha256').update(new Uint8Array(stylesheet)).digest('hex'),
}));
