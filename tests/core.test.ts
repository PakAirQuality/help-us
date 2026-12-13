import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bandForPm25, pm25ToAqi, whoMultiple } from '../src/lib/aqi';
import { signToken, verifyToken } from '../src/lib/server/crypto';
import {
	approveCandidateForStep3,
	completeStep3Submission,
	createStep1Candidate,
	getCandidateByTicket,
	listAdminCandidates,
	saveStep2Submission
} from '../src/lib/server/db';
import { isPrivateOrReservedIp } from '../src/lib/server/urlcheck';
import { renderPageMarkdown } from '../src/lib/server/markdown';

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
		expect(verifyToken(`${tok}x`, 'step1', secret)).toBeNull();
	});

	it('rejects expired tokens', () => {
		const expired = signToken({ kind: 'inspect', exp: Date.now() - 1000 }, secret);
		expect(verifyToken(expired, 'inspect', secret)).toBeNull();
	});
});

describe('SSRF private/reserved IP guard', () => {
	it('blocks loopback, RFC1918, cloud metadata, and IPv6 local addresses', () => {
		expect(isPrivateOrReservedIp('127.0.0.1')).toBe(true);
		expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true);
		expect(isPrivateOrReservedIp('10.0.0.8')).toBe(true);
		expect(isPrivateOrReservedIp('192.168.1.1')).toBe(true);
		expect(isPrivateOrReservedIp('172.20.0.1')).toBe(true);
		expect(isPrivateOrReservedIp('::1')).toBe(true);
		expect(isPrivateOrReservedIp('::ffff:127.0.0.1')).toBe(true);
	});

	it('allows public routable IPs', () => {
		expect(isPrivateOrReservedIp('1.1.1.1')).toBe(false);
		expect(isPrivateOrReservedIp('140.82.121.4')).toBe(false);
	});
});

describe('node:sqlite 3-step recruitment lifecycle', () => {
	let tempDir = '';

	beforeAll(() => {
		tempDir = mkdtempSync(join(tmpdir(), 'paqi-help-us-test-'));
		process.env.DATA_DIR = tempDir;
	});

	afterAll(() => {
		if (tempDir) rmSync(tempDir, { recursive: true, force: true });
	});

	it('progresses cleanly from Step 1 -> Step 2 -> Human Gate -> Step 3 COMPLETED', () => {
		const id = createStep1Candidate({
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
					error: null,
					why: 'Clear thesis on small high-ownership teams.'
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

		const step2Ok = saveStep2Submission({
			id,
			name: 'Amina Tariq',
			email: 'amina@example.org',
			githubUrl: 'https://github.com/example',
			lens: 'geospatial-ml',
			problem: 'Detect active brick kilns vs dormant structures across central Punjab from Sentinel-2.',
			solution: 'Super-resolve Sentinel-2 bands + thermal Landsat cross-check validated against field polygons.',
			repoRef: null,
			score: 9,
			internalNotes: 'Strong geospatial fit.',
			inspectedDevtools: true,
			clearedSky: true,
			openedNotes: true,
			foundDeckEgg: true
		});
		expect(step2Ok).toBe(true);

		const queue = listAdminCandidates();
		expect(queue).toHaveLength(1);
		expect(queue[0].status).toBe('PENDING_HUMAN');
		expect(queue[0].inspected_devtools).toBe(1);
		expect(queue[0].cleared_sky).toBe(1);
		expect(queue[0].found_deck_egg).toBe(1);

		const approved = approveCandidateForStep3(
			id,
			'How would you handle persistent December cloud/smog cover obscuring optical Sentinel-2 passes?'
		);
		expect(approved?.ticket).toBeTruthy();

		const byTicket = getCandidateByTicket(approved!.ticket);
		expect(byTicket?.status).toBe('APPROVED_STEP3');
		expect(byTicket?.human_question).toContain('Sentinel-2');

		const completed = completeStep3Submission({
			ticket: approved!.ticket,
			humanAnswer: 'Fuse Sentinel-1 SAR backscatter with TROPOMI NO2/SO2 plumes during overcast stretches.',
			whyAirPollution: 'Growing up in Lahore made winter air impossible to ignore...',
			whyWordCount: 142,
			cvFilename: `${id}_test.pdf`,
			cvOriginalName: 'amina_cv.pdf',
			cvSizeBytes: 84_000,
			inspectedDevtools: true,
			clearedSky: true
		});
		expect(completed?.status).toBe('COMPLETED');
		expect(completed?.why_word_count).toBe(142);
	});
});

describe('markdown brief (/index.md & /llms.txt)', () => {
	it('includes SLCPs, human in the loop, landscape report, and no unspaced em dashes', () => {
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
		expect(md).toContain('black carbon');
		expect(md).toContain('methane');
		expect(md).toContain('kotools');
		expect(md).toContain('You can build this yourself');
		expect(md).toContain('Human in the loop');
		expect(md).toContain('https://doi.org/10.5281/zenodo.17629179');
		expect(md).not.toMatch(/[^\s|]—|—[^\s|]/);
	});
});
