import { getConfig } from '$lib/server/config';
import { verifyToken } from '$lib/server/crypto';
import { listAdminCandidates, type SubmittedLink } from '$lib/server/db';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies }) => {
	const authed = Boolean(verifyToken(cookies.get('hw_admin'), 'admin'));
	if (!authed) {
		return {
			authenticated: false,
			siteUrl: getConfig().publicSiteUrl,
			candidates: []
		};
	}

	const cfg = getConfig();
	const rows = listAdminCandidates();
	const candidates = rows.map((r) => {
		let links: SubmittedLink[] = [];
		try {
			links = JSON.parse(r.links_json) as SubmittedLink[];
		} catch {
			links = [];
		}
		return {
			...r,
			links,
			magicUrl: r.ticket ? `${cfg.publicSiteUrl}/?ticket=${encodeURIComponent(r.ticket)}` : null
		};
	});

	return {
		authenticated: true,
		siteUrl: cfg.publicSiteUrl,
		candidates
	};
};
