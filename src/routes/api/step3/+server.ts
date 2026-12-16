import { json } from '@sveltejs/kit';
import { getConfig } from '$lib/server/config';
import { mintId, verifyToken } from '$lib/server/crypto';
import { MAX_CV_BYTES, MAX_MULTIPART_BYTES, validateCvUpload } from '$lib/server/cv';
import {
	completeOnPageStep3Submission,
	completeStep3Submission,
	createDirectCompletedSubmission,
	getCandidateById,
	getCandidateByTicket,
	saveFollowupReply
} from '$lib/server/db';
import { getClientIp } from '$lib/server/ip';
import { sendMail } from '$lib/server/mail';
import { checkRateLimit } from '$lib/server/ratelimit';
import { deleteCvFile, putCvFile } from '$lib/server/storage';
import { normalizeUserUrl } from '$lib/url';
import type { RequestHandler } from './$types';

function countWords(text: string): number {
	const trimmed = text.trim();
	if (!trimmed) return 0;
	return trimmed.split(/\s+/).length;
}

async function validateAndStoreCv(
	candidateId: string,
	originalName: string,
	bytes: Uint8Array,
	previousFilename?: string | null
): Promise<{ storedName: string } | { error: string }> {
	const checked = validateCvUpload(originalName, bytes);
	if (!checked.ok) {
		return { error: checked.error };
	}
	const cleanId = candidateId.replace(/[^a-zA-Z0-9_-]/g, '');
	const safeStoredName = `${cleanId}_${mintId().slice(0, 8)}${checked.ext}`;
	await putCvFile(safeStoredName, bytes, checked.contentType);
	if (previousFilename && previousFilename !== safeStoredName) {
		await deleteCvFile(previousFilename);
	}
	return { storedName: safeStoredName };
}

export const POST: RequestHandler = async (event) => {
	const { request, cookies } = event;
	if (Number(request.headers.get('content-length') || 0) > MAX_MULTIPART_BYTES) {
		return json({ error: 'Upload exceeds the 5 MB file limit.' }, { status: 413 });
	}

	const ip = getClientIp(event);
	const rl = checkRateLimit(`step3:${ip}`, 12, 60 * 60 * 1000);
	if (!rl.allowed) {
		return json(
			{ error: `Too many submission attempts. Retry in ${rl.retryAfterSec}s.` },
			{ status: 429 }
		);
	}

	let form: FormData;
	try {
		form = await request.formData();
	} catch {
		return json({ error: 'Expected multipart form submission.' }, { status: 400 });
	}

	const inspectedDevtools = Boolean(verifyToken(cookies.get('hw_inspect'), 'inspect'));
	const clearedSky = Boolean(verifyToken(cookies.get('hw_sky'), 'sky'));
	const foundDeckEgg = Boolean(verifyToken(cookies.get('hw_deck_egg'), 'deck_egg'));
	const cfg = getConfig();

	// Branch 1: Ticket-based follow-up reply (or legacy magic-link Step 3 completion)
	const ticket = String(form.get('ticket') || '').trim();
	if (ticket) {
		const candidate = await getCandidateByTicket(ticket);
		if (!candidate || (candidate.status !== 'APPROVED_STEP3' && candidate.status !== 'COMPLETED')) {
			return json({ error: 'Invalid or unapproved follow-up link.' }, { status: 403 });
		}

		const humanAnswerRaw = String(form.get('human_answer') || '').trim();
		if (candidate.human_question && !humanAnswerRaw) {
			return json({ error: "Please reply to PAQI's follow-up question above." }, { status: 400 });
		}

		// If the candidate already completed their 200-word note & CV on the page earlier, just save their follow-up answer!
		const cvEntry = form.get('cv_file');
		const hasNewCv = cvEntry instanceof File && cvEntry.size > 0;
		if (candidate.cv_filename && candidate.why_air_pollution && !hasNewCv) {
			const updated = await saveFollowupReply({
				ticket,
				humanAnswer: humanAnswerRaw
			});
			if (!updated) {
				return json({ error: 'Could not save follow-up reply.' }, { status: 500 });
			}
			if (cfg.notifyEmail) {
				sendMail({
					to: cfg.notifyEmail,
					subject: `[PAQI help-us] Follow-up reply from ${updated.name}`,
					text: [
						`${updated.name} (${updated.email}) replied to your follow-up question.`,
						`Q: ${updated.human_question}`,
						`A: ${humanAnswerRaw}`,
						`\nView dossier & resume in /admin: ${cfg.publicSiteUrl}/admin`
					].join('\n')
				}).catch((err) => console.error('[help-us] followup notify failed:', err));
			}
			return json({
				ok: true,
				message: 'Reply saved. Thank you — our team will follow up directly by email.'
			});
		}

		const whyAirPollution =
			String(form.get('why_air_pollution') || '').trim() || candidate.why_air_pollution || '';
		const wordCount = countWords(whyAirPollution);
		if (wordCount < 15 || wordCount > 350) {
			return json(
				{
					error: `Keep your note between 15 and 350 words (target ~200 words; ${wordCount} entered).`
				},
				{ status: 400 }
			);
		}

		if (!(cvEntry instanceof File) || cvEntry.size === 0) {
			return json(
				{ error: 'Attach your CV or portfolio file (PDF, MD, HTML, TXT, DOCX, etc. — max 5 MB).' },
				{ status: 400 }
			);
		}
		if (cvEntry.size > MAX_CV_BYTES) {
			return json({ error: 'File exceeds the 5 MB limit.' }, { status: 400 });
		}

		const bytes = new Uint8Array(await cvEntry.arrayBuffer());
		const stored = await validateAndStoreCv(
			candidate.id,
			cvEntry.name,
			bytes,
			candidate.cv_filename
		);
		if ('error' in stored) {
			return json({ error: stored.error }, { status: 400 });
		}

		const updated = await completeStep3Submission({
			ticket,
			humanAnswer: humanAnswerRaw || null,
			whyAirPollution,
			whyWordCount: wordCount,
			cvFilename: stored.storedName,
			cvOriginalName: cvEntry.name.slice(0, 160),
			cvSizeBytes: bytes.byteLength,
			inspectedDevtools,
			clearedSky,
			foundDeckEgg
		});

		if (!updated) {
			return json({ error: 'Could not save final submission.' }, { status: 500 });
		}

		if (cfg.notifyEmail) {
			sendMail({
				to: cfg.notifyEmail,
				subject: `[PAQI help-us] Application completed by ${updated.name}`,
				text: [
					`${updated.name} (${updated.email}) completed Step 3.`,
					`Work URL: ${updated.github_url}`,
					updated.human_question
						? `\nQuestion asked: ${updated.human_question}\nReply: ${humanAnswerRaw}`
						: '',
					`\n--- Why clean air (${wordCount} words) ---\n${whyAirPollution}`,
					`\nView full dossier & CV in /admin: ${cfg.publicSiteUrl}/admin`
				]
					.filter(Boolean)
					.join('\n')
			}).catch((err) => console.error('[help-us] step3 notify failed:', err));
		}

		return json({
			ok: true,
			message: 'Application complete. Thank you — we read every note and CV carefully.'
		});
	}

	// Branch 2: Direct On-Page Step 3 Completion (unlocked right after Step 2 on the same page)
	const rawToken = String(form.get('session_token') || '').trim();
	const verified =
		(rawToken && verifyToken(rawToken, 'step1')) ||
		verifyToken(cookies.get('hw_step1'), 'step1') ||
		verifyToken(cookies.get('hw_draft'), 'draft');

	const existing = verified?.sub ? await getCandidateById(verified.sub) : null;

	const name = String(form.get('name') || '').trim();
	const email = String(form.get('email') || '')
		.trim()
		.toLowerCase();
	const githubUrlRaw = String(form.get('github_url') || '').trim();
	const linkedinUrlRaw = String(form.get('linkedin_url') || '').trim();
	const repoRefRaw = String(form.get('repo_ref') || '').trim();
	const repoRef = repoRefRaw ? repoRefRaw.slice(0, 300) : null;
	const openedNotes = String(form.get('opened_notes') || '') === 'true';

	if (!name || name.length > 120) {
		return json({ error: 'Enter your name.' }, { status: 400 });
	}
	if (email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
		return json({ error: 'Enter a valid email address so our team can reach you.' }, { status: 400 });
	}
	const githubUrl = githubUrlRaw ? normalizeUserUrl(githubUrlRaw, 400) : null;
	if (githubUrlRaw && !githubUrl) {
		return json(
			{ error: 'Enter a valid GitHub, portfolio, or work URL (e.g. github.com/you).' },
			{ status: 400 }
		);
	}
	const linkedinUrl = linkedinUrlRaw ? normalizeUserUrl(linkedinUrlRaw, 400) : null;
	if (linkedinUrlRaw && !linkedinUrl) {
		return json(
			{ error: 'Enter a valid LinkedIn URL (e.g. linkedin.com/in/you).' },
			{ status: 400 }
		);
	}
	if (!githubUrl && !linkedinUrl) {
		return json(
			{ error: 'Enter at least one link: GitHub / portfolio URL or LinkedIn URL.' },
			{ status: 400 }
		);
	}

	const whyAirPollution = String(form.get('why_air_pollution') || '').trim();
	const wordCount = countWords(whyAirPollution);
	if (wordCount < 15 || wordCount > 350) {
		return json(
			{
				error: `Keep your note between 15 and 350 words (target ~200 words; ${wordCount} entered).`
			},
			{ status: 400 }
		);
	}

	const cvEntry = form.get('cv_file');
	if (!(cvEntry instanceof File) || cvEntry.size === 0) {
		return json(
			{ error: 'Attach your CV or portfolio file (PDF, MD, HTML, TXT, DOCX, etc. — max 5 MB).' },
			{ status: 400 }
		);
	}
	if (cvEntry.size > MAX_CV_BYTES) {
		return json({ error: 'File exceeds the 5 MB limit.' }, { status: 400 });
	}

	const targetCandidateId = existing?.id || mintId();
	const bytes = new Uint8Array(await cvEntry.arrayBuffer());
	const stored = await validateAndStoreCv(
		targetCandidateId,
		cvEntry.name,
		bytes,
		existing?.cv_filename
	);
	if ('error' in stored) {
		return json({ error: stored.error }, { status: 400 });
	}

	let completed = existing
		? await completeOnPageStep3Submission({
				id: existing.id,
				name,
				email,
				githubUrl,
				linkedinUrl,
				repoRef,
				whyAirPollution,
				whyWordCount: wordCount,
				cvFilename: stored.storedName,
				cvOriginalName: cvEntry.name.slice(0, 160),
				cvSizeBytes: bytes.byteLength,
				inspectedDevtools,
				clearedSky,
				openedNotes,
				foundDeckEgg
			})
		: null;

	if (!completed) {
		const fallbackLens = String(form.get('lens') || '').trim().slice(0, 60) || existing?.lens || null;
		const fallbackProblem =
			String(form.get('problem') || '').trim().slice(0, 2500) || existing?.problem || null;
		const fallbackSolution =
			String(form.get('solution') || '').trim().slice(0, 3000) || existing?.solution || null;
		completed = await createDirectCompletedSubmission({
			id: existing ? undefined : targetCandidateId,
			name,
			email,
			githubUrl,
			linkedinUrl,
			lens: fallbackLens,
			problem: fallbackProblem,
			solution: fallbackSolution,
			repoRef,
			whyAirPollution,
			whyWordCount: wordCount,
			cvFilename: stored.storedName,
			cvOriginalName: cvEntry.name.slice(0, 160),
			cvSizeBytes: bytes.byteLength,
			inspectedDevtools,
			clearedSky,
			openedNotes,
			foundDeckEgg
		});
	}

	if (cfg.notifyEmail) {
		sendMail({
			to: cfg.notifyEmail,
			subject: `[PAQI help-us] New application from ${name} (${completed.lens || 'general'})`,
			text: [
				`Name:   ${name}`,
				`Email:  ${email}`,
				githubUrl ? `Work:   ${githubUrl}` : '',
				linkedinUrl ? `LinkedIn: ${linkedinUrl}` : '',
				`Lens:   ${completed.lens}`,
				`Scores: step1=${completed.step1_score}/10 | step2=${completed.step2_score ?? '—'}/10`,
				`Signals: WARONSMOG=${Boolean(completed.used_secret_code)} | devtools=${inspectedDevtools} | deck_trace=${foundDeckEgg} | sky=${clearedSky}`,
				'',
				'--- Step 2: What to build / explore ---',
				completed.problem || '',
				'',
				'--- Step 2: Approach & verification ---',
				completed.solution || '',
				'',
				`--- Step 3: Why air pollution (${wordCount} words) ---`,
				whyAirPollution,
				'',
				'--- Agent Triage ---',
				completed.step2_internal_notes || '',
				'',
				`Review dossier, CV & send follow-up question: ${cfg.publicSiteUrl}/admin`
			]
				.filter(Boolean)
				.join('\n')
		}).catch((err) => console.error('[help-us] notifyEmail failed:', err));
	}

	return json({
		ok: true,
		message:
			'Application received. A human on the PAQI team reads every completed dossier and resume directly — watch your email if we have a follow-up question.'
	});
};
