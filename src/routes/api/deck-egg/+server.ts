import { json } from '@sveltejs/kit';
import { signToken } from '$lib/server/crypto';
import { isHttpsRequest } from '$lib/server/ip';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ cookies, url, request }) => {
	const token = signToken({
		kind: 'deck_egg',
		exp: Date.now() + 30 * 24 * 60 * 60 * 1000
	});

	cookies.set('hw_deck_egg', token, {
		path: '/',
		httpOnly: true,
		secure: isHttpsRequest(url, request.headers),
		sameSite: 'lax',
		maxAge: 30 * 24 * 60 * 60
	});

	return json({ ok: true, badgeUnlocked: 'found_deck_egg' });
};
