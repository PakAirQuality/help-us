import { recordVisit } from '$lib/server/analytics';
import { getConfig } from '$lib/server/config';
import { getHawanamaSnapshot } from '$lib/server/hawanama';
import { renderPageMarkdown } from '$lib/server/markdown';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, request, getClientAddress }) => {
	let ip = 'local';
	try {
		ip =
			request.headers.get('cf-connecting-ip') ||
			request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
			getClientAddress();
	} catch {
		// Ignore
	}
	recordVisit({ url, headers: request.headers, ip, forceKind: 'markdown' });

	const hawanama = await getHawanamaSnapshot();
	const md = renderPageMarkdown(hawanama, getConfig().publicSiteUrl);
	return new Response(md, {
		headers: {
			'content-type': 'text/markdown; charset=utf-8',
			'cache-control': 'public, max-age=120'
		}
	});
};
