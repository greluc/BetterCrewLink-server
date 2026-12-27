import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { loopback } from '../lib/server.cjs';
import { fence } from '../lib/session.cjs';
import { paths } from './contracts.mjs';

const hash = (value) => createHash('sha256').update(value).digest('hex');

function page(text, row, url) {
	assert.ok(text.includes(url) && text.includes('currently 1 connected user'));
	const target = row.path === '/' ? (row.encrypted ? url : null) : 'https://crew.example:9443';
	const prefix = 'bettercrewlink://open?server=';
	if (target) assert.ok(text.includes(prefix + encodeURIComponent(target)));
	else assert.ok(!text.includes(prefix));
	row.link = target ? (row.path === '/' ? 'self' : 'custom') : 'none';
	return text.replaceAll(encodeURIComponent(url), 'ORIGIN_ENCODED').replaceAll(url, 'ORIGIN');
}

function contents(body, row, url) {
	const text = body.toString();
	if (row.path === '/health') {
		const { uptime, address, ...fields } = JSON.parse(text);
		assert.ok(uptime > 0);
		assert.equal(address, row.scheme + '://' + loopback);
		assert.deepEqual(fields, { connectionCount: 1, lobbiesCount: 0, name: 'Reference' });
		return JSON.stringify(fields);
	}
	if (row.path === '/lobbies') assert.equal(text, '[]');
	else if (row.path.startsWith('/public/')) assert.deepEqual(body, readFileSync(row.path.slice(1)));
	else if (row.path === '/absent') assert.ok(text.includes('Cannot GET /absent'));
	else return page(text, row, url);
	return body;
}

export async function pages({ get, url, connect }) {
	const peer = await connect();
	await fence(peer.socket);
	const records = [];
	for (const path of paths) {
		const { body, ...row } = await get(path);
		const canonical = contents(body, row, url);
		records.push({ ...row, bytes: body.length, digest: hash(body), canonical: hash(canonical) });
	}
	return records;
}
