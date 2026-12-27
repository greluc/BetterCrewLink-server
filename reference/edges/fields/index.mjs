import { execute as config } from '../config/index.mjs';
import { execute as lobby } from '../lobby/index.mjs';
export { cases } from './vectors.mjs';

export function execute(query) {
	return query.operation === 'parsePeerConfig' ? config(query) : lobby(query);
}
