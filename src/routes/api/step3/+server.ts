import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { json } from '@sveltejs/kit';
import { getConfig } from '$lib/server/config';
import { mintId, verifyToken } from '$lib/server/crypto';
import {
	completeStep3Submission,
	getCandidateByTicket,
	getUploadsDir
} from '$lib/server/db';
import { sendMail } from '$lib/server/mail';
import { checkRateLimit } from '$lib/server/ratelimit';
import type { RequestHandler } from './$types';

const MAX_CV_BYTES = 5 * 1024 * 1024; // 5 MB

function countWords(text: string): number {
	const trimmed = text.trim();
	if (!trimmed) return 0;
	return trimmed.split(/\s+/).length;
}

export const POST: RequestHandler = async ({ request, cookies, getClientAddress }) => {
	let ip = 'local';
	try {
		ip = getClientAddress();
	} catch {
		// Ignore when unavailable in tests
	}
	const rl = checkRateLimit(`step3:${ip}`, 10, 60 * 60 * 1000);
	if (!rl.allowed) {
		return json(
			{ error: `Too many upload attempts. Retry in ${rl.retryAfterSec}s.` },
			{ status: 429 }
		);
	}

	let form: FormData;
	try {
		form = await request.formData();
	} catch {
		return json({ error: 'Expected multipart form submission.' }, { status: 400 });
	}

	const ticket = String(form.get('ticket') || '').trim();
	if (!ticket) {
		return json({ error: 'Missing magic-link ticket.' }, { status: 400 });
	}

	const candidate = getCandidateByTicket(ticket);
	if (!candidate || (candidate.status !== 'APPROVED_STEP3' && candidate.status !== 'COMPLETED')) {
		return json({ error: 'Invalid or unapproved ticket.' }, { status: 403 });
	}

	const humanAnswerRaw = String(form.get('human_answer') || '').trim();
	if (candidate.human_question && !humanAnswerRaw) {
		return json({ error: "Please reply to PAQI's follow-up question above." }, { status: 400 });
	}

	const whyAirPollution = String(form.get('why_air_pollution') || '').trim();
	const wordCount = countWords(whyAirPollution);
	if (wordCount < 50 || wordCount > 230) {
		return json(
			{
				error: `Keep your note between 50 and 230 words (target ~200 words; ${wordCount} entered).`
			},
			{ status: 400 }
		);
	}

	const cvEntry = form.get('cv_file');
	if (!(cvEntry instanceof File) || cvEntry.size === 0) {
		return json({ error: 'Attach your CV or portfolio summary as a PDF (max 5 MB).' }, { status: 400 });
	}
	if (cvEntry.size > MAX_CV_BYTES) {
		return json({ error: 'PDF exceeds the 5 MB limit.' }, { status: 400 });
	}

	const buf = Buffer.from(await cvEntry.arrayBuffer());
	// Verify %PDF- magic header rather than trusting client MIME type alone
	if (buf.subarray(0, 5).toString('ascii') !== '%PDF-') {
		return json({ error: 'Uploaded file must be a valid PDF document.' }, { status: 400 });
	}

	const safeStoredName = `${candidate.id}_${mintId().slice(0, 8)}.pdf`;
	const destPath = join(getUploadsDir(), safeStoredName);
	writeFileSync(destPath, buf);

	const inspectedDevtools = Boolean(verifyToken(cookies.get('hw_inspect'), 'inspect'));
	const clearedSky = Boolean(verifyToken(cookies.get('hw_sky'), 'sky'));
	const foundDeckEgg = Boolean(verifyToken(cookies.get('hw_deck_egg'), 'deck_egg'));

	const updated = completeStep3Submission({
		ticket,
		humanAnswer: humanAnswerRaw || null,
		whyAirPollution,
		whyWordCount: wordCount,
		cvFilename: safeStoredName,
		cvOriginalName: cvEntry.name.slice(0, 160),
		cvSizeBytes: buf.byteLength,
		inspectedDevtools,
		clearedSky,
		foundDeckEgg
	});

	if (!updated) {
		return json({ error: 'Could not save final submission.' }, { status: 500 });
	}

	const cfg = getConfig();
	if (cfg.notifyEmail) {
		sendMail({
			to: cfg.notifyEmail,
			subject: `[PAQI help-us] COMPLETED Step 3 from ${updated.name}`,
			text: [
				`${updated.name} (${updated.email}) completed Step 3.`,
				`Work URL: ${updated.github_url}`,
				updated.human_question ? `\nQuestion asked: ${updated.human_question}\nReply: ${humanAnswerRaw}` : '',
				`\n--- Why clean air (${wordCount} words) ---\n${whyAirPollution}`,
				`\nView full dossier & PDF in /admin: ${cfg.publicSiteUrl}/admin`
			]
				.filter(Boolean)
				.join('\n')
		}).catch((err) => console.error('[help-us] step3 notify failed:', err));
	}

	return json({
		ok: true,
		message: 'Application complete. Thank you — we read every final note and CV carefully.'
	});
};
