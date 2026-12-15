import { error, json } from '@sveltejs/kit';
import { resolveAdminAuth } from '$lib/server/auth';
import { mintId } from '$lib/server/crypto';
import {
	describeCvFile,
	MAX_CV_BYTES,
	MAX_MULTIPART_BYTES,
	validateCvUpload
} from '$lib/server/cv';
import { attachCandidateCv, getCandidateById } from '$lib/server/db';
import { deleteCvFile, getCvFile, putCvFile } from '$lib/server/storage';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async (event) => {
	const auth = await resolveAdminAuth(event);
	if (!auth.authenticated) {
		throw error(401, 'Unauthorized');
	}

	const row = await getCandidateById(event.params.id);
	if (!row || !row.cv_filename) {
		throw error(404, 'CV not found');
	}

	const data = await getCvFile(row.cv_filename);
	if (!data) {
		throw error(404, 'Stored CV file missing');
	}

	const meta = describeCvFile(row.cv_original_name || row.cv_filename, data);
	const datePrefix = (row.completed_at || row.created_at || '').slice(0, 10);
	const cleanCandidate = (row.name || row.id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
	const fallbackName = `${cleanCandidate}${meta.ext || '.bin'}`;
	const baseDownload = (row.cv_original_name || fallbackName).replace(/[^a-zA-Z0-9._-]/g, '_');
	const downloadName = datePrefix ? `${datePrefix}_${baseDownload}` : baseDownload;

	const forceDownload =
		event.url.searchParams.get('download') === '1' || meta.inlinePreviewMode === 'download';
	const disposition = forceDownload ? 'attachment' : 'inline';
	const contentType = forceDownload
		? meta.storageContentType || 'application/octet-stream'
		: meta.inlineContentType;
	const csp =
		meta.inlinePreviewMode === 'pdf'
			? "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; object-src 'self'; frame-ancestors 'self'"
			: "default-src 'none'; sandbox";

	return new Response(new Uint8Array(data), {
		headers: {
			'content-type': contentType,
			'content-disposition': `${disposition}; filename="${downloadName}"`,
			'x-content-type-options': 'nosniff',
			'cross-origin-resource-policy': 'same-origin',
			'content-security-policy': csp,
			'cache-control': 'private, no-store'
		}
	});
};

// Allow PAQI reviewers in /admin to attach or update a candidate's CV file directly
export const POST: RequestHandler = async (event) => {
	const auth = await resolveAdminAuth(event);
	if (!auth.authenticated) {
		return json({ error: 'Unauthorized.' }, { status: 401 });
	}
	if (Number(event.request.headers.get('content-length') || 0) > MAX_MULTIPART_BYTES) {
		return json({ error: 'File exceeds the 5 MB limit.' }, { status: 413 });
	}

	const row = await getCandidateById(event.params.id);
	if (!row) {
		return json({ error: 'Candidate not found.' }, { status: 404 });
	}

	let form: FormData;
	try {
		form = await event.request.formData();
	} catch {
		return json({ error: 'Expected multipart form upload.' }, { status: 400 });
	}

	const cvEntry = form.get('cv_file');
	if (!(cvEntry instanceof File) || cvEntry.size === 0) {
		return json(
			{ error: 'Choose a CV file (PDF, MD, HTML, TXT, DOCX, etc. — max 5 MB).' },
			{ status: 400 }
		);
	}
	if (cvEntry.size > MAX_CV_BYTES) {
		return json({ error: 'File exceeds the 5 MB limit.' }, { status: 400 });
	}

	const bytes = new Uint8Array(await cvEntry.arrayBuffer());
	const checked = validateCvUpload(cvEntry.name, bytes);
	if (!checked.ok) {
		return json({ error: checked.error }, { status: 400 });
	}

	const cleanId = row.id.replace(/[^a-zA-Z0-9_-]/g, '');
	const safeStoredName = `${cleanId}_${mintId().slice(0, 8)}${checked.ext}`;
	await putCvFile(safeStoredName, bytes, checked.contentType);
	if (row.cv_filename && row.cv_filename !== safeStoredName) {
		await deleteCvFile(row.cv_filename);
	}

	const updated = await attachCandidateCv({
		id: row.id,
		cvFilename: safeStoredName,
		cvOriginalName: cvEntry.name.slice(0, 160),
		cvSizeBytes: bytes.byteLength
	});

	return json({
		ok: Boolean(updated),
		cv_original_name: updated?.cv_original_name,
		cv_size_bytes: updated?.cv_size_bytes
	});
};
