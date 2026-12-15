import { getConfig, getPlatformEnv } from './config';

export interface SqlAdapter {
	execStatements(statements: string[]): Promise<void>;
	first<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | null>;
	all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]>;
	run(sql: string, ...params: unknown[]): Promise<{ changes: number }>;
}

interface NodeSqliteStatement {
	get(...params: unknown[]): unknown;
	all(...params: unknown[]): unknown[];
	run(...params: unknown[]): { changes?: number | bigint };
}

interface NodeSqliteDatabase {
	exec(sql: string): void;
	prepare(sql: string): NodeSqliteStatement;
}

let cachedNodeDb: NodeSqliteDatabase | null = null;
let cachedNodeDir: string | null = null;

function sanitizeParams(params: unknown[]): unknown[] {
	return params.map((p) => (p === undefined ? null : p));
}

async function getNodeSqliteDb(): Promise<NodeSqliteDatabase> {
	const cfg = getConfig();
	const fsSpec = 'node:' + 'fs';
	const pathSpec = 'node:' + 'path';
	const sqliteSpec = 'node:' + 'sqlite';

	const fsMod = (await import(/* @vite-ignore */ fsSpec)) as typeof import('node:fs');
	const pathMod = (await import(/* @vite-ignore */ pathSpec)) as typeof import('node:path');

	const resolvedDir = pathMod.resolve(process.cwd(), cfg.dataDir);
	if (cachedNodeDb && cachedNodeDir === resolvedDir) {
		return cachedNodeDb;
	}

	fsMod.mkdirSync(resolvedDir, { recursive: true });
	const sqliteMod = (await import(/* @vite-ignore */ sqliteSpec)) as {
		DatabaseSync: new (path: string) => NodeSqliteDatabase;
	};
	const db = new sqliteMod.DatabaseSync(pathMod.join(resolvedDir, 'help-us.db'));
	db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');

	cachedNodeDb = db;
	cachedNodeDir = resolvedDir;
	return db;
}

export async function getSqlAdapter(): Promise<SqlAdapter> {
	const d1 = getPlatformEnv()?.DB;
	if (d1) {
		return {
			async execStatements(statements: string[]) {
				const stmts = statements.map((s) => s.trim()).filter(Boolean);
				if (stmts.length === 0) return;
				if (typeof d1.batch === 'function') {
					await d1.batch(stmts.map((s) => d1.prepare(s)));
				} else {
					for (const stmt of stmts) {
						await d1.prepare(stmt).run();
					}
				}
			},
			async first<T = Record<string, unknown>>(sql: string, ...params: unknown[]) {
				const row = await d1
					.prepare(sql)
					.bind(...sanitizeParams(params))
					.first<T>();
				return row ?? null;
			},
			async all<T = Record<string, unknown>>(sql: string, ...params: unknown[]) {
				const out = await d1
					.prepare(sql)
					.bind(...sanitizeParams(params))
					.all<T>();
				return out.results ?? [];
			},
			async run(sql: string, ...params: unknown[]) {
				const res = await d1
					.prepare(sql)
					.bind(...sanitizeParams(params))
					.run();
				return { changes: Number(res.meta?.changes ?? 0) };
			}
		};
	}

	const db = await getNodeSqliteDb();
	return {
		async execStatements(statements: string[]) {
			for (const stmt of statements) {
				const trimmed = stmt.trim();
				if (trimmed) db.exec(trimmed);
			}
		},
		async first<T = Record<string, unknown>>(sql: string, ...params: unknown[]) {
			const row = db.prepare(sql).get(...sanitizeParams(params)) as T | undefined;
			return row ?? null;
		},
		async all<T = Record<string, unknown>>(sql: string, ...params: unknown[]) {
			return db.prepare(sql).all(...sanitizeParams(params)) as unknown as T[];
		},
		async run(sql: string, ...params: unknown[]) {
			const res = db.prepare(sql).run(...sanitizeParams(params));
			return { changes: Number(res.changes ?? 0) };
		}
	};
}
