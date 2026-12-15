import type { Handle } from '@sveltejs/kit';
import { building } from '$app/environment';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { recordVisit } from '$lib/server/analytics';
import { getAuth } from '$lib/server/auth';
import { getConfig } from '$lib/server/config';
import { getHawanamaSnapshot } from '$lib/server/hawanama';
import { getClientIp, isHttpsRequest } from '$lib/server/ip';
import { renderPageMarkdown } from '$lib/server/markdown';

function dispatchBackground(
	event: Parameters<Handle>[0]['event'],
	work: Promise<unknown>
): void {
	const ctx = event.platform?.ctx ?? event.platform?.context;
	if (ctx && typeof ctx.waitUntil === 'function') {
		ctx.waitUntil(work);
	} else {
		void work;
	}
}

function applySecurityHeaders(
	response: Response,
	url: URL,
	headers: Headers
): Response {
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
	if (isHttpsRequest(url, headers)) {
		response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
	}
	return response;
}

export const handle: Handle = async ({ event, resolve }) => {
	// Better Auth endpoints (/api/auth/sign-in/social, /api/auth/callback/google, /api/auth/sign-out, etc.)
	if (!building && event.url.pathname.startsWith('/api/auth')) {
		return svelteKitHandler({
			event,
			resolve,
			auth: getAuth(event.url.origin),
			building
		});
	}

	const isRootGet = event.url.pathname === '/' && event.request.method === 'GET';

	// Content negotiation: curl -H "Accept: text/markdown" / returns the Markdown brief directly
	if (isRootGet && event.request.headers.get('accept')?.includes('text/markdown')) {
		dispatchBackground(
			event,
			recordVisit({
				url: event.url,
				headers: event.request.headers,
				ip: getClientIp(event),
				forceKind: 'markdown'
			})
		);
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
		dispatchBackground(
			event,
			recordVisit({
				url: event.url,
				headers: event.request.headers,
				ip: getClientIp(event)
			})
		);
	}

	const response = await resolve(event);
	return applySecurityHeaders(response, event.url, event.request.headers);
};
