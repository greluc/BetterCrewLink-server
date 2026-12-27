import { observe } from './adapter.mjs';
export { cases } from './vectors.mjs';
export function vary({ input }) {
	if (input.empty) input.empty = false;
	else if (input.occupied) input.occupied = false;
	else if (input.count === 1) input.count = 2;
	else if (input.relayAddresses === 2) input.relayAddresses = 1;
	else input.release = 1 - input.release;
}
export function execute({ operation, input }) {
	if (operation !== 'relayPool.start') throw new Error('Unsupported pool operation ' + operation);
	return observe(input);
}
