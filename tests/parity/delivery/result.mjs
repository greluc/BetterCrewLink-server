import assert from 'node:assert/strict';
import recipe from './recipe.json' with { type: 'json' };
import { verify } from './oracle.cjs';
import { profile, readInputs } from '../../../reference/inputs.mjs';
export const program = Array.from({ length: recipe.rounds }, () => recipe.modes).flat();
export function review(samples) {
	assert.deepEqual(
		samples.map((run) => run.mode),
		program
	);
	const results = samples.map(verify);
	return { ...profile(readInputs()), samples, results, ordered: results.every((r) => r.ordered) };
}
