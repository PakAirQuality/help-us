import { containsSourceSecretCode } from '$lib/signals';
import { getConfig, getPlatformEnv } from './config';
import { mintId } from './crypto';
import { getSqlAdapter, type SqlAdapter } from './sql';
import type { CheckedUrl } from './urlcheck';

export type CandidateStatus =
	| 'DRAFT'
	| 'STEP1_FAILED'
	| 'STEP1_PASSED'
	| 'STEP2_PASSED'
	| 'PENDING_HUMAN'
	| 'APPROVED_STEP3'
	| 'REJECTED'
	| 'COMPLETED';

export type PoolStage =
	| 'UNTRIAGED'
	| 'SHORTLIST'
	| 'INTERVIEW'
	| 'FUTURE_POOL'
	| 'HIRED'
	| 'ARCHIVED';

export const POOL_STAGES: readonly PoolStage[] = [
	'UNTRIAGED',
	'SHORTLIST',
	'INTERVIEW',
	'FUTURE_POOL',
	'HIRED',
	'ARCHIVED'
] as const;

export interface SubmittedLink extends CheckedUrl {
	why: string;
}

export interface CandidateRow {
	id: string;
	created_at: string;
	updated_at: string;
	step2_at: string | null;
	status: CandidateStatus;
	pool_stage: PoolStage;
	reviewer_notes: string | null;
	links_json: string;
	step1_score: number;
	step1_feedback: string;
	step1_internal_notes: string;
	name: string | null;
	email: string | null;
	github_url: string | null;
	linkedin_url: string | null;
	lens: string | null;
	problem: string | null;
	solution: string | null;
	repo_ref: string | null;
	step2_score: number | null;
	step2_internal_notes: string | null;
	inspected_devtools: number;
	cleared_sky: number;
	opened_notes: number;
	found_deck_egg: number;
	used_secret_code: number;
	human_question: string | null;
	ticket: string | null;
	approved_at: string | null;
	human_answer: string | null;
	why_air_pollution: string | null;
	why_word_count: number | null;
	cv_filename: string | null;
	cv_original_name: string | null;
	cv_size_bytes: number | null;
	completed_at: string | null;
}

let schemaReadyKey: string | null = null;
let schemaInitInFlight: Promise<void> | null = null;

export async function ensureDbSchema(): Promise<SqlAdapter> {
	const db = await getSqlAdapter();
	const key = getPlatformEnv()?.DB ? 'd1' : getConfig().dataDir;
	if (schemaReadyKey === key) return db;

	if (!schemaInitInFlight) {
		schemaInitInFlight = (async () => {
			await db.execStatements([
				`CREATE TABLE IF NOT EXISTS candidates (
					id TEXT PRIMARY KEY,
					created_at TEXT NOT NULL,
					updated_at TEXT NOT NULL,
					step2_at TEXT,
					status TEXT NOT NULL,
					pool_stage TEXT NOT NULL DEFAULT 'UNTRIAGED',
					reviewer_notes TEXT,
					links_json TEXT NOT NULL,
					step1_score INTEGER NOT NULL,
					step1_feedback TEXT NOT NULL,
					step1_internal_notes TEXT NOT NULL,
					name TEXT,
					email TEXT,
					github_url TEXT,
					linkedin_url TEXT,
					lens TEXT,
					problem TEXT,
					solution TEXT,
					repo_ref TEXT,
					step2_score INTEGER,
					step2_internal_notes TEXT,
					inspected_devtools INTEGER NOT NULL DEFAULT 0,
					cleared_sky INTEGER NOT NULL DEFAULT 0,
					opened_notes INTEGER NOT NULL DEFAULT 0,
					found_deck_egg INTEGER NOT NULL DEFAULT 0,
					used_secret_code INTEGER NOT NULL DEFAULT 0,
					human_question TEXT,
					ticket TEXT UNIQUE,
					approved_at TEXT,
					human_answer TEXT,
					why_air_pollution TEXT,
					why_word_count INTEGER,
					cv_filename TEXT,
					cv_original_name TEXT,
					cv_size_bytes INTEGER,
					completed_at TEXT
				)`,
				`CREATE INDEX IF NOT EXISTS idx_candidates_status ON candidates(status, updated_at DESC)`,
				`CREATE INDEX IF NOT EXISTS idx_candidates_ticket ON candidates(ticket)`
			]);

			const cols = new Set(
				(await db.all<{ name: string }>(`PRAGMA table_info(candidates)`)).map((c) => c.name)
			);
			const migrations: string[] = [];
			if (!cols.has('found_deck_egg')) {
				migrations.push(
					`ALTER TABLE candidates ADD COLUMN found_deck_egg INTEGER NOT NULL DEFAULT 0`
				);
			}
			if (!cols.has('step2_at')) {
				migrations.push(`ALTER TABLE candidates ADD COLUMN step2_at TEXT`);
			}
			if (!cols.has('pool_stage')) {
				migrations.push(
					`ALTER TABLE candidates ADD COLUMN pool_stage TEXT NOT NULL DEFAULT 'UNTRIAGED'`
				);
			}
			if (!cols.has('reviewer_notes')) {
				migrations.push(`ALTER TABLE candidates ADD COLUMN reviewer_notes TEXT`);
			}
			if (!cols.has('used_secret_code')) {
				migrations.push(
					`ALTER TABLE candidates ADD COLUMN used_secret_code INTEGER NOT NULL DEFAULT 0`
				);
			}
			if (!cols.has('linkedin_url')) {
				migrations.push(`ALTER TABLE candidates ADD COLUMN linkedin_url TEXT`);
			}
			if (migrations.length > 0) {
				await db.execStatements(migrations);
			}
			schemaReadyKey = key;
		})().finally(() => {
			schemaInitInFlight = null;
		});
	}

	await schemaInitInFlight;
	return db;
}

export async function getCandidateById(id: string): Promise<CandidateRow | null> {
	const db = await ensureDbSchema();
	return db.first<CandidateRow>(`SELECT * FROM candidates WHERE id = ?`, id);
}

export async function getCandidateByTicket(ticket: string): Promise<CandidateRow | null> {
	const db = await ensureDbSchema();
	return db.first<CandidateRow>(`SELECT * FROM candidates WHERE ticket = ?`, ticket);
}

export async function upsertStep1Attempt(params: {
	existingDraftId?: string | null;
	passed: boolean;
	links: SubmittedLink[];
	score: number;
	feedback: string;
	internalNotes: string;
	inspectedDevtools: boolean;
	clearedSky: boolean;
	openedNotes: boolean;
	foundDeckEgg?: boolean;
}): Promise<string> {
	const db = await ensureDbSchema();
	const now = new Date().toISOString();
	const nextStatus: CandidateStatus = params.passed ? 'STEP1_PASSED' : 'STEP1_FAILED';
	const hasSecret = containsSourceSecretCode(...params.links.flatMap((l) => [l.url, l.why]));

	if (params.existingDraftId) {
		const existing = await getCandidateById(params.existingDraftId);
		if (
			existing &&
			(existing.status === 'DRAFT' ||
				existing.status === 'STEP1_FAILED' ||
				existing.status === 'STEP1_PASSED')
		) {
			const finalStatus: CandidateStatus =
				existing.status === 'STEP1_PASSED' && !params.passed ? 'STEP1_PASSED' : nextStatus;
			await db.run(
				`UPDATE candidates
				 SET updated_at = ?,
				     status = ?,
				     links_json = ?,
				     step1_score = ?,
				     step1_feedback = ?,
				     step1_internal_notes = ?,
				     inspected_devtools = MAX(inspected_devtools, ?),
				     cleared_sky = MAX(cleared_sky, ?),
				     opened_notes = MAX(opened_notes, ?),
				     found_deck_egg = MAX(found_deck_egg, ?),
				     used_secret_code = MAX(used_secret_code, ?)
				 WHERE id = ?`,
				now,
				finalStatus,
				JSON.stringify(params.links),
				params.score,
				params.feedback,
				params.internalNotes,
				params.inspectedDevtools ? 1 : 0,
				params.clearedSky ? 1 : 0,
				params.openedNotes ? 1 : 0,
				params.foundDeckEgg ? 1 : 0,
				hasSecret ? 1 : 0,
				existing.id
			);
			return existing.id;
		}
	}

	const id = mintId();
	await db.run(
		`INSERT INTO candidates (
			id, created_at, updated_at, status, links_json,
			step1_score, step1_feedback, step1_internal_notes,
			inspected_devtools, cleared_sky, opened_notes, found_deck_egg, used_secret_code
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id,
		now,
		now,
		nextStatus,
		JSON.stringify(params.links),
		params.score,
		params.feedback,
		params.internalNotes,
		params.inspectedDevtools ? 1 : 0,
		params.clearedSky ? 1 : 0,
		params.openedNotes ? 1 : 0,
		params.foundDeckEgg ? 1 : 0,
		hasSecret ? 1 : 0
	);
	return id;
}

export async function saveCandidateDraft(params: {
	existingId?: string | null;
	links?: Array<{ url: string; why: string; title?: string | null; image?: string | null }>;
	name?: string | null;
	email?: string | null;
	githubUrl?: string | null;
	linkedinUrl?: string | null;
	lens?: string | null;
	problem?: string | null;
	solution?: string | null;
	repoRef?: string | null;
	inspectedDevtools?: boolean;
	clearedSky?: boolean;
	openedNotes?: boolean;
	foundDeckEgg?: boolean;
}): Promise<string | null> {
	const db = await ensureDbSchema();
	const now = new Date().toISOString();
	const linksJson = params.links ? JSON.stringify(params.links) : null;
	const hasSecret = containsSourceSecretCode(
		...(params.links?.flatMap((l) => [l.url, l.why]) ?? []),
		params.name,
		params.githubUrl,
		params.linkedinUrl,
		params.problem,
		params.solution,
		params.repoRef
	);

	if (params.existingId) {
		const existing = await getCandidateById(params.existingId);
		if (existing) {
			if (
				existing.status !== 'DRAFT' &&
				existing.status !== 'STEP1_FAILED' &&
				existing.status !== 'STEP1_PASSED' &&
				existing.status !== 'STEP2_PASSED'
			) {
				return existing.id;
			}
			await db.run(
				`UPDATE candidates
				 SET updated_at = ?,
				     links_json = CASE WHEN ? IS NOT NULL AND status IN ('DRAFT', 'STEP1_FAILED') THEN ? ELSE links_json END,
				     name = COALESCE(?, name),
				     email = COALESCE(?, email),
				     github_url = COALESCE(?, github_url),
				     linkedin_url = COALESCE(?, linkedin_url),
				     lens = COALESCE(?, lens),
				     problem = COALESCE(?, problem),
				     solution = COALESCE(?, solution),
				     repo_ref = COALESCE(?, repo_ref),
				     inspected_devtools = MAX(inspected_devtools, ?),
				     cleared_sky = MAX(cleared_sky, ?),
				     opened_notes = MAX(opened_notes, ?),
				     found_deck_egg = MAX(found_deck_egg, ?),
				     used_secret_code = MAX(used_secret_code, ?)
				 WHERE id = ?`,
				now,
				linksJson,
				linksJson,
				params.name ?? null,
				params.email ?? null,
				params.githubUrl ?? null,
				params.linkedinUrl ?? null,
				params.lens ?? null,
				params.problem ?? null,
				params.solution ?? null,
				params.repoRef ?? null,
				params.inspectedDevtools ? 1 : 0,
				params.clearedSky ? 1 : 0,
				params.openedNotes ? 1 : 0,
				params.foundDeckEgg ? 1 : 0,
				hasSecret ? 1 : 0,
				existing.id
			);
			return existing.id;
		}
	}

	const hasAnyContent =
		params.links?.some((l) => l.url.trim() || l.why.trim()) ||
		Boolean(
			params.name?.trim() ||
				params.email?.trim() ||
				params.githubUrl?.trim() ||
				params.linkedinUrl?.trim() ||
				params.problem?.trim() ||
				params.solution?.trim()
		);
	if (!hasAnyContent) return null;

	const id = mintId();
	await db.run(
		`INSERT INTO candidates (
			id, created_at, updated_at, status, links_json,
			step1_score, step1_feedback, step1_internal_notes,
			name, email, github_url, linkedin_url, lens, problem, solution, repo_ref,
			inspected_devtools, cleared_sky, opened_notes, found_deck_egg, used_secret_code
		) VALUES (?, ?, ?, 'DRAFT', ?, 0, '', '[auto-saved draft]', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id,
		now,
		now,
		linksJson ?? '[]',
		params.name ?? null,
		params.email ?? null,
		params.githubUrl ?? null,
		params.linkedinUrl ?? null,
		params.lens ?? null,
		params.problem ?? null,
		params.solution ?? null,
		params.repoRef ?? null,
		params.inspectedDevtools ? 1 : 0,
		params.clearedSky ? 1 : 0,
		params.openedNotes ? 1 : 0,
		params.foundDeckEgg ? 1 : 0,
		hasSecret ? 1 : 0
	);
	return id;
}

export async function saveStep3Draft(params: {
	ticket: string;
	humanAnswer: string | null;
	whyAirPollution: string | null;
	whyWordCount: number | null;
}): Promise<boolean> {
	const db = await ensureDbSchema();
	const now = new Date().toISOString();
	const hasSecret = containsSourceSecretCode(params.humanAnswer, params.whyAirPollution);
	const res = await db.run(
		`UPDATE candidates
		 SET updated_at = ?,
		     human_answer = ?,
		     why_air_pollution = ?,
		     why_word_count = ?,
		     used_secret_code = MAX(used_secret_code, ?)
		 WHERE ticket = ? AND status = 'APPROVED_STEP3'`,
		now,
		params.humanAnswer,
		params.whyAirPollution,
		params.whyWordCount,
		hasSecret ? 1 : 0,
		params.ticket
	);
	return res.changes > 0;
}

export async function saveStep2Submission(params: {
	id: string;
	name?: string | null;
	email?: string | null;
	githubUrl?: string | null;
	linkedinUrl?: string | null;
	lens: string;
	problem: string;
	solution: string;
	repoRef?: string | null;
	score: number;
	internalNotes: string;
	inspectedDevtools: boolean;
	clearedSky: boolean;
	openedNotes: boolean;
	foundDeckEgg?: boolean;
	awaitingOnPageStep3?: boolean;
}): Promise<boolean> {
	const db = await ensureDbSchema();
	const now = new Date().toISOString();
	const targetStatus: CandidateStatus = params.awaitingOnPageStep3
		? 'STEP2_PASSED'
		: 'PENDING_HUMAN';
	const hasSecret = containsSourceSecretCode(
		params.name,
		params.githubUrl,
		params.linkedinUrl,
		params.problem,
		params.solution,
		params.repoRef
	);
	const result = await db.run(
		`UPDATE candidates
		 SET updated_at = ?,
		     step2_at = COALESCE(step2_at, ?),
		     status = CASE WHEN status = 'COMPLETED' THEN 'COMPLETED' ELSE ? END,
		     name = COALESCE(?, name),
		     email = COALESCE(?, email),
		     github_url = COALESCE(?, github_url),
		     linkedin_url = COALESCE(?, linkedin_url),
		     lens = ?,
		     problem = ?,
		     solution = ?,
		     repo_ref = COALESCE(?, repo_ref),
		     step2_score = ?,
		     step2_internal_notes = ?,
		     inspected_devtools = MAX(inspected_devtools, ?),
		     cleared_sky = MAX(cleared_sky, ?),
		     opened_notes = MAX(opened_notes, ?),
		     found_deck_egg = MAX(found_deck_egg, ?),
		     used_secret_code = MAX(used_secret_code, ?)
		 WHERE id = ? AND status IN ('STEP1_PASSED', 'STEP2_PASSED', 'PENDING_HUMAN')`,
		now,
		now,
		targetStatus,
		params.name ?? null,
		params.email ?? null,
		params.githubUrl ?? null,
		params.linkedinUrl ?? null,
		params.lens,
		params.problem,
		params.solution,
		params.repoRef ?? null,
		params.score,
		params.internalNotes,
		params.inspectedDevtools ? 1 : 0,
		params.clearedSky ? 1 : 0,
		params.openedNotes ? 1 : 0,
		params.foundDeckEgg ? 1 : 0,
		hasSecret ? 1 : 0,
		params.id
	);
	return result.changes > 0;
}

export async function listAdminCandidates(): Promise<CandidateRow[]> {
	const db = await ensureDbSchema();
	return db.all<CandidateRow>(
		`SELECT * FROM candidates
		 WHERE status NOT IN ('DRAFT', 'STEP1_FAILED', 'STEP1_PASSED', 'STEP2_PASSED')
		 ORDER BY
		   CASE status
		     WHEN 'PENDING_HUMAN' THEN 0
		     WHEN 'COMPLETED' THEN 1
		     WHEN 'APPROVED_STEP3' THEN 2
		     ELSE 3
		   END,
		   updated_at DESC`
	);
}

export async function listInProgressCandidates(): Promise<CandidateRow[]> {
	const db = await ensureDbSchema();
	return db.all<CandidateRow>(
		`SELECT * FROM candidates
		 WHERE status IN ('STEP2_PASSED', 'STEP1_PASSED', 'STEP1_FAILED', 'DRAFT')
		 ORDER BY
		   CASE status
		     WHEN 'STEP2_PASSED' THEN 0
		     WHEN 'STEP1_PASSED' THEN 1
		     WHEN 'STEP1_FAILED' THEN 2
		     ELSE 3
		   END,
		   updated_at DESC
		 LIMIT 100`
	);
}

export async function approveCandidateForStep3(
	id: string,
	humanQuestion: string | null
): Promise<{ ticket: string; candidate: CandidateRow } | null> {
	const db = await ensureDbSchema();
	const existing = await getCandidateById(id);
	if (!existing) return null;
	const ticket = existing.ticket ?? mintId();
	const now = new Date().toISOString();
	await db.run(
		`UPDATE candidates
		 SET updated_at = ?,
		     status = CASE WHEN status = 'COMPLETED' THEN 'COMPLETED' ELSE 'APPROVED_STEP3' END,
		     human_question = ?,
		     ticket = ?,
		     approved_at = ?
		 WHERE id = ?`,
		now,
		humanQuestion?.trim() || null,
		ticket,
		now,
		id
	);
	const updated = await getCandidateById(id);
	return updated ? { ticket, candidate: updated } : null;
}

export async function rejectCandidate(id: string): Promise<boolean> {
	const db = await ensureDbSchema();
	const now = new Date().toISOString();
	const res = await db.run(
		`UPDATE candidates
		 SET updated_at = ?,
		     status = 'REJECTED',
		     pool_stage = CASE WHEN pool_stage = 'UNTRIAGED' THEN 'ARCHIVED' ELSE pool_stage END
		 WHERE id = ?`,
		now,
		id
	);
	return res.changes > 0;
}

export async function updateCandidatePoolMeta(params: {
	id: string;
	poolStage?: PoolStage;
	reviewerNotes?: string | null;
}): Promise<CandidateRow | null> {
	const db = await ensureDbSchema();
	const existing = await getCandidateById(params.id);
	if (!existing) return null;
	const nextStage: PoolStage =
		params.poolStage && POOL_STAGES.includes(params.poolStage)
			? params.poolStage
			: existing.pool_stage || 'UNTRIAGED';
	const nextNotes =
		params.reviewerNotes !== undefined
			? params.reviewerNotes?.trim() || null
			: existing.reviewer_notes;
	const now = new Date().toISOString();
	await db.run(
		`UPDATE candidates
		 SET updated_at = ?,
		     pool_stage = ?,
		     reviewer_notes = ?
		 WHERE id = ?`,
		now,
		nextStage,
		nextNotes,
		params.id
	);
	return getCandidateById(params.id);
}

export async function attachCandidateCv(params: {
	id: string;
	cvFilename: string;
	cvOriginalName: string;
	cvSizeBytes: number;
}): Promise<CandidateRow | null> {
	const db = await ensureDbSchema();
	const now = new Date().toISOString();
	const res = await db.run(
		`UPDATE candidates
		 SET updated_at = ?,
		     cv_filename = ?,
		     cv_original_name = ?,
		     cv_size_bytes = ?
		 WHERE id = ?`,
		now,
		params.cvFilename,
		params.cvOriginalName,
		params.cvSizeBytes,
		params.id
	);
	if (res.changes === 0) return null;
	return getCandidateById(params.id);
}

export async function createManualPoolCandidate(params: {
	name: string;
	email: string | null;
	githubUrl: string | null;
	linkedinUrl?: string | null;
	lens: string;
	poolStage: PoolStage;
	problem: string | null;
	whyAirPollution: string | null;
	reviewerNotes: string | null;
}): Promise<CandidateRow> {
	const db = await ensureDbSchema();
	const id = mintId();
	const now = new Date().toISOString();
	const stage: PoolStage = POOL_STAGES.includes(params.poolStage) ? params.poolStage : 'FUTURE_POOL';
	const wordCount = params.whyAirPollution?.trim()
		? params.whyAirPollution.trim().split(/\s+/).length
		: null;

	await db.run(
		`INSERT INTO candidates (
			id, created_at, updated_at, step2_at, completed_at,
			status, pool_stage, reviewer_notes,
			links_json, step1_score, step1_feedback, step1_internal_notes,
			name, email, github_url, linkedin_url, lens, problem, why_air_pollution, why_word_count
		) VALUES (?, ?, ?, ?, ?, 'COMPLETED', ?, ?, '[]', 0, 'Manual pool entry', '[added directly in /admin]', ?, ?, ?, ?, ?, ?, ?, ?)`,
		id,
		now,
		now,
		now,
		now,
		stage,
		params.reviewerNotes?.trim() || null,
		params.name.trim(),
		params.email?.trim() || null,
		params.githubUrl?.trim() || null,
		params.linkedinUrl?.trim() || null,
		params.lens || 'geospatial-ml',
		params.problem?.trim() || null,
		params.whyAirPollution?.trim() || null,
		wordCount
	);

	return (await getCandidateById(id))!;
}

export async function completeOnPageStep3Submission(params: {
	id: string;
	name: string;
	email: string;
	githubUrl: string | null;
	linkedinUrl?: string | null;
	repoRef: string | null;
	whyAirPollution: string;
	whyWordCount: number;
	cvFilename: string;
	cvOriginalName: string;
	cvSizeBytes: number;
	inspectedDevtools: boolean;
	clearedSky: boolean;
	openedNotes?: boolean;
	foundDeckEgg?: boolean;
}): Promise<CandidateRow | null> {
	const db = await ensureDbSchema();
	const now = new Date().toISOString();
	const hasSecret = containsSourceSecretCode(
		params.name,
		params.githubUrl,
		params.linkedinUrl,
		params.repoRef,
		params.whyAirPollution
	);
	const res = await db.run(
		`UPDATE candidates
		 SET updated_at = ?,
		     status = 'COMPLETED',
		     name = ?,
		     email = ?,
		     github_url = ?,
		     linkedin_url = ?,
		     repo_ref = COALESCE(?, repo_ref),
		     why_air_pollution = ?,
		     why_word_count = ?,
		     cv_filename = ?,
		     cv_original_name = ?,
		     cv_size_bytes = ?,
		     completed_at = COALESCE(completed_at, ?),
		     inspected_devtools = MAX(inspected_devtools, ?),
		     cleared_sky = MAX(cleared_sky, ?),
		     opened_notes = MAX(opened_notes, ?),
		     found_deck_egg = MAX(found_deck_egg, ?),
		     used_secret_code = MAX(used_secret_code, ?)
		 WHERE id = ? AND status IN ('STEP1_PASSED', 'STEP2_PASSED', 'PENDING_HUMAN', 'APPROVED_STEP3', 'COMPLETED')`,
		now,
		params.name,
		params.email,
		params.githubUrl ?? null,
		params.linkedinUrl ?? null,
		params.repoRef,
		params.whyAirPollution,
		params.whyWordCount,
		params.cvFilename,
		params.cvOriginalName,
		params.cvSizeBytes,
		now,
		params.inspectedDevtools ? 1 : 0,
		params.clearedSky ? 1 : 0,
		params.openedNotes ? 1 : 0,
		params.foundDeckEgg ? 1 : 0,
		hasSecret ? 1 : 0,
		params.id
	);
	if (res.changes === 0) return null;
	return getCandidateById(params.id);
}

/**
 * Fallback insert if a candidate's Step 1/draft cookie was cleared before Step 3 submit:
 * preserves their Step 3 essay, links, and uploaded CV instead of dropping the application.
 */
export async function createDirectCompletedSubmission(params: {
	id?: string;
	name: string;
	email: string;
	githubUrl: string | null;
	linkedinUrl?: string | null;
	lens?: string | null;
	problem?: string | null;
	solution?: string | null;
	repoRef: string | null;
	whyAirPollution: string;
	whyWordCount: number;
	cvFilename: string;
	cvOriginalName: string;
	cvSizeBytes: number;
	inspectedDevtools: boolean;
	clearedSky: boolean;
	openedNotes?: boolean;
	foundDeckEgg?: boolean;
}): Promise<CandidateRow> {
	const db = await ensureDbSchema();
	const id = params.id || mintId();
	const now = new Date().toISOString();
	const hasSecret = containsSourceSecretCode(
		params.name,
		params.githubUrl,
		params.linkedinUrl,
		params.problem,
		params.solution,
		params.repoRef,
		params.whyAirPollution
	);

	await db.run(
		`INSERT INTO candidates (
			id, created_at, updated_at, step2_at, completed_at,
			status, pool_stage, links_json,
			step1_score, step1_feedback, step1_internal_notes,
			name, email, github_url, linkedin_url, lens, problem, solution, repo_ref,
			why_air_pollution, why_word_count, cv_filename, cv_original_name, cv_size_bytes,
			inspected_devtools, cleared_sky, opened_notes, found_deck_egg, used_secret_code
		) VALUES (?, ?, ?, ?, ?, 'COMPLETED', 'UNTRIAGED', '[]', 6, 'Recovered Step 3 submission', '[direct Step 3 fallback — session cookie missing/expired]', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id,
		now,
		now,
		now,
		now,
		params.name,
		params.email,
		params.githubUrl ?? null,
		params.linkedinUrl ?? null,
		params.lens || 'geospatial-ml',
		params.problem || null,
		params.solution || null,
		params.repoRef,
		params.whyAirPollution,
		params.whyWordCount,
		params.cvFilename,
		params.cvOriginalName,
		params.cvSizeBytes,
		params.inspectedDevtools ? 1 : 0,
		params.clearedSky ? 1 : 0,
		params.openedNotes ? 1 : 0,
		params.foundDeckEgg ? 1 : 0,
		hasSecret ? 1 : 0
	);

	return (await getCandidateById(id))!;
}

export async function saveFollowupReply(params: {
	ticket: string;
	humanAnswer: string;
}): Promise<CandidateRow | null> {
	const db = await ensureDbSchema();
	const now = new Date().toISOString();
	const hasSecret = containsSourceSecretCode(params.humanAnswer);
	const res = await db.run(
		`UPDATE candidates
		 SET updated_at = ?,
		     status = 'COMPLETED',
		     human_answer = ?,
		     completed_at = COALESCE(completed_at, ?),
		     used_secret_code = MAX(used_secret_code, ?)
		 WHERE ticket = ? AND status IN ('APPROVED_STEP3', 'COMPLETED')`,
		now,
		params.humanAnswer.trim(),
		now,
		hasSecret ? 1 : 0,
		params.ticket
	);
	if (res.changes === 0) return null;
	return getCandidateByTicket(params.ticket);
}

export async function completeStep3Submission(params: {
	ticket: string;
	humanAnswer: string | null;
	whyAirPollution: string;
	whyWordCount: number;
	cvFilename: string;
	cvOriginalName: string;
	cvSizeBytes: number;
	inspectedDevtools: boolean;
	clearedSky: boolean;
	foundDeckEgg?: boolean;
}): Promise<CandidateRow | null> {
	const db = await ensureDbSchema();
	const now = new Date().toISOString();
	const hasSecret = containsSourceSecretCode(params.humanAnswer, params.whyAirPollution);
	const res = await db.run(
		`UPDATE candidates
		 SET updated_at = ?,
		     status = 'COMPLETED',
		     human_answer = ?,
		     why_air_pollution = ?,
		     why_word_count = ?,
		     cv_filename = ?,
		     cv_original_name = ?,
		     cv_size_bytes = ?,
		     completed_at = ?,
		     inspected_devtools = MAX(inspected_devtools, ?),
		     cleared_sky = MAX(cleared_sky, ?),
		     found_deck_egg = MAX(found_deck_egg, ?),
		     used_secret_code = MAX(used_secret_code, ?)
		 WHERE ticket = ? AND status IN ('APPROVED_STEP3', 'COMPLETED')`,
		now,
		params.humanAnswer,
		params.whyAirPollution,
		params.whyWordCount,
		params.cvFilename,
		params.cvOriginalName,
		params.cvSizeBytes,
		now,
		params.inspectedDevtools ? 1 : 0,
		params.clearedSky ? 1 : 0,
		params.foundDeckEgg ? 1 : 0,
		hasSecret ? 1 : 0,
		params.ticket
	);
	if (res.changes === 0) return null;
	return getCandidateByTicket(params.ticket);
}
