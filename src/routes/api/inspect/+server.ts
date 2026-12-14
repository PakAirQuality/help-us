import { json } from '@sveltejs/kit';
import { signToken } from '$lib/server/crypto';
import { getHawanamaSnapshot } from '$lib/server/hawanama';
import { isHttpsRequest } from '$lib/server/ip';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ cookies, url, request }) => {
	const snapshot = await getHawanamaSnapshot();
	const token = signToken({
		kind: 'inspect',
		exp: Date.now() + 30 * 24 * 60 * 60 * 1000
	});

	cookies.set('hw_inspect', token, {
		path: '/',
		httpOnly: true,
		secure: isHttpsRequest(url, request.headers),
		sameSite: 'lax',
		maxAge: 30 * 24 * 60 * 60
	});

	return json({
		system: 'PAQI / Hawanama — help-us',
		repository: 'https://github.com/PakAirQuality/help-us',
		philosophy:
			'Never clamp, smooth away, or zero-fill a missing reading. Every published figure traces back to a raw packet, satellite pass, or source document.',
		frontier: [
			'Multispectral & super-resolved satellite vision (Sentinel-2, TROPOMI, VIIRS, Landsat)',
			'Near-real-time atmospheric transport & dispersion modelling over the Indo-Gangetic Plain',
			'Spatiotemporal ML for 1 km -> street-scale PM2.5 exposure & 72h forecasting',
			'Visual journalism, scientific animation, interactive cartography & receipt-verified agents'
		],
		telemetry: {
			live: snapshot.live,
			fetchedAt: snapshot.fetchedAt,
			activeStations24h: snapshot.activeStations24h,
			activeCities24h: snapshot.activeCities24h,
			fires24h: snapshot.fires24h,
			nowcastSeries: snapshot.nowcastSeries,
			cities: snapshot.cities
		},
		badgeUnlocked: 'inspected_devtools'
	});
};
