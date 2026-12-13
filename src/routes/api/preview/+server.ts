import { json } from '@sveltejs/kit';
import { checkRateLimit } from '$lib/server/ratelimit';
import { verifyAndInspectUrl } from '$lib/server/urlcheck';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	let ip = 'local';
	try {
		ip = getClientAddress();
	} catch {
		// Ignore when client address is unavailable in tests
	}

	const rl = checkRateLimit(`preview:${ip}`, 50, 10 * 60 * 1000);
	if (!rl.allowed) {
		return json(
			{ error: `Preview rate limit reached (${rl.retryAfterSec}s).` },
			{ status: 429 }
		);
	}

	let body: { url?: unknown };
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid JSON.' }, { status: 400 });
	}

	const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
	if (!rawUrl || rawUrl.length > 500) {
		return json({ error: 'Provide a valid URL.' }, { status: 400 });
	}

	const inspected = await verifyAndInspectUrl(rawUrl);

	return json({
		ok: inspected.reachable,
		url: inspected.url,
		normalizedUrl: inspected.normalizedUrl,
		hostname: inspected.hostname || '',
		siteName: inspected.siteName || inspected.hostname || '',
		reachable: inspected.reachable,
		botProtected: inspected.botProtected,
		isBareHomepage: inspected.isBareHomepage,
		title: inspected.title,
		description: inspected.description,
		image: inspected.image ?? null,
		error: inspected.error
	});
};
