import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIRED_ORGS, CRAFT_REFERENCES, PAQI_REFERENCES } from '../src/lib/links';
import {
	approveCandidateForStep3,
	completeOnPageStep3Submission,
	listAdminCandidates,
	saveFollowupReply,
	saveStep2Submission,
	upsertStep1Attempt
} from '../src/lib/server/db';

const REPO_ROOT = resolve(import.meta.dirname, '..');

function collectSourceFiles(dir: string): string[] {
	const out: string[] = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (
			entry.name === 'node_modules' ||
			entry.name === '.svelte-kit' ||
			entry.name === 'build' ||
			entry.name === '.git'
		) {
			continue;
		}
		const full = join(dir, entry.name);
		if (entry.isDirectory()) {
			out.push(...collectSourceFiles(full));
		} else if (/\.(svelte|ts|js|md|html|css)$/.test(entry.name)) {
			out.push(full);
		}
	}
	return out;
}

describe('rebuild protocol: source, link, and copywriting guardrails', () => {
	it('keeps zero unspaced em dashes and zero "taste check" UI labels across src/ and docs', () => {
		const files = [
			...collectSourceFiles(join(REPO_ROOT, 'src')),
			...collectSourceFiles(join(REPO_ROOT, 'docs')),
			join(REPO_ROOT, 'README.md'),
			join(REPO_ROOT, 'AGENTS.md')
		];

		for (const fp of files) {
			const text = readFileSync(fp, 'utf8');
			const lines = text.split('\n');
			lines.forEach((line, idx) => {
				expect(
					/[^\s>|"'`(:]—|—[^\s<"'`),.:;]/.test(line),
					`Unspaced em dash in ${fp}:${idx + 1}: ${line.trim()}`
				).toBe(false);
			});

			if (fp.endsWith('.svelte') || fp.includes('/routes/')) {
				expect(
					/taste[- ]check/i.test(text),
					`Disallowed "taste check" phrasing in ${fp}`
				).toBe(false);
			}
			expect(/khalid omar/i.test(text), `Use "khalido.dev" instead of full name in ${fp}`).toBe(
				false
			);
		}
	});

	it('validates all curated reference URLs and priority ordering', () => {
		const allRefs = [...PAQI_REFERENCES, ...CRAFT_REFERENCES, ...ADMIRED_ORGS];
		for (const r of allRefs) {
			const primary = new URL(r.url);
			expect(primary.protocol).toBe('https:');
			if (r.secondaryUrl) {
				const secondary = new URL(r.secondaryUrl);
				expect(secondary.protocol).toBe('https:');
			}
		}

		expect(ADMIRED_ORGS[0]?.title).toBe('Our World in Data');
		expect(ADMIRED_ORGS[1]?.title).toBe('Climate TRACE');
		expect(ADMIRED_ORGS[2]?.title).toBe('Lauri Myllyvirta & CREA');
		expect(CRAFT_REFERENCES[CRAFT_REFERENCES.length - 1]?.author).toBe('khalido.dev');

		const appHtml = readFileSync(join(REPO_ROOT, 'src', 'app.html'), 'utf8');
		expect(appHtml).toContain('Since you got this far: please apply (#apply)');
		expect(appHtml).toContain('WARONSMOG');
		expect(appHtml).toContain('await hawanama.inspect()');

		// Repo convention: AGENTS.md (the rules) + docs/ (what the project knows)
		expect(existsSync(join(REPO_ROOT, 'AGENTS.md'))).toBe(true);
		expect(existsSync(join(REPO_ROOT, 'docs', 'README.md'))).toBe(true);
		expect(existsSync(join(REPO_ROOT, 'docs', 'architecture.md'))).toBe(true);
		expect(existsSync(join(REPO_ROOT, 'docs', 'security.md'))).toBe(true);
		expect(existsSync(join(REPO_ROOT, 'docs', 'deployment.md'))).toBe(true);
	});
});

describe('rebuild protocol: direct on-page 3-step completion + human shortlist follow-up', () => {
	let tempDir = '';

	beforeAll(() => {
		tempDir = mkdtempSync(join(tmpdir(), 'paqi-protocol-test-'));
		process.env.DATA_DIR = tempDir;
	});

	afterAll(() => {
		if (tempDir) rmSync(tempDir, { recursive: true, force: true });
	});

	it('completes Step 1 -> Step 2 -> on-page Step 3 -> shortlist follow-up question & reply', async () => {
		// Step 1 on page
		const id = await upsertStep1Attempt({
			passed: true,
			links: [
				{
					url: 'https://ourworldindata.org/air-pollution',
					normalizedUrl: 'https://ourworldindata.org/air-pollution',
					reachable: true,
					status: 200,
					botProtected: false,
					isBareHomepage: false,
					title: 'Air Pollution - Our World in Data',
					description: null,
					error: null,
					why: 'Clear open data on particulate health burden.'
				}
			],
			score: 8,
			feedback: 'Good picks.',
			internalNotes: 'Strong signal.',
			inspectedDevtools: false,
			clearedSky: true,
			openedNotes: true,
			foundDeckEgg: true
		});

		// Step 2 on page (open-ended, unlocks Step 3 right on the page without needing email/CV yet)
		const s2 = await saveStep2Submission({
			id,
			lens: 'atmospheric-modelling',
			problem: 'Explore winter inversion depth vs black carbon transport toward northern glaciers.',
			solution: 'Combine ERA5 boundary-layer height with TROPOMI aerosol layer height and ground checks.',
			score: 9,
			internalNotes: 'Strong atmospheric physics framing.',
			inspectedDevtools: false,
			clearedSky: true,
			openedNotes: true,
			foundDeckEgg: true,
			awaitingOnPageStep3: true
		});
		expect(s2).toBe(true);
		// While in STEP2_PASSED (before Step 3 submit), candidate is still in-progress rather than submitted
		expect(await listAdminCandidates()).toHaveLength(0);

		// Step 3 filled directly on the same page (including WARONSMOG from HTML source inspection)
		const completed = await completeOnPageStep3Submission({
			id,
			name: 'Zainab Malik',
			email: 'zainab@example.org',
			githubUrl: 'https://github.com/zainab-example',
			repoRef: 'WARONSMOG',
			whyAirPollution: 'Living through winter inversions in Punjab pushed me into atmospheric physics...',
			whyWordCount: 158,
			cvFilename: `${id}_cv.pdf`,
			cvOriginalName: 'zainab_cv.pdf',
			cvSizeBytes: 96_000,
			inspectedDevtools: false,
			clearedSky: true,
			openedNotes: true,
			foundDeckEgg: true
		});
		expect(completed?.status).toBe('COMPLETED');
		expect(completed?.used_secret_code).toBe(1);
		expect(await listAdminCandidates()).toHaveLength(1);
		expect((await listAdminCandidates())[0]?.cv_original_name).toBe('zainab_cv.pdf');

		// PAQI shortlists Zainab in /admin and sends a custom follow-up question link
		const followup = await approveCandidateForStep3(
			id,
			'How would you validate ERA5 boundary-layer height against radiosonde or lidar profiles over Lahore?'
		);
		expect(followup?.ticket).toBeTruthy();

		// Zainab answers the follow-up question directly on /?ticket=... without re-uploading her CV
		const replied = await saveFollowupReply({
			ticket: followup!.ticket,
			humanAnswer: 'Cross-check against CALIPSO / EarthCARE backscatter profiles and airport soundings.'
		});
		expect(replied?.status).toBe('COMPLETED');
		expect(replied?.human_answer).toContain('EarthCARE');
		expect(replied?.cv_original_name).toBe('zainab_cv.pdf');
	});
});
