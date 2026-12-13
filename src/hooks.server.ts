import type { Handle } from '@sveltejs/kit';
import { getConfig } from '$lib/server/config';
import { getHawanamaSnapshot } from '$lib/server/hawanama';
import { renderPageMarkdown } from '$lib/server/markdown';

export const handle: Handle = async ({ event, resolve }) => {
	// Content negotiation: curl -H "Accept: text/markdown" / returns the Markdown brief directly
	if (
		event.url.pathname === '/' &&
		event.request.method === 'GET' &&
		event.request.headers.get('accept')?.includes('text/markdown')
	) {
		const hawanama = await getHawanamaSnapshot();
		return new Response(renderPageMarkdown(hawanama, getConfig().publicSiteUrl), {
			headers: {
				'content-type': 'text/markdown; charset=utf-8',
				'x-hawanama-inspect':
					'Open DevTools console -> await hawanama.inspect() | https://github.com/PakAirQuality/help-us'
			}
		});
	}

	const response = await resolve(event);
	response.headers.set(
		'X-Hawanama-Inspect',
		'Open DevTools console -> await hawanama.inspect() | https://github.com/PakAirQuality/help-us'
	);
	response.headers.set('X-Markdown-Alternate', '/index.md');
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	return response;
};
