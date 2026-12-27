import { registerDirectoryRoutes } from '../../../dist/directoryRoutes.js';
export function home({ server }) {
	const routes = new Map();
	const app = { get: (path, handler) => routes.set(path, handler) };
	registerDirectoryRoutes(app, {}, () => ({ connectionCount: 2, lobbiesCount: 1 }));
	const headers = {};
	let result;
	const response = {
		set: (key, value) => {
			headers[key] = value;
		},
		render: (view, { links, ...values }) => {
			result = { view, headers, ...values, links: links ?? null };
		},
	};
	const request = {
		protocol: 'https',
		get: (key) => (key === 'host' ? 'voice.invalid' : undefined),
		query: server === null ? {} : { server },
	};
	routes.get('/')(request, response);
	return result;
}
