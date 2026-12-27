const address = 'https://voice.invalid';
const selected = 'https://local.invalid:8443';
function page(n, line, server, target) {
	const links = target
		? {
				target,
				desktop: 'bettercrewlink://open?server=' + encodeURIComponent(target),
				web: 'https://web.bettercrewl.ink/?server=' + encodeURIComponent(target),
			}
		: null;
	return {
		id: 'S02-LINK-0' + n,
		source: 'src/directoryRoutes.ts:' + line,
		operation: 'Directory.home',
		vector: {
			input: { server },
			expected: {
				view: 'index',
				headers: { 'Referrer-Policy': 'no-referrer' },
				address,
				connectionCount: 2,
				lobbiesCount: 1,
				links,
			},
		},
	};
}
export const pages = [
	page(1, 29, null, address),
	page(2, 12, 'https://local.invalid:8443/', selected),
	page(3, 10, 'https://local.invalid:65536', null),
	page(4, 12, 'https://local.invalid:0', null),
	page(5, 12, 'https://local.invalid.', null),
	page(6, 5, 'http://local.invalid', null),
];
