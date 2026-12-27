import { receiveMessageOnPort } from 'node:worker_threads';
import { createLocalRoutes, linkWorkers } from '../../../dist/localRelay.js';

const firstPort = 4300;
function withLinks(count, inspect) {
	const ranges = Array.from({ length: count }, (_, index) => ({
		minPort: firstPort + index,
		maxPort: firstPort + index,
	}));
	const links = linkWorkers(ranges);
	try {
		return inspect(links);
	} finally {
		for (const { port } of links.flat()) port.close();
	}
}
export function workers({ count }) {
	return withLinks(count, (links) =>
		links.map((row) =>
			row.map((link) => {
				if (link.minPort !== link.maxPort) throw new Error('Unexpected worker port range');
				return link.minPort - firstPort;
			})
		)
	);
}

export function replacement({ releasePrior, linked }) {
	return withLinks(2, (links) => {
		const local = createLocalRoutes(linked ? links[0] : []);
		const deliveries = [];
		const from = firstPort + 1;
		const bind = (name) => local.bind(firstPort, from, () => deliveries.push(name));
		const send = () => local.send(from, firstPort, Buffer.of(1));
		const prior = bind('primary');
		const accepted = [send()];
		const current = bind('replacement');
		for (const release of releasePrior ? [prior, current] : [current, prior]) {
			release();
			accepted.push(send());
		}
		const advertised = [];
		for (;;) {
			const event = receiveMessageOnPort(links[1][0].port);
			if (!event) break;
			advertised.push(event.message.binding);
		}
		return { accepted, deliveries, advertised };
	});
}
