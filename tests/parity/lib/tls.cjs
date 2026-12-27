const assert = require('node:assert/strict');
const { get } = require('node:https');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const openssl =
	process.env.BCL_PARITY_OPENSSL ??
	(process.platform === 'win32' ? join(process.env.ProgramFiles, 'Git/usr/bin/openssl.exe') : 'openssl');

async function certificate(dir) {
	await promisify(execFile)(
		openssl,
		[
			'req',
			'-x509',
			'-newkey',
			'rsa:2048',
			'-nodes',
			'-days',
			'1',
			'-subj',
			'/CN=127.0.0.1',
			'-addext',
			'subjectAltName=IP:127.0.0.1',
			'-keyout',
			'privkey.pem',
			'-out',
			'fullchain.pem',
		],
		{ cwd: dir, windowsHide: true }
	);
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

module.exports = { certificate, read };
