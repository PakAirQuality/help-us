import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { getConfig, isWeakOrDefaultSecret } from './config';

export interface SignedPayload {
	kind: 'draft' | 'step1' | 'inspect' | 'sky' | 'deck_egg' | 'admin';
	sub?: string;
	exp: number;
}

function b64urlEncode(input: Buffer | string): string {
	return Buffer.from(input).toString('base64url');
}

function b64urlDecode(input: string): string {
	return Buffer.from(input, 'base64url').toString('utf8');
}

export function signToken(payload: SignedPayload, secret = getConfig().sessionSecret): string {
	const body = b64urlEncode(JSON.stringify(payload));
	const sig = createHmac('sha256', secret).update(body).digest('base64url');
	return `${body}.${sig}`;
}

export function verifyToken(
	token: string | undefined | null,
	expectedKind: SignedPayload['kind'],
	secret = getConfig().sessionSecret
): SignedPayload | null {
	if (!token || token.length > 1024) return null;
	const dotIdx = token.indexOf('.');
	if (dotIdx <= 0 || token.indexOf('.', dotIdx + 1) !== -1) return null;
	const body = token.slice(0, dotIdx);
	const sig = token.slice(dotIdx + 1);
	if (!body || !sig) return null;

	const expectedSig = createHmac('sha256', secret).update(body).digest();
	const actualSig = Buffer.from(sig, 'base64url');
	if (expectedSig.length !== actualSig.length || !timingSafeEqual(expectedSig, actualSig)) {
		return null;
	}

	try {
		const parsed = JSON.parse(b64urlDecode(body)) as SignedPayload;
		if (parsed.kind !== expectedKind) return null;
		if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
		return parsed;
	} catch {
		return null;
	}
}

export function verifyAdminSecret(candidate: string | undefined | null): boolean {
	if (!candidate) return false;
	const cfg = getConfig();
	if (!cfg.adminToken) return false;
	// Fail closed in production if ADMIN_TOKEN was left at a known placeholder or < 16 chars
	if (cfg.isProd && isWeakOrDefaultSecret(cfg.adminToken)) {
		console.error(
			'[help-us] Refusing /admin authentication: ADMIN_TOKEN is unset or uses an insecure placeholder in production.'
		);
		return false;
	}

	// Compare fixed-width SHA-256 digests so secret length is never leaked via timing
	const expectedDigest = createHash('sha256').update(cfg.adminToken, 'utf8').digest();
	const actualDigest = createHash('sha256').update(candidate.trim(), 'utf8').digest();
	return timingSafeEqual(expectedDigest, actualDigest);
}

export function mintId(): string {
	return randomUUID();
}
