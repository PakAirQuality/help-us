/**
 * Air-quality thresholds, colours, and WHO multiples.
 * PAQI rule: never clamp, smooth away, or zero-fill a missing reading.
 * Null stays null; extreme readings (>300, >500) are shown as measured.
 */

export const WHO_DAILY_PM25 = 15; // µg/m³ (WHO 2021 24-hour guideline)
export const WHO_ANNUAL_PM25 = 5; // µg/m³ (WHO 2021 annual guideline)

export interface AqiBand {
	key: 'good' | 'moderate' | 'sensitive' | 'unhealthy' | 'very-unhealthy' | 'hazardous' | 'missing';
	label: string;
	color: string;
	textColor: string;
}

const BANDS: Array<{ maxPm25: number; band: AqiBand }> = [
	{
		maxPm25: 12.0,
		band: { key: 'good', label: 'Good', color: '#00e400', textColor: '#00e400' }
	},
	{
		maxPm25: 35.4,
		band: { key: 'moderate', label: 'Moderate', color: '#e5c07b', textColor: '#e5c07b' }
	},
	{
		maxPm25: 55.4,
		band: {
			key: 'sensitive',
			label: 'Unhealthy for sensitive groups',
			color: '#ff7e00',
			textColor: '#ff7e00'
		}
	},
	{
		maxPm25: 150.4,
		band: { key: 'unhealthy', label: 'Unhealthy', color: '#ff3b30', textColor: '#e06c75' }
	},
	{
		maxPm25: 250.4,
		band: {
			key: 'very-unhealthy',
			label: 'Very unhealthy',
			color: '#8f3f97',
			textColor: '#c678dd'
		}
	}
];

const HAZARDOUS: AqiBand = {
	key: 'hazardous',
	label: 'Hazardous',
	color: '#7e0023',
	textColor: '#e06c75'
};

const MISSING: AqiBand = {
	key: 'missing',
	label: 'No live reading',
	color: '#8a94a6',
	textColor: '#8a94a6'
};

export function bandForPm25(pm25: number | null | undefined): AqiBand {
	if (pm25 === null || pm25 === undefined || !Number.isFinite(pm25) || pm25 < 0) {
		return MISSING;
	}
	for (const entry of BANDS) {
		if (pm25 <= entry.maxPm25) return entry.band;
	}
	return HAZARDOUS;
}

/**
 * US EPA PM2.5 -> AQI linear piecewise breakpoint calculation (unclamped above 500).
 */
export function pm25ToAqi(pm25: number | null | undefined): number | null {
	if (pm25 === null || pm25 === undefined || !Number.isFinite(pm25) || pm25 < 0) return null;
	const c = Math.trunc(pm25 * 10) / 10;
	const table: Array<[number, number, number, number]> = [
		[0.0, 12.0, 0, 50],
		[12.1, 35.4, 51, 100],
		[35.5, 55.4, 101, 150],
		[55.5, 150.4, 151, 200],
		[150.5, 250.4, 201, 300],
		[250.5, 350.4, 301, 400],
		[350.5, 500.4, 401, 500]
	];
	for (const [cLow, cHigh, iLow, iHigh] of table) {
		if (c <= cHigh) {
			return Math.round(((iHigh - iLow) / (cHigh - cLow)) * (c - cLow) + iLow);
		}
	}
	// Above 500.4 µg/m³: extrapolate linearly from the top hazardous slope — never clamp at 500.
	return Math.round(((500 - 401) / (500.4 - 350.5)) * (c - 350.5) + 401);
}

export function whoMultiple(pm25: number | null | undefined): string | null {
	if (pm25 === null || pm25 === undefined || !Number.isFinite(pm25) || pm25 <= 0) return null;
	const mult = pm25 / WHO_DAILY_PM25;
	return mult >= 10 ? `${Math.round(mult)}×` : `${mult.toFixed(1)}×`;
}
