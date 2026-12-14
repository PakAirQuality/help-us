import type { Handle } from '@sveltejs/kit';
import { recordVisit } from '$lib/server/analytics';
import { getConfig } from '$lib/server/config';
import { getHawanamaSnapshot } from '$lib/server/hawanama';
import { getClientIp, isHttpsRequest } from '$lib/server/ip';
import { renderPageMarkdown } from '$lib/server/markdown';

export const handle: Handle = async ({ event, resolve }) => {
	const isRootGet = event.url.pathname === '/' && event.request.method === 'GET';

	// Content negotiation: curl -H "Accept: text/markdown" / returns the Markdown brief directly
	if (isRootGet && event.request.headers.get('accept')?.includes('text/markdown')) {
		recordVisit({
			url: event.url,
			headers: event.request.headers,
			ip: getClientIp(event),
			forceKind: 'markdown'
		});
		const hawanama = await getHawanamaSnapshot();
		return new Response(renderPageMarkdown(hawanama, getConfig().publicSiteUrl), {
			headers: {
				'content-type': 'text/markdown; charset=utf-8',
				'x-hawanama-inspect':
					'Open DevTools console -> await hawanama.inspect() | https://github.com/PakAirQuality/help-us',
				'x-content-type-options': 'nosniff'
			}
		});
	}

	// Track public root page views (skipping SvelteKit data prefetch requests, /admin, and /api)
	if (
		isRootGet &&
		!event.isDataRequest &&
		event.request.headers.get('sec-purpose') !== 'prefetch' &&
		event.request.headers.get('purpose') !== 'prefetch'
	) {
		recordVisit({
			url: event.url,
			headers: event.request.headers,
			ip: getClientIp(event)
		});
	}

	const response = await resolve(event);
	response.headers.set(
		'X-Hawanama-Inspect',
		'Open DevTools console -> await hawanama.inspect() | https://github.com/PakAirQuality/help-us'
	);
	response.headers.set('X-Markdown-Alternate', '/index.md');
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('X-Frame-Options', 'SAMEORIGIN');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set(
		'Permissions-Policy',
		'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
	);
	if (isHttpsRequest(event.url, event.request.headers)) {
		response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
	}
	return response;
};
