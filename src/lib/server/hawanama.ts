import { pm25ToAqi } from '$lib/aqi';
import { getConfig } from './config';

export interface CitySnapshot {
	city: string;
	label: string;
	stationCount: number;
	meanPm25: number | null;
	medianPm25: number | null;
	peakPm25: number | null;
	peakStation: string | null;
	minPm25: number | null;
	minStation: string | null;
	aqi: number | null;
}

export interface HawanamaLiveSnapshot {
	live: boolean;
	fetchedAt: string;
	sourceEndpoint: string;
	activeStations24h: number | null;
	activeCities24h: number | null;
	fires24h: number | null;
	nowcastSeries: number | null;
	cities: CitySnapshot[];
}

const TARGET_CITIES: Array<{ query: string; label: string }> = [
	{ query: 'Lahore', label: 'Lahore' },
	{ query: 'Karachi', label: 'Karachi' },
	{ query: 'Islamabad', label: 'Islamabad' },
	{ query: 'Peshawar', label: 'Peshawar' }
];

// Honest fallback captured from Hawanama API (never zero-filled; marked live: false if network offline)
const FALLBACK_SNAPSHOT: HawanamaLiveSnapshot = {
	live: false,
	fetchedAt: '2026-12-13T17:56:00Z',
	sourceEndpoint: 'https://hawanama.org (cached snapshot)',
	activeStations24h: 1499,
	activeCities24h: 566,
	fires24h: 741,
	nowcastSeries: 1508,
	cities: [
		{
			city: 'Lahore',
			label: 'Lahore',
			stationCount: 45,
			meanPm25: 245.9,
			medianPm25: 245.0,
			peakPm25: 432.0,
			peakStation: 'CERP Office',
			minPm25: 77.7,
			minStation: 'Egerton Road',
			aqi: 296
		},
		{
			city: 'Karachi',
			label: 'Karachi',
			stationCount: 18,
			meanPm25: 94.2,
			medianPm25: 89.5,
			peakPm25: 168.0,
			peakStation: 'Korangi Industrial',
			minPm25: 41.0,
			minStation: 'Clifton Block 2',
			aqi: 171
		},
		{
			city: 'Islamabad',
			label: 'Islamabad',
			stationCount: 14,
			meanPm25: 82.4,
			medianPm25: 78.0,
			peakPm25: 142.0,
			peakStation: 'I-9 Sector',
			minPm25: 34.5,
			minStation: 'Margalla Foothills',
			aqi: 165
		},
		{
			city: 'Peshawar',
			label: 'Peshawar',
			stationCount: 6,
			meanPm25: 176.5,
			medianPm25: 171.0,
			peakPm25: 248.0,
			peakStation: 'Hayatabad',
			minPm25: 118.0,
			minStation: 'University Town',
			aqi: 227
		}
	]
};

let cachedSnapshot: HawanamaLiveSnapshot | null = null;
let cacheExpiresAt = 0;
let refreshInFlight: Promise<HawanamaLiveSnapshot> | null = null;

interface RawStation {
	station_id?: string;
	station_name?: string;
	pm25_concentration?: number | null;
	aqi?: number | null;
}

function summarizeCity(query: string, label: string, stations: RawStation[]): CitySnapshot {
	const valid = stations
		.filter(
			(s): s is RawStation & { pm25_concentration: number } =>
				typeof s.pm25_concentration === 'number' &&
				Number.isFinite(s.pm25_concentration) &&
				s.pm25_concentration >= 0
		)
		.sort((a, b) => a.pm25_concentration - b.pm25_concentration);

	if (valid.length === 0) {
		return {
			city: query,
			label,
			stationCount: 0,
			meanPm25: null,
			medianPm25: null,
			peakPm25: null,
			peakStation: null,
			minPm25: null,
			minStation: null,
			aqi: null
		};
	}

	const sum = valid.reduce((acc, s) => acc + s.pm25_concentration, 0);
	const meanPm25 = Math.round((sum / valid.length) * 10) / 10;
	const mid = Math.floor(valid.length / 2);
	const medianPm25 =
		valid.length % 2 === 1
			? valid[mid].pm25_concentration
			: Math.round(((valid[mid - 1].pm25_concentration + valid[mid].pm25_concentration) / 2) * 10) /
				10;

	const minEntry = valid[0];
	const peakEntry = valid[valid.length - 1];

	return {
		city: query,
		label,
		stationCount: valid.length,
		meanPm25,
		medianPm25,
		peakPm25: peakEntry.pm25_concentration,
		peakStation: peakEntry.station_name || null,
		minPm25: minEntry.pm25_concentration,
		minStation: minEntry.station_name || null,
		aqi: pm25ToAqi(meanPm25)
	};
}

async function fetchLiveFromHawanama(): Promise<HawanamaLiveSnapshot> {
	const base = getConfig().hawanamaApiBase;
	const timeout = () => AbortSignal.timeout(7500);

	const [freshnessRes, ...cityResponses] = await Promise.allSettled([
		fetch(`${base}/health/freshness`, { signal: timeout() }),
		...TARGET_CITIES.map((c) =>
			fetch(`${base}/cities/${encodeURIComponent(c.query)}/current`, { signal: timeout() })
		)
	]);

	let activeStations24h: number | null = null;
	let activeCities24h: number | null = null;
	let fires24h: number | null = null;
	let nowcastSeries: number | null = null;
	let anySucceeded = false;

	if (freshnessRes.status === 'fulfilled' && freshnessRes.value.ok) {
		anySucceeded = true;
		const fresh = (await freshnessRes.value.json()) as {
			sources?: Array<{
				source: string;
				scope_type?: string | null;
				active_24h?: number | null;
			}>;
		};
		let stationSum = 0;
		for (const src of fresh.sources ?? []) {
			if (src.scope_type === 'station' && typeof src.active_24h === 'number') {
				stationSum += src.active_24h;
			}
			if (src.source === 'airvisual' && src.scope_type === 'city' && src.active_24h) {
				activeCities24h = src.active_24h;
			}
			if (src.source === 'fires' && typeof src.active_24h === 'number') {
				fires24h = src.active_24h;
			}
			if (src.source === 'nowcast' && typeof src.active_24h === 'number') {
				nowcastSeries = src.active_24h;
			}
		}
		if (stationSum > 0) activeStations24h = stationSum;
	}

	const cities: CitySnapshot[] = [];
	for (let i = 0; i < TARGET_CITIES.length; i++) {
		const target = TARGET_CITIES[i];
		const res = cityResponses[i];
		if (res.status === 'fulfilled' && res.value.ok) {
			const payload = (await res.value.json()) as { stations?: RawStation[] };
			const summary = summarizeCity(target.query, target.label, payload.stations ?? []);
			if (summary.stationCount > 0) {
				anySucceeded = true;
				cities.push(summary);
				continue;
			}
		}
		const fallbackCity = FALLBACK_SNAPSHOT.cities.find((c) => c.city === target.query);
		if (fallbackCity) cities.push(fallbackCity);
	}

	if (!anySucceeded) {
		return FALLBACK_SNAPSHOT;
	}

	const snap: HawanamaLiveSnapshot = {
		live: true,
		fetchedAt: new Date().toISOString(),
		sourceEndpoint: `${base}/cities/*/current`,
		activeStations24h: activeStations24h ?? FALLBACK_SNAPSHOT.activeStations24h,
		activeCities24h: activeCities24h ?? FALLBACK_SNAPSHOT.activeCities24h,
		fires24h: fires24h ?? FALLBACK_SNAPSHOT.fires24h,
		nowcastSeries: nowcastSeries ?? FALLBACK_SNAPSHOT.nowcastSeries,
		cities
	};
	cachedSnapshot = snap;
	cacheExpiresAt = Date.now() + 5 * 60 * 1000;
	return snap;
}

export async function getHawanamaSnapshot(): Promise<HawanamaLiveSnapshot> {
	const now = Date.now();
	if (cachedSnapshot && now < cacheExpiresAt) {
		return cachedSnapshot;
	}
	if (cachedSnapshot && now >= cacheExpiresAt) {
		// Stale-while-revalidate: return instant cached response while refreshing in background
		if (!refreshInFlight) {
			refreshInFlight = fetchLiveFromHawanama().finally(() => {
				refreshInFlight = null;
			});
		}
		return cachedSnapshot;
	}
	try {
		if (!refreshInFlight) {
			refreshInFlight = fetchLiveFromHawanama().finally(() => {
				refreshInFlight = null;
			});
		}
		return await refreshInFlight;
	} catch {
		return FALLBACK_SNAPSHOT;
	}
}
