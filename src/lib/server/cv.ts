export const MAX_CV_BYTES = 5 * 1024 * 1024;
export const MAX_MULTIPART_BYTES = 6 * 1024 * 1024;

export const BLOCKED_CV_EXTENSIONS = new Set([
	'.exe',
	'.dll',
	'.msi',
	'.bat',
	'.cmd',
	'.sh',
	'.com',
	'.scr',
	'.app',
	'.dmg',
	'.pkg',
	'.js',
	'.mjs',
	'.cjs',
	'.ps1',
	'.vbs'
]);

const TEXT_PREVIEW_EXTENSIONS = new Set([
	'.md',
	'.markdown',
	'.txt',
	'.html',
	'.htm',
	'.tex',
	'.json',
	'.yaml',
	'.yml',
	'.csv',
	'.xml',
	'.rst',
	'.org'
]);

const IMAGE_PREVIEW_TYPES: Record<string, string> = {
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp'
};

const STORAGE_MIME_BY_EXT: Record<string, string> = {
	'.pdf': 'application/pdf',
	'.md': 'text/markdown; charset=utf-8',
	'.markdown': 'text/markdown; charset=utf-8',
	'.txt': 'text/plain; charset=utf-8',
	'.html': 'text/html; charset=utf-8',
	'.htm': 'text/html; charset=utf-8',
	'.tex': 'text/plain; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.yaml': 'text/plain; charset=utf-8',
	'.yml': 'text/plain; charset=utf-8',
	'.csv': 'text/csv; charset=utf-8',
	'.xml': 'text/plain; charset=utf-8',
	'.rst': 'text/plain; charset=utf-8',
	'.org': 'text/plain; charset=utf-8',
	'.rtf': 'application/rtf',
	'.doc': 'application/msword',
	'.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
	'.odt': 'application/vnd.oasis.opendocument.text',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp'
};

export function isPdfBytes(bytes: Uint8Array): boolean {
	return (
		bytes.byteLength >= 5 &&
		bytes[0] === 0x25 &&
		bytes[1] === 0x50 &&
		bytes[2] === 0x44 &&
		bytes[3] === 0x46 &&
		bytes[4] === 0x2d
	);
}

function extractSafeExtension(filename: string): string {
	const clean = filename.trim().split(/[/\\]/).pop() || '';
	const match = clean.match(/(\.[a-zA-Z0-9]{1,10})$/);
	return match ? match[1].toLowerCase() : '';
}

function looksMostlyText(bytes: Uint8Array): boolean {
	const sampleLen = Math.min(bytes.byteLength, 2048);
	for (let i = 0; i < sampleLen; i++) {
		const b = bytes[i];
		if (b === 0) return false;
	}
	return true;
}

export interface CvFileMeta {
	ext: string;
	badgeLabel: string;
	storageContentType: string;
	inlinePreviewMode: 'pdf' | 'text' | 'image' | 'download';
	inlineContentType: string;
}

export function describeCvFile(filename: string, bytes?: Uint8Array): CvFileMeta {
	const ext = extractSafeExtension(filename);
	const badgeLabel = ext ? ext.slice(1).toUpperCase().slice(0, 8) : 'CV';
	const storageContentType = STORAGE_MIME_BY_EXT[ext] || 'application/octet-stream';

	if (ext === '.pdf' && (!bytes || isPdfBytes(bytes))) {
		return {
			ext,
			badgeLabel,
			storageContentType: 'application/pdf',
			inlinePreviewMode: 'pdf',
			inlineContentType: 'application/pdf'
		};
	}

	if (TEXT_PREVIEW_EXTENSIONS.has(ext)) {
		return {
			ext,
			badgeLabel,
			storageContentType,
			inlinePreviewMode: 'text',
			// Never serve candidate-uploaded .html/.htm/.xml inline as HTML on our origin
			inlineContentType: 'text/plain; charset=utf-8'
		};
	}

	if (ext in IMAGE_PREVIEW_TYPES) {
		const imgMime = IMAGE_PREVIEW_TYPES[ext];
		return {
			ext,
			badgeLabel,
			storageContentType: imgMime,
			inlinePreviewMode: 'image',
			inlineContentType: imgMime
		};
	}

	return {
		ext,
		badgeLabel,
		storageContentType,
		inlinePreviewMode: 'download',
		inlineContentType: 'application/octet-stream'
	};
}

export function validateCvUpload(
	originalName: string,
	bytes: Uint8Array
): { ok: true; ext: string; contentType: string } | { ok: false; error: string } {
	if (bytes.byteLength === 0) {
		return { ok: false, error: 'Uploaded file is empty (max 5 MB).' };
	}
	if (bytes.byteLength > MAX_CV_BYTES) {
		return { ok: false, error: 'File exceeds the 5 MB limit.' };
	}

	let ext = extractSafeExtension(originalName);
	if (BLOCKED_CV_EXTENSIONS.has(ext)) {
		return { ok: false, error: 'Executable/script files are not allowed for CV uploads.' };
	}

	if (!ext) {
		if (isPdfBytes(bytes)) {
			ext = '.pdf';
		} else if (looksMostlyText(bytes)) {
			ext = '.txt';
		} else {
			ext = '.bin';
		}
	}

	const meta = describeCvFile(`file${ext}`, bytes);
	return { ok: true, ext, contentType: meta.storageContentType };
}
