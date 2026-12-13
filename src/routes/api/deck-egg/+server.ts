import { json } from '@sveltejs/kit';
import { signToken } from '$lib/server/crypto';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ cookies }) => {
	const token = signToken({
		kind: 'deck_egg',
		exp: Date.now() + 30 * 24 * 60 * 60 * 1000
	});

	cookies.set('hw_deck_egg', token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		maxAge: 30 * 24 * 60 * 60
	});

	return json({ ok: true, badgeUnlocked: 'found_deck_egg' });
};
