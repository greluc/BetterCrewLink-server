const assert = require('node:assert/strict');
const { test } = require('node:test');
const { get } = require('node:https');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { launch, loopback } = require('./lib/server.cjs');

const openssl = process.env.BCL_PARITY_OPENSSL ?? (process.platform === 'win32'
	? join(process.env.ProgramFiles, 'Git/usr/bin/openssl.exe')
	: 'openssl');

async function certificate(dir) {
	await promisify(execFile)(openssl, [
		'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
		'-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1',
		'-keyout', 'privkey.pem', '-out', 'fullchain.pem',
	], { cwd: dir, windowsHide: true });
	return readFile(join(dir, 'fullchain.pem'));
}

async function read(url, ca) {
	const response = await new Promise((resolve, reject) => {
		get(url, { ca, agent: false, signal: AbortSignal.timeout(5000) }, resolve).once('error', reject);
	});
	assert.equal(response.statusCode, 200);
	let body = '';
	for await (const chunk of response.setEncoding('utf8')) body += chunk;
	return body;
}

test('S02-TLS-01 TLS listener serves its own origin, directory, entry point and stylesheet', async (t) => {
	let ca;
	const { address, diagnostic } = await launch(t, {
		env: { HTTPS: 'on', NAME: 'Reference' },
		prepare: async (dir) => { ca = await certificate(dir); },
	});
	assert.ok(address, diagnostic);
	assert.equal(address.address, loopback);
	const origin = 'https://' + loopback + ':' + address.port;
	const status = JSON.parse(await read(origin + '/health', ca));
	assert.equal(status.address, 'https://' + loopback);
	assert.equal(status.name, 'Reference');
	assert.deepStrictEqual(JSON.parse(await read(origin + '/lobbies', ca)), []);
	const homepage = await read(origin + '/', ca);
	assert.ok(homepage.includes('bettercrewlink://open?server=' + encodeURIComponent(origin)));
	assert.ok((await read(origin + '/public/home.css', ca)).length > 0);
});
