import { access, readFile, unlink, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { error, json } from '@sveltejs/kit';
import { mintId, verifyAdminSecret, verifyToken } from '$lib/server/crypto';
import { attachCandidateCv, getCandidateById, getUploadsDir } from '$lib/server/db';
import type { RequestHandler } from './$types';

const MAX_CV_BYTES = 5 * 1024 * 1024;
const MAX_MULTIPART_BYTES = 6 * 1024 * 1024;

function isAuthed(cookiesGet: (name: string) => string | undefined, authHeader: string | null) {
	return (
		Boolean(verifyToken(cookiesGet('hw_admin'), 'admin')) ||
		Boolean(authHeader?.startsWith('Bearer ') && verifyAdminSecret(authHeader.slice(7)))
	);
}

export const GET: RequestHandler = async ({ params, cookies, request, url }) => {
	if (!isAuthed((n) => cookies.get(n), request.headers.get('authorization'))) {
		throw error(401, 'Unauthorized');
	}

	const row = getCandidateById(params.id);
	if (!row || !row.cv_filename) {
		throw error(404, 'CV not found');
	}

	const safeName = basename(row.cv_filename);
	const fullPath = join(getUploadsDir(), safeName);
	try {
		await access(fullPath);
	} catch {
		throw error(404, 'Stored CV file missing');
	}

	const data = await readFile(fullPath);
	const datePrefix = (row.completed_at || row.created_at || '').slice(0, 10);
	const cleanCandidate = (row.name || row.id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
	const baseDownload = (row.cv_original_name || `${cleanCandidate}.pdf`).replace(
		/[^a-zA-Z0-9._-]/g,
		'_'
	);
	const downloadName = datePrefix ? `${datePrefix}_${baseDownload}` : baseDownload;
	const disposition = url.searchParams.get('download') === '1' ? 'attachment' : 'inline';

	return new Response(data, {
		headers: {
			'content-type': 'application/pdf',
			'content-disposition': `${disposition}; filename="${downloadName}"`,
			'x-content-type-options': 'nosniff',
			'cross-origin-resource-policy': 'same-origin',
			'content-security-policy':
				"default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; object-src 'self'; frame-ancestors 'self'",
			'cache-control': 'private, no-store'
		}
	});
};

// Allow PAQI reviewers in /admin to attach or update a candidate's PDF resume directly
export const POST: RequestHandler = async ({ params, cookies, request }) => {
	if (!isAuthed((n) => cookies.get(n), request.headers.get('authorization'))) {
		return json({ error: 'Unauthorized.' }, { status: 401 });
	}
	if (Number(request.headers.get('content-length') || 0) > MAX_MULTIPART_BYTES) {
		return json({ error: 'PDF exceeds the 5 MB limit.' }, { status: 413 });
	}

	const row = getCandidateById(params.id);
	if (!row) {
		return json({ error: 'Candidate not found.' }, { status: 404 });
	}

	let form: FormData;
	try {
		form = await request.formData();
	} catch {
		return json({ error: 'Expected multipart form upload.' }, { status: 400 });
	}

	const cvEntry = form.get('cv_file');
	if (!(cvEntry instanceof File) || cvEntry.size === 0) {
		return json({ error: 'Choose a PDF file (max 5 MB).' }, { status: 400 });
	}
	if (cvEntry.size > MAX_CV_BYTES) {
		return json({ error: 'PDF exceeds the 5 MB limit.' }, { status: 400 });
	}

	const buf = Buffer.from(await cvEntry.arrayBuffer());
	if (buf.subarray(0, 5).toString('ascii') !== '%PDF-') {
		return json({ error: 'File must be a valid PDF document.' }, { status: 400 });
	}

	const cleanId = basename(row.id).replace(/[^a-zA-Z0-9_-]/g, '');
	const safeStoredName = `${cleanId}_${mintId().slice(0, 8)}.pdf`;
	const uploadsDir = getUploadsDir();
	await writeFile(join(uploadsDir, safeStoredName), buf, { mode: 0o600 });
	if (row.cv_filename && row.cv_filename !== safeStoredName) {
		await unlink(join(uploadsDir, basename(row.cv_filename))).catch(() => {});
	}

	const updated = attachCandidateCv({
		id: row.id,
		cvFilename: safeStoredName,
		cvOriginalName: cvEntry.name.slice(0, 160),
		cvSizeBytes: buf.byteLength
	});

	return json({
		ok: Boolean(updated),
		cv_original_name: updated?.cv_original_name,
		cv_size_bytes: updated?.cv_size_bytes
	});
};
