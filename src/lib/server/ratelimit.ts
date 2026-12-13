interface Bucket {
	timestamps: number[];
}

const buckets = new Map<string, Bucket>();

export function checkRateLimit(
	key: string,
	maxRequests: number,
	windowMs: number
): { allowed: boolean; retryAfterSec: number } {
	const now = Date.now();
	const cutoff = now - windowMs;
	const entry = buckets.get(key) ?? { timestamps: [] };
	entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);

	if (entry.timestamps.length >= maxRequests) {
		const oldest = entry.timestamps[0] ?? now;
		const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
		buckets.set(key, entry);
		return { allowed: false, retryAfterSec };
	}

	entry.timestamps.push(now);
	buckets.set(key, entry);

	// Periodic pruning so long-lived processes never leak keys
	if (buckets.size > 2000) {
		for (const [k, b] of buckets) {
			if (b.timestamps.every((ts) => ts <= cutoff)) buckets.delete(k);
		}
	}

	return { allowed: true, retryAfterSec: 0 };
}
