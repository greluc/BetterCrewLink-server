import { once } from 'node:events';
import { createServer } from 'node:http';

export async function withServer(config, run, relay = undefined) {
	const { createSignalingServer } = await import('../../dist/signaling.js');
	const http = createServer();
	const server = createSignalingServer(http, config, relay);
	await using cleanup = new AsyncDisposableStack();
	cleanup.defer(() => server.io.close());
	const scope = { after: (fn) => cleanup.defer(fn) };
	http.listen(0, '127.0.0.1');
	await once(http, 'listening');
	return await run(scope, 'http://127.0.0.1:' + http.address().port, server);
}
