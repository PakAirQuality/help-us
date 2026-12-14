import { getAnalyticsSnapshot } from '$lib/server/analytics';
import { getConfig } from '$lib/server/config';
import { verifyToken } from '$lib/server/crypto';
import {
	listAdminCandidates,
	listInProgressCandidates,
	type CandidateRow,
	type SubmittedLink
} from '$lib/server/db';
import type { PageServerLoad } from './$types';

function hydrateRows(rows: CandidateRow[], siteUrl: string) {
	return rows.map((r) => {
		let links: SubmittedLink[] = [];
		try {
			links = JSON.parse(r.links_json) as SubmittedLink[];
		} catch {
			links = [];
		}
		return {
			...r,
			links,
			magicUrl: r.ticket ? `${siteUrl}/?ticket=${encodeURIComponent(r.ticket)}` : null
		};
	});
}

export const load: PageServerLoad = async ({ cookies }) => {
	const authed = Boolean(verifyToken(cookies.get('hw_admin'), 'admin'));
	if (!authed) {
		return {
			authenticated: false,
			siteUrl: getConfig().publicSiteUrl,
			analytics: null,
			candidates: [],
			inProgress: []
		};
	}

	const cfg = getConfig();
	return {
		authenticated: true,
		siteUrl: cfg.publicSiteUrl,
		analytics: getAnalyticsSnapshot(),
		candidates: hydrateRows(listAdminCandidates(), cfg.publicSiteUrl),
		inProgress: hydrateRows(listInProgressCandidates(), cfg.publicSiteUrl)
	};
};
