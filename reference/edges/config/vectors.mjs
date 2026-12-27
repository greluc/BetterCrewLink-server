import { signals } from './signals.mjs';
import { config } from './config.mjs';
function identify(prefix, operation, path, vectors) {
	return vectors.map(([line, input, expected], index) => ({
		id: prefix + String(index + 1).padStart(2, '0'),
		operation,
		source: path + ':' + line,
		vector: { input, expected },
	}));
}
export const cases = [
	...identify('S03-PARSE-', 'parsePeerConfig', 'src/peerConfig.ts', config),
	...identify('P01-CANDIDATE-', 'isPeerSignal', 'src/protocol/peerSignal.ts', signals),
];
