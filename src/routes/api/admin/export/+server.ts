import { error } from '@sveltejs/kit';
import { getConfig } from '$lib/server/config';
import { verifyAdminSecret, verifyToken } from '$lib/server/crypto';
import {
	listAdminCandidates,
	listInProgressCandidates,
	type CandidateRow,
	type SubmittedLink
} from '$lib/server/db';
import type { RequestHandler } from './$types';

function csvCell(val: unknown): string {
	if (val === null || val === undefined) return '';
	let str = String(val).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
	// Defuse spreadsheet formula injection when opened in Excel / Sheets
	if (/^[=+\-@]/.test(str)) {
		str = `'${str}`;
	}
	if (/[",\n]/.test(str)) {
		return `"${str.replace(/"/g, '""')}"`;
	}
	return str;
}

function formatLinksCell(linksJson: string): string {
	try {
		const links = JSON.parse(linksJson) as SubmittedLink[];
		return links
			.filter((l) => l.url)
			.map((l, idx) => `${idx + 1}. ${l.normalizedUrl || l.url}${l.why ? ` (${l.why})` : ''}`)
			.join(' | ');
	} catch {
		return '';
	}
}

export const GET: RequestHandler = async ({ cookies, request, url }) => {
	const authHeader = request.headers.get('authorization');
	const authed =
		Boolean(verifyToken(cookies.get('hw_admin'), 'admin')) ||
		Boolean(authHeader?.startsWith('Bearer ') && verifyAdminSecret(authHeader.slice(7)));

	if (!authed) {
		throw error(401, 'Unauthorized');
	}

	const cfg = getConfig();
	const includeDrafts = url.searchParams.get('include_drafts') === '1';
	const format = url.searchParams.get('format') === 'json' ? 'json' : 'csv';

	const rows: CandidateRow[] = includeDrafts
		? [...listAdminCandidates(), ...listInProgressCandidates()]
		: listAdminCandidates();

	const dateStamp = new Date().toISOString().slice(0, 10);

	if (format === 'json') {
		const payload = rows.map((r) => {
			let links: SubmittedLink[] = [];
			try {
				links = JSON.parse(r.links_json) as SubmittedLink[];
			} catch {
				links = [];
			}
			return {
				...r,
				links,
				cv_url: r.cv_filename ? `${cfg.publicSiteUrl}/api/admin/cv/${r.id}` : null
			};
		});

		return new Response(JSON.stringify(payload, null, 2), {
			headers: {
				'content-type': 'application/json; charset=utf-8',
				'content-disposition': `attachment; filename="paqi-candidate-pool-${dateStamp}.json"`,
				'cache-control': 'private, no-store'
			}
		});
	}

	const headers = [
		'id',
		'applied_date',
		'step2_submitted_at',
		'approved_at',
		'completed_at',
		'updated_at',
		'pool_stage',
		'funnel_status',
		'name',
		'email',
		'github_or_portfolio_url',
		'craft_lens',
		'step1_score',
		'step2_score',
		'signals',
		'reading_links',
		'proposed_problem',
		'build_and_verification_plan',
		'paqi_repo_ref',
		'agent_triage_notes',
		'paqi_followup_question',
		'candidate_followup_answer',
		'why_air_pollution_essay',
		'essay_word_count',
		'resume_filename',
		'resume_download_url',
		'paqi_reviewer_notes'
	];

	const lines = [headers.join(',')];
	for (const r of rows) {
		const signals = [
			r.used_secret_code ? 'WARONSMOG' : '',
			r.inspected_devtools ? 'devtools' : '',
			r.found_deck_egg ? 'deck_trace' : '',
			r.cleared_sky ? 'clear_sky' : '',
			r.opened_notes ? 'speaker_notes' : ''
		]
			.filter(Boolean)
			.join('+');

		const resumeUrl = r.cv_filename
			? `${cfg.publicSiteUrl}/api/admin/cv/${r.id}?download=1`
			: '';

		const rowCells = [
			r.id,
			r.created_at,
			r.step2_at || '',
			r.approved_at || '',
			r.completed_at || '',
			r.updated_at,
			r.pool_stage || 'UNTRIAGED',
			r.status,
			r.name || '',
			r.email || '',
			r.github_url || '',
			r.lens || '',
			r.step1_score,
			r.step2_score ?? '',
			signals,
			formatLinksCell(r.links_json),
			r.problem || '',
			r.solution || '',
			r.repo_ref || '',
			r.step2_internal_notes || r.step1_internal_notes || '',
			r.human_question || '',
			r.human_answer || '',
			r.why_air_pollution || '',
			r.why_word_count ?? '',
			r.cv_original_name || '',
			resumeUrl,
			r.reviewer_notes || ''
		].map(csvCell);

		lines.push(rowCells.join(','));
	}

	const csvWithBom = `\uFEFF${lines.join('\r\n')}\r\n`;
	return new Response(csvWithBom, {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="paqi-candidate-pool-${dateStamp}.csv"`,
			'cache-control': 'private, no-store'
		}
	});
};
