export const SOURCE_SECRET_CODE = 'WARONSMOG';

const SOURCE_SECRET_RE = /\bwar[\s_-]*on[\s_-]*smog\b/i;

/**
 * Detects whether an applicant included the HTML-source attention-to-detail code
 * (`WARONSMOG`) anywhere in their submitted or drafted application fields.
 */
export function containsSourceSecretCode(...fields: Array<string | null | undefined>): boolean {
	for (const field of fields) {
		if (typeof field === 'string' && SOURCE_SECRET_RE.test(field)) {
			return true;
		}
	}
	return false;
}
