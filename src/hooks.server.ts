import type { Handle } from '@sveltejs/kit';
import { recordVisit } from '$lib/server/analytics';
import { getConfig } from '$lib/server/config';
import { getHawanamaSnapshot } from '$lib/server/hawanama';
import { renderPageMarkdown } from '$lib/server/markdown';

function safeClientIp(event: Parameters<Handle>[0]['event']): string {
	const forwarded =
		event.request.headers.get('cf-connecting-ip') ||
		event.request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
	if (forwarded) return forwarded;
	try {
		return event.getClientAddress();
	} catch {
		return 'local';
	}
}

export const handle: Handle = async ({ event, resolve }) => {
	const isRootGet = event.url.pathname === '/' && event.request.method === 'GET';

	// Content negotiation: curl -H "Accept: text/markdown" / returns the Markdown brief directly
	if (isRootGet && event.request.headers.get('accept')?.includes('text/markdown')) {
		recordVisit({
			url: event.url,
			headers: event.request.headers,
			ip: safeClientIp(event),
			forceKind: 'markdown'
		});
		const hawanama = await getHawanamaSnapshot();
		return new Response(renderPageMarkdown(hawanama, getConfig().publicSiteUrl), {
			headers: {
				'content-type': 'text/markdown; charset=utf-8',
				'x-hawanama-inspect':
					'Open DevTools console -> await hawanama.inspect() | https://github.com/PakAirQuality/help-us'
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
			ip: safeClientIp(event)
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
