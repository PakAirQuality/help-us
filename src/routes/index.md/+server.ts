import { recordVisit } from '$lib/server/analytics';
import { getConfig } from '$lib/server/config';
import { getHawanamaSnapshot } from '$lib/server/hawanama';
import { getClientIp } from '$lib/server/ip';
import { renderPageMarkdown } from '$lib/server/markdown';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async (event) => {
	recordVisit({
		url: event.url,
		headers: event.request.headers,
		ip: getClientIp(event),
		forceKind: 'markdown'
	});

	const hawanama = await getHawanamaSnapshot();
	const md = renderPageMarkdown(hawanama, getConfig().publicSiteUrl);
	return new Response(md, {
		headers: {
			'content-type': 'text/markdown; charset=utf-8',
			'cache-control': 'public, max-age=120'
		}
	});
};
