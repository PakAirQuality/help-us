import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bandForPm25, pm25ToAqi, whoMultiple } from '../src/lib/aqi';
import { signToken, verifyToken } from '../src/lib/server/crypto';
import { ADMIRED_ORGS, CRAFT_REFERENCES } from '../src/lib/links';
import {
	approveCandidateForStep3,
	attachCandidateCv,
	completeStep3Submission,
	createManualPoolCandidate,
	getCandidateByTicket,
	listAdminCandidates,
	listInProgressCandidates,
	saveCandidateDraft,
	saveStep2Submission,
	saveStep3Draft,
	updateCandidatePoolMeta,
	upsertStep1Attempt
} from '../src/lib/server/db';
import { renderPageMarkdown } from '../src/lib/server/markdown';
import { extractHeadMeta, isPrivateOrReservedIp } from '../src/lib/server/urlcheck';

describe('aqi invariants (never clamp or zero-fill)', () => {
	it('keeps null/undefined readings null instead of zero-filling', () => {
		expect(pm25ToAqi(null)).toBeNull();
		expect(pm25ToAqi(undefined)).toBeNull();
		expect(bandForPm25(null).key).toBe('missing');
		expect(whoMultiple(null)).toBeNull();
	});

	it('does not clamp extreme winter smog above AQI 500', () => {
		const extreme = pm25ToAqi(620);
		expect(extreme).not.toBeNull();
		expect(extreme!).toBeGreaterThan(500);
		expect(bandForPm25(432).key).toBe('hazardous');
	});
});

describe('HMAC token signing & tamper resistance', () => {
	const secret = 'unit-test-hmac-secret';

	it('verifies valid tokens and rejects kind mismatches or tampering', () => {
		const tok = signToken({ kind: 'step1', sub: 'cand-123', exp: Date.now() + 60_000 }, secret);
		expect(verifyToken(tok, 'step1', secret)?.sub).toBe('cand-123');
		expect(verifyToken(tok, 'admin', secret)).toBeNull();
		expect(verifyToken(tok, 'draft', secret)).toBeNull();
		expect(verifyToken(`${tok}x`, 'step1', secret)).toBeNull();
	});

	it('rejects expired tokens', () => {
		const expired = signToken({ kind: 'inspect', exp: Date.now() - 1000 }, secret);
		expect(verifyToken(expired, 'inspect', secret)).toBeNull();
	});
});

describe('SSRF guard & OpenGraph social card parser', () => {
	it('blocks loopback, RFC1918, cloud metadata, CGNAT, and IPv6 local addresses', () => {
		expect(isPrivateOrReservedIp('127.0.0.1')).toBe(true);
		expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true);
		expect(isPrivateOrReservedIp('10.0.0.8')).toBe(true);
		expect(isPrivateOrReservedIp('192.168.1.1')).toBe(true);
		expect(isPrivateOrReservedIp('172.20.0.1')).toBe(true);
		expect(isPrivateOrReservedIp('100.64.0.5')).toBe(true);
		expect(isPrivateOrReservedIp('::1')).toBe(true);
		expect(isPrivateOrReservedIp('fe80::1')).toBe(true);
		expect(isPrivateOrReservedIp('::ffff:127.0.0.1')).toBe(true);
	});

	it('allows public routable IPs', () => {
		expect(isPrivateOrReservedIp('1.1.1.1')).toBe(false);
		expect(isPrivateOrReservedIp('140.82.121.4')).toBe(false);
	});

	it('extracts OpenGraph & Twitter card image, decodes HTML entities, and blocks unsafe image schemes', () => {
		const html = `<!doctype html><html><head>
			<title>Fallback Title</title>
			<meta content="Carbon Brief" property="og:site_name">
			<meta property="og:title" content="How black carbon &amp; aerosols shape South Asian winters" />
			<meta name="twitter:description" content="Satellite &amp; reanalysis breakdown&hellip;" />
			<meta content="/assets/cards/winter-smog.png?w=1200&amp;v=2" property="og:image" />
		</head><body></body></html>`;

		const meta = extractHeadMeta(html, 'https://www.carbonbrief.org/south-asia-air/');
		expect(meta.siteName).toBe('Carbon Brief');
		expect(meta.title).toBe('How black carbon & aerosols shape South Asian winters');
		expect(meta.description).toBe('Satellite & reanalysis breakdown…');
		expect(meta.image).toBe('https://www.carbonbrief.org/assets/cards/winter-smog.png?w=1200&v=2');

		const unsafeHtml = `<head><meta property="og:image" content="http://127.0.0.1:8080/secret.png"></head>`;
		expect(extractHeadMeta(unsafeHtml, 'https://example.org/post').image).toBeNull();
	});
});

describe('node:sqlite draft persistence & 3-step recruitment lifecycle', () => {
	let tempDir = '';

	beforeAll(() => {
		tempDir = mkdtempSync(join(tmpdir(), 'paqi-help-us-test-'));
		process.env.DATA_DIR = tempDir;
	});

	afterAll(() => {
		if (tempDir) rmSync(tempDir, { recursive: true, force: true });
	});

	it('persists drafts, failed Step 1 attempts, and progresses cleanly to Step 3 COMPLETED', () => {
		// 1. Partial draft saved before submission
		const draftId = saveCandidateDraft({
			links: [
				{ url: 'https://airqo.net/', why: 'African sensor calibration ML.' },
				{ url: '', why: '' },
				{ url: '', why: '' }
			]
		});
		expect(draftId).toBeTruthy();
		expect(listInProgressCandidates()[0]?.status).toBe('DRAFT');

		// 2. Failed Step 1 attempt is preserved rather than discarded
		const failedId = upsertStep1Attempt({
			existingDraftId: draftId,
			passed: false,
			links: [
				{
					url: 'https://openai.com',
					normalizedUrl: 'https://openai.com/',
					reachable: true,
					status: 200,
					botProtected: false,
					isBareHomepage: true,
					title: 'OpenAI',
					description: null,
					error: null,
					why: 'Good site.'
				}
			],
			score: 3,
			feedback: 'Link to specific pieces rather than bare homepages.',
			internalNotes: 'Bare homepage.',
			inspectedDevtools: false,
			clearedSky: false,
			openedNotes: false
		});
		expect(failedId).toBe(draftId);
		expect(listInProgressCandidates()[0]?.status).toBe('STEP1_FAILED');

		// 3. Passing Step 1 promotes the same candidate record to STEP1_PASSED
		const id = upsertStep1Attempt({
			existingDraftId: draftId,
			passed: true,
			links: [
				{
					url: 'https://khalido.dev/blog/you-can-build-this-yourself',
					normalizedUrl: 'https://khalido.dev/blog/you-can-build-this-yourself',
					reachable: true,
					status: 200,
					botProtected: false,
					isBareHomepage: false,
					title: 'You can build this yourself',
					description: null,
					image: 'https://khalido.dev/og/you-can-build-this-yourself.png',
					error: null,
					why: 'Clear thesis on high-ownership teams.'
				}
			],
			score: 9,
			feedback: 'Strong picks.',
			internalNotes: 'High signal.',
			inspectedDevtools: true,
			clearedSky: false,
			openedNotes: true,
			foundDeckEgg: false
		});
		expect(id).toBe(draftId);

		// 4. Step 2 draft saved mid-typing, then submitted to PENDING_HUMAN
		saveCandidateDraft({
			existingId: id,
			name: 'Amina Tariq',
			problem: 'Drafting brick kiln detection idea...'
		});

		const step2Ok = saveStep2Submission({
			id,
			name: 'Amina Tariq',
			email: 'amina@example.org',
			githubUrl: 'https://github.com/example',
			lens: 'geospatial-ml',
			problem: 'Detect active brick kilns vs dormant structures across central Punjab from Sentinel-2.',
			solution:
				'Super-resolve Sentinel-2 bands + thermal Landsat cross-check validated against field polygons.',
			repoRef: null,
			score: 9,
			internalNotes: 'Strong geospatial fit.',
			inspectedDevtools: true,
			clearedSky: true,
			openedNotes: true,
			foundDeckEgg: true
		});
		expect(step2Ok).toBe(true);

		// Subsequent stray draft calls never overwrite PENDING_HUMAN
		saveCandidateDraft({ existingId: id, problem: 'Should not overwrite submitted proposal' });
		const queue = listAdminCandidates();
		expect(queue).toHaveLength(1);
		expect(queue[0].status).toBe('PENDING_HUMAN');
		expect(queue[0].problem).toContain('Sentinel-2');
		expect(queue[0].inspected_devtools).toBe(1);
		expect(queue[0].cleared_sky).toBe(1);
		expect(queue[0].found_deck_egg).toBe(1);

		// 5. Human gate approves & sends Step 3 ticket
		const approved = approveCandidateForStep3(
			id,
			'How would you handle persistent December cloud/smog cover obscuring optical Sentinel-2 passes?'
		);
		expect(approved?.ticket).toBeTruthy();

		// 6. Step 3 draft saved mid-writing before final PDF upload
		const step3DraftSaved = saveStep3Draft({
			ticket: approved!.ticket,
			humanAnswer: 'Drafting SAR + TROPOMI fusion reply...',
			whyAirPollution: 'Halfway through 200-word note...',
			whyWordCount: 5
		});
		expect(step3DraftSaved).toBe(true);
		expect(getCandidateByTicket(approved!.ticket)?.status).toBe('APPROVED_STEP3');
		expect(getCandidateByTicket(approved!.ticket)?.human_answer).toContain('TROPOMI');

		// 7. Final Step 3 completion
		const completed = completeStep3Submission({
			ticket: approved!.ticket,
			humanAnswer:
				'Fuse Sentinel-1 SAR backscatter with TROPOMI NO2/SO2 plumes during overcast stretches.',
			whyAirPollution: 'Growing up in Lahore made winter air impossible to ignore...',
			whyWordCount: 142,
			cvFilename: `${id}_test.pdf`,
			cvOriginalName: 'amina_cv.pdf',
			cvSizeBytes: 84_000,
			inspectedDevtools: true,
			clearedSky: true,
			foundDeckEgg: true
		});
		expect(completed?.status).toBe('COMPLETED');
		expect(completed?.why_word_count).toBe(142);
		expect(completed?.step2_at).toBeTruthy();

		// 8. Candidate pool management over time (pool stage, reviewer notes, manual entry & CV attach)
		const poolUpdated = updateCandidatePoolMeta({
			id,
			poolStage: 'FUTURE_POOL',
			reviewerNotes: 'Finishes MSc in June — revisit for Sentinel-2 SLCP work.'
		});
		expect(poolUpdated?.pool_stage).toBe('FUTURE_POOL');
		expect(poolUpdated?.reviewer_notes).toContain('Sentinel-2');

		const manual = createManualPoolCandidate({
			name: 'Bilal Hassan',
			email: 'bilal@example.org',
			githubUrl: 'https://github.com/bilal-example',
			lens: 'visual-storytelling',
			poolStage: 'SHORTLIST',
			problem: 'Interactive Indo-Gangetic inversion visualisations.',
			whyAirPollution: null,
			reviewerNotes: 'Met at Lahore clean-air briefing.'
		});
		expect(manual.pool_stage).toBe('SHORTLIST');
		const withCv = attachCandidateCv({
			id: manual.id,
			cvFilename: `${manual.id}_cv.pdf`,
			cvOriginalName: 'bilal_portfolio.pdf',
			cvSizeBytes: 120_000
		});
		expect(withCv?.cv_original_name).toBe('bilal_portfolio.pdf');
		expect(listAdminCandidates()).toHaveLength(2);
	});
});

describe('markdown brief (/index.md & /llms.txt)', () => {
	it('includes admired orgs, xkcd #1838, kotools only in references, and zero unspaced em dashes', () => {
		const md = renderPageMarkdown(
			{
				live: false,
				fetchedAt: '2026-12-13T17:56:00Z',
				sourceEndpoint: 'test',
				activeStations24h: 1499,
				activeCities24h: 566,
				fires24h: 741,
				nowcastSeries: 1508,
				cities: [
					{
						city: 'Lahore',
						label: 'Lahore',
						stationCount: 45,
						meanPm25: 245.9,
						medianPm25: 245.0,
						peakPm25: 432.0,
						peakStation: 'CERP Office',
						minPm25: 77.7,
						minStation: 'Egerton Road',
						aqi: 296
					}
				]
			},
			'https://help.hawanama.org'
		);

		const [bodyBeforeRefs, refsAndBelow] = md.split('## References & Reading');
		expect(bodyBeforeRefs).toBeTruthy();
		expect(refsAndBelow).toBeTruthy();

		// Main body contains SLCPs, xkcd #1838, Human in the loop — and NO Khalid Omar / kotools name-drop
		expect(bodyBeforeRefs).toContain('black carbon');
		expect(bodyBeforeRefs).toContain('methane');
		expect(bodyBeforeRefs).toContain('https://xkcd.com/1838/');
		expect(bodyBeforeRefs).toContain('Human in the loop');
		expect(bodyBeforeRefs.toLowerCase()).not.toContain('kotools');
		expect(bodyBeforeRefs.toLowerCase()).not.toContain('khalid omar');

		// Admired orgs priority ordering: OWID -> Climate TRACE -> Lauri Myllyvirta & CREA -> ...
		expect(ADMIRED_ORGS[0]?.title).toBe('Our World in Data');
		expect(ADMIRED_ORGS[1]?.title).toBe('Climate TRACE');
		expect(ADMIRED_ORGS[2]?.title).toBe('Lauri Myllyvirta & CREA');
		expect(ADMIRED_ORGS[3]?.title).toBe('IIASA');

		// khalido.dev entry is placed last in CRAFT_REFERENCES and folded with kotools (no full name used)
		expect(md.toLowerCase()).not.toContain('khalid omar');
		const lastCraft = CRAFT_REFERENCES[CRAFT_REFERENCES.length - 1];
		expect(lastCraft?.author).toBe('khalido.dev');
		expect(lastCraft?.secondaryLabel).toBe('kotools');

		// References & Admired Orgs in rendered Markdown
		expect(refsAndBelow).toContain(
			'khalido.dev — [You can build this yourself](https://khalido.dev/blog/you-can-build-this-yourself) and [kotools](https://kotools.khalido.dev/)'
		);
		expect(refsAndBelow).toContain('https://doi.org/10.5281/zenodo.17629179');
		expect(refsAndBelow).toContain('## Organisations & Researchers We Admire');
		expect(refsAndBelow.indexOf('Our World in Data')).toBeLessThan(
			refsAndBelow.indexOf('Climate TRACE')
		);
		expect(refsAndBelow.indexOf('Climate TRACE')).toBeLessThan(
			refsAndBelow.indexOf('Lauri Myllyvirta & CREA')
		);
		expect(refsAndBelow).toContain('AirQo');
		expect(refsAndBelow).toContain('Carbon Brief');
		expect(refsAndBelow).toContain('ICIMOD');

		expect(md).not.toMatch(/[^\s|]—|—[^\s|]/);
	});
});
