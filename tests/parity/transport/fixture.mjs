import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import { launch, loopback } from '../lib/server.cjs';
import { certificate } from '../lib/tls.cjs';
import { open, responseDeadline } from '../lib/session.cjs';

export async function fixture(t, scheme) {
	let ca;
	const secure = scheme === 'https';
	const { address, diagnostic } = await launch(t, {
		env: { HTTPS: secure ? 'on' : 'off', NAME: 'Reference' },
		prepare: async (dir) => {
			if (secure) ca = await certificate(dir);
		},
	});
	assert.equal(address?.address, loopback, diagnostic);
	const url = scheme + '://' + loopback + ':' + address.port;
	async function get(path) {
		const response = await new Promise((ok, fail) =>
			(secure ? https : http)
				.get(url + path, { ca, agent: false, signal: AbortSignal.timeout(responseDeadline) }, ok)
				.once('error', fail)
		);
		const encrypted = !!response.socket.encrypted;
		assert.equal(encrypted, secure);
		if (secure) assert.equal(response.socket.authorized, true);
		const chunks = [];
		for await (const chunk of response) chunks.push(chunk);
		return {
			scheme,
			encrypted,
			path,
			status: response.statusCode,
			headers: response.headers,
			body: Buffer.concat(chunks),
		};
	}
	const json = async (path) => {
		const { status, body } = await get(path);
		assert.equal(status, 200);
		return JSON.parse(body);
	};
	return { get, json, connect: () => open(t, url, { ca }), url };
}
