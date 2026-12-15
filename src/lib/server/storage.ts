import { getConfig, getPlatformEnv } from './config';

function sanitizeKey(rawKey: string): string {
	return rawKey.replace(/^.*[/\\]/, '').replace(/[^a-zA-Z0-9._-]/g, '_');
}

async function getLocalUploadsPaths(filename: string) {
	const fsPromSpec = 'node:' + 'fs/promises';
	const pathSpec = 'node:' + 'path';
	const fsProm = (await import(/* @vite-ignore */ fsPromSpec)) as typeof import('node:fs/promises');
	const pathMod = (await import(/* @vite-ignore */ pathSpec)) as typeof import('node:path');
	const dir = pathMod.resolve(process.cwd(), getConfig().dataDir, 'uploads');
	return { fsProm, dir, fullPath: pathMod.join(dir, sanitizeKey(filename)) };
}

export async function putCvFile(
	filename: string,
	bytes: Uint8Array,
	contentType = 'application/octet-stream'
): Promise<void> {
	const key = sanitizeKey(filename);
	const bucket = getPlatformEnv()?.UPLOADS;
	if (bucket) {
		await bucket.put(key, bytes, {
			httpMetadata: { contentType }
		});
		return;
	}

	const { fsProm, dir, fullPath } = await getLocalUploadsPaths(key);
	await fsProm.mkdir(dir, { recursive: true });
	await fsProm.writeFile(fullPath, bytes, { mode: 0o600 });
}

export async function getCvFile(filename: string): Promise<Uint8Array | null> {
	const key = sanitizeKey(filename);
	const bucket = getPlatformEnv()?.UPLOADS;
	if (bucket) {
		const obj = await bucket.get(key);
		if (!obj) return null;
		return new Uint8Array(await obj.arrayBuffer());
	}

	const { fsProm, fullPath } = await getLocalUploadsPaths(key);
	try {
		const buf = await fsProm.readFile(fullPath);
		return new Uint8Array(buf);
	} catch {
		return null;
	}
}

export async function deleteCvFile(filename: string): Promise<void> {
	const key = sanitizeKey(filename);
	const bucket = getPlatformEnv()?.UPLOADS;
	if (bucket) {
		await bucket.delete(key).catch(() => {});
		return;
	}

	const { fsProm, fullPath } = await getLocalUploadsPaths(key);
	await fsProm.unlink(fullPath).catch(() => {});
}

export async function putPdf(filename: string, bytes: Uint8Array): Promise<void> {
	return putCvFile(filename, bytes, 'application/pdf');
}

export async function getPdf(filename: string): Promise<Uint8Array | null> {
	return getCvFile(filename);
}

export async function deletePdf(filename: string): Promise<void> {
	return deleteCvFile(filename);
}
