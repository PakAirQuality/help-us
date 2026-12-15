import { getAnalyticsSnapshot } from '$lib/server/analytics';
import { resolveAdminAuth } from '$lib/server/auth';
import { getConfig } from '$lib/server/config';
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

export const load: PageServerLoad = async (event) => {
	const cfg = getConfig();
	const auth = await resolveAdminAuth(event);

	if (!auth.authenticated) {
		return {
			authenticated: false,
			authMethod: null,
			adminUser: null,
			deniedEmail: auth.deniedEmail,
			googleConfigured: auth.googleConfigured,
			siteUrl: cfg.publicSiteUrl,
			analytics: null,
			candidates: [],
			inProgress: []
		};
	}

	const [analytics, rawCandidates, rawInProgress] = await Promise.all([
		getAnalyticsSnapshot(),
		listAdminCandidates(),
		listInProgressCandidates()
	]);

	return {
		authenticated: true,
		authMethod: auth.method,
		adminUser: auth.user,
		deniedEmail: null,
		googleConfigured: auth.googleConfigured,
		siteUrl: cfg.publicSiteUrl,
		analytics,
		candidates: hydrateRows(rawCandidates, cfg.publicSiteUrl),
		inProgress: hydrateRows(rawInProgress, cfg.publicSiteUrl)
	};
};
