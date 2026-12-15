/**
 * Minimal structural Cloudflare Workers runtime interfaces so D1, R2, and Worker
 * env vars typecheck cleanly without conflicting with @types/node in Vitest.
 */
export interface D1PreparedStatement {
	bind(...values: unknown[]): D1PreparedStatement;
	first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
	all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
	run(): Promise<{ meta?: { changes?: number } }>;
}

export interface D1Database {
	prepare(query: string): D1PreparedStatement;
	exec(query: string): Promise<unknown>;
	batch?(statements: D1PreparedStatement[]): Promise<unknown[]>;
}

export interface R2ObjectBody {
	arrayBuffer(): Promise<ArrayBuffer>;
	size?: number;
}

export interface R2Bucket {
	put(
		key: string,
		value: ArrayBuffer | ArrayBufferView | ReadableStream | string | Blob,
		options?: { httpMetadata?: { contentType?: string } }
	): Promise<unknown>;
	get(key: string): Promise<R2ObjectBody | null>;
	delete(keys: string | string[]): Promise<void>;
}

export interface CfEmailAddress {
	email: string;
	name?: string;
}

export interface CfEmailMessage {
	from: string | CfEmailAddress;
	to: string | string[] | CfEmailAddress | Array<string | CfEmailAddress>;
	replyTo?: string | CfEmailAddress;
	subject: string;
	text?: string;
	html?: string;
}

export interface CfEmailBinding {
	send(message: CfEmailMessage): Promise<{ messageId?: string } | void>;
}

export interface CfExecutionContext {
	waitUntil(promise: Promise<unknown>): void;
}

export interface CfPlatformEnv {
	DB?: D1Database;
	UPLOADS?: R2Bucket;
	EMAIL?: CfEmailBinding;
	NODE_ENV?: string;
	PUBLIC_SITE_URL?: string;
	GEMINI_API_KEY?: string;
	GOOGLE_API_KEY?: string;
	GEMINI_MODEL?: string;
	ADMIN_TOKEN?: string;
	SESSION_SECRET?: string;
	BETTER_AUTH_SECRET?: string;
	GOOGLE_CLIENT_ID?: string;
	GOOGLE_CLIENT_SECRET?: string;
	ADMIN_ALLOWED_DOMAINS?: string;
	ADMIN_ALLOWED_EMAILS?: string;
	DATA_DIR?: string;
	HAWANAMA_API_BASE?: string;
	NOTIFY_EMAIL?: string;
	MAIL_FROM?: string;
	BREVO_API_KEY?: string;
	RESEND_API_KEY?: string;
	TRUST_PROXY?: string;
	[key: string]: unknown;
}

export interface CfPlatform {
	env?: CfPlatformEnv;
	ctx?: CfExecutionContext;
	context?: CfExecutionContext;
}
