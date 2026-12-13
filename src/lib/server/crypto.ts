import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { getConfig } from './config';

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
	if (!token || !token.includes('.')) return null;
	const [body, sig] = token.split('.');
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
	const expected = Buffer.from(getConfig().adminToken, 'utf8');
	const actual = Buffer.from(candidate.trim(), 'utf8');
	if (expected.length !== actual.length) return false;
	return timingSafeEqual(expected, actual);
}

export function mintId(): string {
	return randomUUID();
}
