import type { RequestEvent } from '@sveltejs/kit';
import { building } from '$app/environment';
import { getRequestEvent } from '$app/server';
import { betterAuth } from 'better-auth';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import type { AdminAuthState } from '../../app';
import { getConfig } from './config';
import { verifyAdminSecret, verifyToken } from './crypto';

/**
 * Pure email + domain allowlist check for PAQI reviewers signing in with Google SSO.
 * Fails closed whenever email is missing, unverified, or both allowlists are empty.
 */
export function isAllowedAdminEmail(
	email: string | null | undefined,
	emailVerified: boolean | undefined = true,
	opts?: { allowedEmails?: string[]; allowedDomains?: string[] }
): boolean {
	if (!email || emailVerified === false) return false;
	const clean = email.trim().toLowerCase();
	const atIdx = clean.lastIndexOf('@');
	if (atIdx <= 0 || atIdx === clean.length - 1) return false;

	const cfg = opts ? null : getConfig();
	const allowedEmails = (opts?.allowedEmails ?? cfg?.adminAllowedEmails ?? []).map((e) =>
		e.trim().toLowerCase()
	);
	const allowedDomains = (opts?.allowedDomains ?? cfg?.adminAllowedDomains ?? []).map((d) =>
		d.trim().toLowerCase()
	);

	if (allowedEmails.length === 0 && allowedDomains.length === 0) {
		return false;
	}
	if (allowedEmails.includes(clean)) return true;

	const domain = clean.slice(atIdx + 1);
	return allowedDomains.includes(domain);
}

function createAuthInstance(params: {
	secret: string;
	baseURL: string;
	trustedOrigins: string[];
	googleEnabled: boolean;
	googleClientId: string;
	googleClientSecret: string;
	singleHd?: string;
}) {
	return betterAuth({
		appName: 'PAQI / Hawanama — help-us',
		secret: params.secret,
		baseURL: params.baseURL,
		basePath: '/api/auth',
		trustedOrigins: params.trustedOrigins,
		session: {
			cookieCache: {
				enabled: true,
				maxAge: 7 * 24 * 60 * 60,
				strategy: 'jwe',
				refreshCache: true
			}
		},
		account: {
			storeStateStrategy: 'cookie',
			storeAccountCookie: false
		},
		advanced: {
			ipAddress: {
				ipAddressHeaders: ['cf-connecting-ip']
			}
		},
		...(params.googleEnabled
			? {
					socialProviders: {
						google: {
							clientId: params.googleClientId,
							clientSecret: params.googleClientSecret,
							...(params.singleHd ? { hd: params.singleHd } : {})
						}
					}
				}
			: {}),
		plugins: [sveltekitCookies(getRequestEvent)]
	});
}

type AuthInstance = ReturnType<typeof createAuthInstance>;

let cachedAuthKey = '';
let cachedAuthInstance: AuthInstance | null = null;

export function getAuth(originOverride?: string): AuthInstance {
	const cfg = getConfig();
	const baseURL = (originOverride || cfg.publicSiteUrl || 'http://localhost:5173').replace(
		/\/+$/,
		''
	);
	const trustedOrigins = Array.from(
		new Set([cfg.publicSiteUrl, baseURL].filter((u) => Boolean(u)))
	);
	const googleEnabled = Boolean(cfg.googleClientId && cfg.googleClientSecret);
	const singleHd =
		cfg.adminAllowedDomains.length === 1 && cfg.adminAllowedEmails.length === 0
			? cfg.adminAllowedDomains[0]
			: undefined;

	const cacheKey = `${cfg.betterAuthSecret}:${baseURL}:${cfg.googleClientId}:${singleHd || ''}`;
	if (cachedAuthInstance && cachedAuthKey === cacheKey) {
		return cachedAuthInstance;
	}

	const instance = createAuthInstance({
		secret: cfg.betterAuthSecret,
		baseURL,
		trustedOrigins,
		googleEnabled,
		googleClientId: cfg.googleClientId,
		googleClientSecret: cfg.googleClientSecret,
		singleHd
	});

	cachedAuthInstance = instance;
	cachedAuthKey = cacheKey;
	return instance;
}

export async function resolveAdminAuth(
	event: Pick<RequestEvent, 'request' | 'cookies' | 'url' | 'locals'>
): Promise<AdminAuthState> {
	if (event.locals?.adminAuth) {
		return event.locals.adminAuth;
	}

	const cfg = getConfig();
	const googleConfigured = Boolean(cfg.googleClientId && cfg.googleClientSecret);
	let deniedEmail: string | null = null;

	if (!building && googleConfigured) {
		try {
			const session = await getAuth(event.url.origin).api.getSession({
				headers: event.request.headers
			});
			if (session?.user?.email) {
				if (isAllowedAdminEmail(session.user.email, session.user.emailVerified)) {
					const resolved: AdminAuthState = {
						authenticated: true,
						method: 'google',
						user: {
							name: session.user.name || session.user.email,
							email: session.user.email,
							image: session.user.image ?? null
						},
						deniedEmail: null,
						googleConfigured
					};
					if (event.locals) event.locals.adminAuth = resolved;
					return resolved;
				}
				deniedEmail = session.user.email;
			}
		} catch (err) {
			console.error('[help-us] Better Auth session check failed:', err);
		}
	}

	const cookieToken = verifyToken(event.cookies.get('hw_admin'), 'admin');
	const authHeader = event.request.headers.get('authorization');
	const bearerOk = Boolean(
		authHeader?.startsWith('Bearer ') && verifyAdminSecret(authHeader.slice(7))
	);

	const tokenAuthed = Boolean(cookieToken) || bearerOk;
	const resolved: AdminAuthState = {
		authenticated: tokenAuthed,
		method: tokenAuthed ? 'token' : null,
		user: null,
		deniedEmail,
		googleConfigured
	};
	if (event.locals) event.locals.adminAuth = resolved;
	return resolved;
}
