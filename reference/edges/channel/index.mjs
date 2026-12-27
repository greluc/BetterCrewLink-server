import { timeline, lifetimeMs } from './timeline.mjs';
import { workers, replacement } from './routing.mjs';
export { cases } from './vectors.mjs';

const actions = new Map([
	['channel.timeline', timeline],
	['routes.workers', workers],
	['routes.replace', replacement],
]);
export function execute({ operation, input }) {
	const action = actions.get(operation);
	if (!action) throw new Error('Unsupported channel operation ' + operation);
	return action(input);
}
export function vary({ operation, input }) {
	switch (operation) {
		case 'channel.timeline':
			if (input.local === false) input.local = true;
			else if (input.close) input.close = false;
			else input.atMs += input.atMs === lifetimeMs || input.atMs === lifetimeMs + (input.renewMs ?? 0) ? -1 : 1;
			break;
		case 'routes.replace':
			input.releasePrior = !input.releasePrior;
			break;
		case 'routes.workers':
			input.count = input.count === 8 ? 9 : 8;
			break;
		default:
			throw new Error('Unsupported channel operation ' + operation);
	}
}
