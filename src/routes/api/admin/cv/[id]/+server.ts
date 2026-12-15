import { error, json } from '@sveltejs/kit';
import { resolveAdminAuth } from '$lib/server/auth';
import { mintId } from '$lib/server/crypto';
import { attachCandidateCv, getCandidateById } from '$lib/server/db';
import { deletePdf, getPdf, putPdf } from '$lib/server/storage';
import type { RequestHandler } from './$types';

const MAX_CV_BYTES = 5 * 1024 * 1024;
const MAX_MULTIPART_BYTES = 6 * 1024 * 1024;

export const GET: RequestHandler = async (event) => {
	const auth = await resolveAdminAuth(event);
	if (!auth.authenticated) {
		throw error(401, 'Unauthorized');
	}

	const row = await getCandidateById(event.params.id);
	if (!row || !row.cv_filename) {
		throw error(404, 'CV not found');
	}

	const data = await getPdf(row.cv_filename);
	if (!data) {
		throw error(404, 'Stored CV file missing');
	}

	const datePrefix = (row.completed_at || row.created_at || '').slice(0, 10);
	const cleanCandidate = (row.name || row.id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
	const baseDownload = (row.cv_original_name || `${cleanCandidate}.pdf`).replace(
		/[^a-zA-Z0-9._-]/g,
		'_'
	);
	const downloadName = datePrefix ? `${datePrefix}_${baseDownload}` : baseDownload;
	const disposition = event.url.searchParams.get('download') === '1' ? 'attachment' : 'inline';

	return new Response(new Uint8Array(data), {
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
export const POST: RequestHandler = async (event) => {
	const auth = await resolveAdminAuth(event);
	if (!auth.authenticated) {
		return json({ error: 'Unauthorized.' }, { status: 401 });
	}
	if (Number(event.request.headers.get('content-length') || 0) > MAX_MULTIPART_BYTES) {
		return json({ error: 'PDF exceeds the 5 MB limit.' }, { status: 413 });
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
		return json({ error: 'Choose a PDF file (max 5 MB).' }, { status: 400 });
	}
	if (cvEntry.size > MAX_CV_BYTES) {
		return json({ error: 'PDF exceeds the 5 MB limit.' }, { status: 400 });
	}

	const bytes = new Uint8Array(await cvEntry.arrayBuffer());
	if (
		bytes.byteLength < 5 ||
		bytes[0] !== 0x25 ||
		bytes[1] !== 0x50 ||
		bytes[2] !== 0x44 ||
		bytes[3] !== 0x46 ||
		bytes[4] !== 0x2d
	) {
		return json({ error: 'File must be a valid PDF document.' }, { status: 400 });
	}

	const cleanId = row.id.replace(/[^a-zA-Z0-9_-]/g, '');
	const safeStoredName = `${cleanId}_${mintId().slice(0, 8)}.pdf`;
	await putPdf(safeStoredName, bytes);
	if (row.cv_filename && row.cv_filename !== safeStoredName) {
		await deletePdf(row.cv_filename);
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
