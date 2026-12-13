import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { error } from '@sveltejs/kit';
import { verifyAdminSecret, verifyToken } from '$lib/server/crypto';
import { getCandidateById, getUploadsDir } from '$lib/server/db';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, cookies, request }) => {
	const authed =
		Boolean(verifyToken(cookies.get('hw_admin'), 'admin')) ||
		(request.headers.get('authorization')?.startsWith('Bearer ') &&
			verifyAdminSecret(request.headers.get('authorization')!.slice(7)));

	if (!authed) {
		throw error(401, 'Unauthorized');
	}

	const row = getCandidateById(params.id);
	if (!row || !row.cv_filename) {
		throw error(404, 'CV not found');
	}

	const safeName = basename(row.cv_filename);
	const fullPath = join(getUploadsDir(), safeName);
	if (!existsSync(fullPath)) {
		throw error(404, 'Stored CV file missing');
	}

	const data = readFileSync(fullPath);
	const downloadName = (row.cv_original_name || `${row.id}.pdf`).replace(/[^a-zA-Z0-9._-]/g, '_');

	return new Response(data, {
		headers: {
			'content-type': 'application/pdf',
			'content-disposition': `inline; filename="${downloadName}"`,
			'cache-control': 'private, no-store'
		}
	});
};
