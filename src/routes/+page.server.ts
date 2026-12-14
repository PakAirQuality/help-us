import { verifyToken } from '$lib/server/crypto';
import { getCandidateById, getCandidateByTicket, type SubmittedLink } from '$lib/server/db';
import { getHawanamaSnapshot } from '$lib/server/hawanama';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, cookies }) => {
	const hawanama = await getHawanamaSnapshot();
	const ticketParam = url.searchParams.get('ticket')?.trim() || null;
	const initialSignals = {
		inspectedDevtools: Boolean(verifyToken(cookies.get('hw_inspect'), 'inspect')),
		clearedSky: Boolean(verifyToken(cookies.get('hw_sky'), 'sky')),
		foundDeckEgg: Boolean(verifyToken(cookies.get('hw_deck_egg'), 'deck_egg'))
	};

	if (ticketParam) {
		const row = getCandidateByTicket(ticketParam);
		if (row && (row.status === 'APPROVED_STEP3' || row.status === 'COMPLETED')) {
			let links: Array<{ url: string; title: string | null; why: string }> = [];
			try {
				links = (JSON.parse(row.links_json) as SubmittedLink[]).map((l) => ({
					url: l.normalizedUrl || l.url,
					title: l.title,
					why: l.why
				}));
			} catch {
				links = [];
			}

			return {
				hawanama,
				initialSignals,
				step1Unlocked: true,
				step2Submitted: true,
				ticketContext: {
					valid: true,
					ticket: ticketParam,
					completed: row.status === 'COMPLETED',
					name: row.name,
					email: row.email,
					githubUrl: row.github_url,
					lens: row.lens,
					problem: row.problem,
					solution: row.solution,
					humanQuestion: row.human_question,
					draftHumanAnswer: row.human_answer,
					draftWhyAirPollution: row.why_air_pollution,
					links
				}
			};
		}

		return {
			hawanama,
			initialSignals,
			step1Unlocked: false,
			step2Submitted: false,
			ticketContext: {
				valid: false,
				ticket: ticketParam,
				completed: false,
				name: null,
				email: null,
				githubUrl: null,
				lens: null,
				problem: null,
				solution: null,
				humanQuestion: null,
				draftHumanAnswer: null,
				draftWhyAirPollution: null,
				links: []
			}
		};
	}

	const step1Cookie = verifyToken(cookies.get('hw_step1'), 'step1');
	let step1Unlocked = false;
	let step2Submitted = false;
	if (step1Cookie?.sub) {
		const existing = getCandidateById(step1Cookie.sub);
		if (existing) {
			step1Unlocked = true;
			step2Submitted = existing.status !== 'STEP1_PASSED';
		}
	}

	return {
		hawanama,
		initialSignals,
		step1Unlocked,
		step2Submitted,
		ticketContext: null
	};
};
