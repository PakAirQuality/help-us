<script lang="ts">
	import { onMount } from 'svelte';
	import { bandForPm25, WHO_DAILY_PM25, whoMultiple } from '$lib/aqi';
	import type { CitySnapshot } from '$lib/server/hawanama';

	let {
		cities = [],
		selectedCityIdx = $bindable(0),
		skyCleared = false,
		onToggleSky
	}: {
		cities: CitySnapshot[];
		selectedCityIdx?: number;
		skyCleared: boolean;
		onToggleSky?: () => void;
	} = $props();

	interface Regime {
		id: string;
		label: string;
		short: string;
		blhMeters: number; // Atmospheric Boundary Layer mixing ceiling (m)
		emissionFactor: number; // Relative primary emission rate (1.0 = business-as-usual)
		surfaceTempC: number;
		lidTempC: number;
		topTempC: number;
		caption: string;
	}

	const REGIMES: Regime[] = [
		{
			id: 'afternoon',
			label: '1 · Convective Mixing (1,600 m)',
			short: '1,600 m lid',
			blhMeters: 1600,
			emissionFactor: 1.0,
			surfaceTempC: 24,
			lidTempC: 11,
			topTempC: 8,
			caption:
				'Warm ground drives buoyant thermals; the same urban & industrial emissions disperse across a 1.6 km vertical column.'
		},
		{
			id: 'dusk',
			label: '2 · Evening Radiative Cooling (580 m)',
			short: '580 m lid',
			blhMeters: 580,
			emissionFactor: 1.0,
			surfaceTempC: 16,
			lidTempC: 15,
			topTempC: 9,
			caption:
				'After sunset the surface cools faster than air aloft; vertical mixing collapses to under 600 m and concentrations triple.'
		},
		{
			id: 'inversion',
			label: '3 · Winter Temperature Inversion (120 m)',
			short: '120 m inversion trap',
			blhMeters: 120,
			emissionFactor: 1.0,
			surfaceTempC: 9,
			lidTempC: 16.5,
			topTempC: 8.5,
			caption:
				'Warm air sits like a lid above cold surface air over the Indo-Gangetic Plain. Identical emissions are crushed into 120 m — spiking PM2.5 >10×.'
		},
		{
			id: 'clean',
			label: '4 · Source Cut Under Winter Lid (≤ 15 µg/m³)',
			short: 'clean-air target',
			blhMeters: 160,
			emissionFactor: 0.08,
			surfaceTempC: 10,
			lidTempC: 15,
			topTempC: 8.5,
			caption:
				'We cannot turn off winter meteorology — which is why cutting emissions at the source (kilns, fuels, grid, transit, crop burning) is the only real fix.'
		}
	];

	// Default to Regime 2 (index 2: Winter Temperature Inversion) so visitors immediately see tonight's reality
	let regimeIdx = $state(2);
	let customBlh = $state(120);
	let sliderOverride = $state(false);
	let canvasEl = $state<HTMLCanvasElement | null>(null);

	$effect(() => {
		if (skyCleared) {
			regimeIdx = 3;
			sliderOverride = false;
			customBlh = REGIMES[3].blhMeters;
		} else if (regimeIdx === 3) {
			regimeIdx = 2;
			sliderOverride = false;
			customBlh = REGIMES[2].blhMeters;
		}
	});

	function selectRegime(idx: number) {
		sliderOverride = false;
		regimeIdx = idx;
		customBlh = REGIMES[idx].blhMeters;
		if (idx === 3 && !skyCleared) {
			onToggleSky?.();
		} else if (idx !== 3 && skyCleared) {
			onToggleSky?.();
		}
	}

	function stepNext() {
		selectRegime((regimeIdx + 1) % REGIMES.length);
	}

	function onSliderInput(val: number) {
		sliderOverride = true;
		customBlh = val;
		if (skyCleared) onToggleSky?.();
	}

	const activeCity = $derived(cities[selectedCityIdx] ?? cities[0] ?? null);
	const activeRegime = $derived(REGIMES[regimeIdx]);
	const blhMeters = $derived(sliderOverride ? customBlh : activeRegime.blhMeters);
	const emissionFactor = $derived(!sliderOverride && regimeIdx === 3 ? 0.08 : 1.0);

	// Anchor winter-inversion concentration to the selected city's live Hawanama PM2.5 reading
	// so C(BLH) = C_ref * (BLH_ref / BLH) * emissionFactor reflects real physical box-model scaling.
	const anchorWinterPm25 = $derived(activeCity?.meanPm25 ?? 245.9);
	const anchorBlh = $derived(
		activeCity?.city === 'Karachi'
			? 310
			: activeCity?.city === 'Islamabad'
				? 290
				: activeCity?.city === 'Peshawar'
					? 165
					: 120
	);

	const simulatedPm25 = $derived.by(() => {
		if (emissionFactor < 0.2) return 11.4;
		const scaled = anchorWinterPm25 * (anchorBlh / Math.max(70, blhMeters)) * emissionFactor;
		return Math.round(Math.min(780, Math.max(12, scaled)) * 10) / 10;
	});

	const compressionRatio = $derived((1600 / Math.max(70, blhMeters)).toFixed(1));
	const band = $derived(bandForPm25(simulatedPm25));
	const whoMult = $derived(whoMultiple(simulatedPm25));

	// Coordinate mapping for 2000m vertical column (SVG height = 210, ground y = 190, top 2000m y = 18)
	const GROUND_Y = 190;
	const TOP_Y = 18;
	const MAX_ALT_M = 1900;

	function altToY(meters: number): number {
		const clamped = Math.max(0, Math.min(MAX_ALT_M, meters));
		return GROUND_Y - (clamped / MAX_ALT_M) * (GROUND_Y - TOP_Y);
	}

	const lidY = $derived(altToY(blhMeters));

	// Temperature profile T(z) path for the right-hand SVG (x: 4°C -> 38, 28°C -> 212)
	function tempToX(tempC: number): number {
		return 42 + ((tempC - 4) / 24) * 168;
	}

	const tempProfile = $derived.by(() => {
		const invStrength = Math.max(0, Math.min(1, (900 - blhMeters) / 780));
		const tSurf = 24 - invStrength * 15; // 24°C afternoon -> 9°C winter dawn
		const tJustBelowLid = tSurf - ((blhMeters / 1000) * 6.5);
		const tInversionPeak = tJustBelowLid + invStrength * 8.2; // Warm inversion nose aloft
		const lidPeakAlt = Math.min(MAX_ALT_M, blhMeters + 140 + invStrength * 90);
		const tTop = 8.5;

		const p0 = `${tempToX(tSurf).toFixed(1)},${GROUND_Y}`;
		const p1 = `${tempToX(tJustBelowLid).toFixed(1)},${altToY(blhMeters).toFixed(1)}`;
		const p2 = `${tempToX(tInversionPeak).toFixed(1)},${altToY(lidPeakAlt).toFixed(1)}`;
		const p3 = `${tempToX(tTop).toFixed(1)},${TOP_Y}`;

		return {
			polyline: `${p0} ${p1} ${p2} ${p3}`,
			invStrength,
			tSurf: tSurf.toFixed(0),
			tPeak: tInversionPeak.toFixed(0),
			peakX: tempToX(tInversionPeak),
			peakY: altToY(lidPeakAlt)
		};
	});

	// 60fps Canvas particle simulation inside the compressible Atmospheric Boundary Layer
	interface Aerosol {
		x: number; // 0..1 normalized width
		zFrac: number; // 0..1 fraction of current boundary layer (so compression physically squeezes particles!)
		vx: number;
		vz: number;
		size: number;
		seed: number;
	}

	onMount(() => {
		const canvas = canvasEl;
		if (!canvas) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;

		const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

		function halton(index: number, base: number): number {
			let result = 0;
			let f = 1 / base;
			let i = index;
			while (i > 0) {
				result += f * (i % base);
				i = Math.floor(i / base);
				f /= base;
			}
			return result;
		}

		const N = 155;
		const particles: Aerosol[] = Array.from({ length: N }, (_, i) => ({
			x: halton(i + 1, 2),
			zFrac: Math.pow(halton(i + 1, 3), 1.12),
			vx: 0.00045 + (i % 7) * 0.00011,
			vz: (i % 2 === 0 ? 1 : -1) * (0.0022 + (i % 5) * 0.0007),
			size: 1.45 + (i % 4) * 0.5,
			seed: i
		}));

		let raf = 0;
		let smoothLidY = lidY;

		function render() {
			if (!canvas || !ctx) return;
			const rect = canvas.getBoundingClientRect();
			const dpr = window.devicePixelRatio || 1;
			const w = Math.max(260, Math.floor(rect.width));
			const h = Math.max(180, Math.floor(rect.height));
			if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
				canvas.width = w * dpr;
				canvas.height = h * dpr;
			}
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.clearRect(0, 0, w, h);

			// Map SVG viewBox (0..520 x 0..210) to canvas pixels
			const scaleY = h / 210;
			const groundPx = GROUND_Y * scaleY;
			const targetLidPx = lidY * scaleY;
			smoothLidY += (targetLidPx - smoothLidY) * (reduced ? 1 : 0.12);

			const layerDepthPx = Math.max(14, groundPx - smoothLidY);
			const activeCount = emissionFactor < 0.2 ? 18 : N;

			// Trapped smog haze gradient under the boundary-layer lid
			const pm = simulatedPm25;
			const hazeAlpha =
				emissionFactor < 0.2 ? 0.04 : Math.min(0.46, Math.max(0.07, pm / 760));
			const grad = ctx.createLinearGradient(0, smoothLidY, 0, groundPx);
			if (emissionFactor < 0.2) {
				grad.addColorStop(0, 'rgba(152, 195, 121, 0.01)');
				grad.addColorStop(1, 'rgba(152, 195, 121, 0.08)');
			} else if (pm > 220) {
				grad.addColorStop(0, `rgba(224, 108, 117, ${hazeAlpha * 0.55})`);
				grad.addColorStop(0.45, `rgba(229, 192, 123, ${hazeAlpha * 0.75})`);
				grad.addColorStop(1, `rgba(180, 83, 9, ${hazeAlpha})`);
			} else {
				grad.addColorStop(0, `rgba(229, 192, 123, ${hazeAlpha * 0.35})`);
				grad.addColorStop(1, `rgba(229, 192, 123, ${hazeAlpha * 0.85})`);
			}
			ctx.fillStyle = grad;
			ctx.fillRect(0, smoothLidY, w, layerDepthPx);

			// Stagnation slows horizontal wind drift during shallow winter inversions
			const windScale = emissionFactor < 0.2 ? 2.4 : Math.max(0.28, blhMeters / 1100);

			for (let i = 0; i < activeCount; i++) {
				const p = particles[i];
				if (!reduced) {
					p.x = (p.x + p.vx * windScale) % 1;
					p.zFrac += p.vz * (0.45 + 140 / Math.max(100, blhMeters));
					if (p.zFrac >= 0.97) {
						p.zFrac = 0.97;
						p.vz = -Math.abs(p.vz); // Trapped by thermal inversion cap!
					} else if (p.zFrac <= 0.03) {
						p.zFrac = 0.03;
						p.vz = Math.abs(p.vz);
					}
				}

				const px = 38 + p.x * (w - 52);
				const py = groundPx - p.zFrac * layerDepthPx;

				ctx.beginPath();
				ctx.arc(px, py, p.size, 0, Math.PI * 2);
				if (emissionFactor < 0.2) {
					ctx.fillStyle = 'rgba(152, 195, 121, 0.78)';
				} else if (pm > 250) {
					ctx.fillStyle =
						p.seed % 3 === 0 ? 'rgba(224, 108, 117, 0.88)' : 'rgba(229, 192, 123, 0.82)';
				} else if (pm > 90) {
					ctx.fillStyle = 'rgba(229, 192, 123, 0.76)';
				} else {
					ctx.fillStyle = 'rgba(97, 175, 239, 0.68)';
				}
				ctx.fill();
			}

			if (!reduced) {
				raf = requestAnimationFrame(render);
			}
		}

		raf = requestAnimationFrame(render);
		return () => cancelAnimationFrame(raf);
	});
</script>

<div class="space-y-3">
	<!-- City pills + live status -->
	<div class="flex flex-wrap items-center justify-between gap-2">
		<div class="flex flex-wrap items-center gap-1.5">
			{#each cities as city, idx}
				{@const cb = bandForPm25(city.meanPm25)}
				<button
					type="button"
					onclick={() => {
						selectedCityIdx = idx;
						sliderOverride = false;
					}}
					class="mono flex cursor-pointer items-center gap-1.5 rounded border px-2.5 py-1 text-xs transition-colors"
					style="border-color: {idx === selectedCityIdx
						? 'var(--accent)'
						: 'var(--border)'}; background: {idx === selectedCityIdx
						? 'var(--surface-2)'
						: 'transparent'};"
				>
					<span class="h-2 w-2 rounded-full" style="background: {cb.color};"></span>
					<span>{city.label}</span>
					{#if city.meanPm25 !== null}
						<span style="color: var(--muted);">{Math.round(city.meanPm25)} µg/m³</span>
					{/if}
				</button>
			{/each}
		</div>

		<div class="mono flex items-center gap-2 text-xs">
			<span style="color: var(--muted);">boundary layer:</span>
			<strong style="color: var(--accent);">{blhMeters} m</strong>
			<span style="color: var(--muted);">·</span>
			<strong style="color: {band.textColor};">{simulatedPm25} µg/m³</strong>
			{#if whoMult}
				<span class="text-[11px]" style="color: var(--muted);">
					({whoMult} WHO {WHO_DAILY_PM25})
				</span>
			{/if}
		</div>
	</div>

	<!-- Main two-panel atmospheric boundary-layer & T(z) inversion diagram -->
	<div class="grid grid-cols-1 gap-3 md:grid-cols-[1.65fr_1fr]">
		<!-- Left: Cross-section of Indo-Gangetic Plain + animated trapped aerosols -->
		<div
			class="relative overflow-hidden rounded-lg border"
			style="border-color: var(--border); background: var(--bg);"
		>
			<canvas
				bind:this={canvasEl}
				aria-hidden="true"
				class="pointer-events-none absolute inset-0 h-full w-full"
			></canvas>

			<svg
				viewBox="0 0 520 210"
				class="relative z-10 block w-full"
				role="img"
				aria-label="Atmospheric boundary layer cross-section showing how a shallow winter temperature inversion lid compresses particulate pollution near the ground"
			>
				<!-- Altitude axis ticks -->
				{#each [0, 500, 1000, 1500] as alt}
					{@const y = altToY(alt)}
					<line
						x1="36"
						y1={y}
						x2="508"
						y2={y}
						stroke="var(--border)"
						stroke-width="0.7"
						stroke-dasharray="2 4"
					/>
					<text
						x="32"
						y={y + 3}
						text-anchor="end"
						fill="var(--dim)"
						font-size="8.5"
						font-family="var(--font-mono)"
					>
						{alt === 0 ? '0m' : `${(alt / 1000).toFixed(1)}k`}
					</text>
				{/each}

				<!-- Distant Hindu Kush / Himalaya northern rim silhouette -->
				<path
					d="M 330 190 L 358 148 L 378 164 L 408 118 L 434 150 L 462 106 L 494 146 L 512 190 Z"
					fill="var(--surface-2)"
					stroke="var(--border)"
					stroke-width="1"
					opacity={simulatedPm25 > 190 && emissionFactor > 0.2 ? 0.25 : 0.72}
				/>
				<text
					x="456"
					y="99"
					text-anchor="middle"
					fill="var(--dim)"
					font-size="8"
					font-family="var(--font-mono)"
					opacity={simulatedPm25 > 190 && emissionFactor > 0.2 ? 0.35 : 0.85}
				>
					HKH foothills
				</text>

				<!-- Free troposphere label above lid -->
				{#if lidY > 52}
					<text
						x="46"
						y={Math.max(26, lidY - 22)}
						fill="var(--muted)"
						font-size="8.8"
						font-family="var(--font-mono)"
						opacity="0.88"
					>
						{tempProfile.invStrength > 0.35
							? `Warm inversion cap aloft (~${tempProfile.tPeak}°C) — blocks vertical escape`
							: 'Free atmosphere above mixing height'}
					</text>
				{/if}

				<!-- Ground emissions sources: kiln chimney, urban skyline, traffic corridor -->
				<line x1="36" y1={GROUND_Y} x2="512" y2={GROUND_Y} stroke="var(--text)" stroke-width="1.4" />

				<!-- Brick kiln stack -->
				<polygon
					points="74,190 78,162 83,162 87,190"
					fill="var(--surface-2)"
					stroke="var(--muted)"
					stroke-width="1"
				/>
				<!-- Urban blocks & genset -->
				<rect x="152" y="172" width="16" height="18" fill="var(--surface-2)" stroke="var(--muted)" stroke-width="0.9" />
				<rect x="171" y="165" width="20" height="25" fill="var(--surface-2)" stroke="var(--muted)" stroke-width="0.9" />
				<rect x="194" y="176" width="14" height="14" fill="var(--surface-2)" stroke="var(--muted)" stroke-width="0.9" />
				<!-- Vehicle / transit icons -->
				<rect x="262" y="183" width="15" height="6" rx="1.5" fill="var(--surface-2)" stroke="var(--muted)" stroke-width="0.9" />
				<rect x="285" y="184" width="12" height="5" rx="1.5" fill="var(--surface-2)" stroke="var(--muted)" stroke-width="0.9" />

				<!-- Dynamic Atmospheric Boundary Layer (ABL) Inversion Lid (drawn in foreground) -->
				<line
					x1="38"
					y1={lidY}
					x2="508"
					y2={lidY}
					stroke={tempProfile.invStrength > 0.35 && emissionFactor > 0.2
						? 'var(--danger)'
						: 'var(--accent)'}
					stroke-width="2"
					stroke-dasharray="6 4"
				/>
				<rect
					x="324"
					y={Math.max(6, lidY - 16)}
					width="178"
					height="14"
					rx="2.5"
					fill="var(--surface)"
					stroke="var(--border-strong)"
					stroke-width="0.9"
				/>
				<text
					x="331"
					y={Math.max(15.5, lidY - 6)}
					fill={tempProfile.invStrength > 0.35 && emissionFactor > 0.2
						? 'var(--danger)'
						: 'var(--accent)'}
					font-size="8.5"
					font-weight="600"
					font-family="var(--font-mono)"
				>
					ABL ceiling: {blhMeters} m ({compressionRatio}× squeeze)
				</text>

				<text x="80" y="203" text-anchor="middle" fill="var(--dim)" font-size="8" font-family="var(--font-mono)">
					kilns &amp; boilers
				</text>
				<text x="182" y="203" text-anchor="middle" fill="var(--dim)" font-size="8" font-family="var(--font-mono)">
					grid &amp; urban
				</text>
				<text x="276" y="203" text-anchor="middle" fill="var(--dim)" font-size="8" font-family="var(--font-mono)">
					transport
				</text>
				<text x="372" y="203" text-anchor="middle" fill="var(--dim)" font-size="8" font-family="var(--font-mono)">
					crop residue
				</text>
			</svg>
		</div>

		<!-- Right: Vertical Temperature Profile T(z) showing the thermal inversion kink -->
		<div
			class="flex flex-col justify-between rounded-lg border p-3"
			style="border-color: var(--border); background: var(--bg);"
		>
			<div class="mono flex items-baseline justify-between text-[11px]">
				<span class="font-semibold" style="color: var(--text);">Vertical profile T(z)</span>
				<span style="color: var(--muted);">
					surface {tempProfile.tSurf}°C → lid {tempProfile.tPeak}°C
				</span>
			</div>

			<svg
				viewBox="0 0 235 210"
				class="my-1 block w-full"
				role="img"
				aria-label="Temperature versus altitude curve illustrating temperature inversion trapping surface air"
			>
				<line x1="42" y1={TOP_Y} x2="42" y2={GROUND_Y} stroke="var(--border)" stroke-width="1.1" />
				<line x1="42" y1={GROUND_Y} x2="218" y2={GROUND_Y} stroke="var(--border)" stroke-width="1.1" />

				<!-- Synced horizontal boundary-layer lid line -->
				<line
					x1="42"
					y1={lidY}
					x2="218"
					y2={lidY}
					stroke={tempProfile.invStrength > 0.35 && emissionFactor > 0.2
						? 'var(--danger)'
						: 'var(--accent)'}
					stroke-width="1.3"
					stroke-dasharray="4 3"
					opacity="0.75"
				/>

				<!-- Temperature curve T(z) -->
				<polyline
					points={tempProfile.polyline}
					fill="none"
					stroke="var(--accent)"
					stroke-width="2.6"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>

				{#if tempProfile.invStrength > 0.3}
					<circle
						cx={tempProfile.peakX}
						cy={tempProfile.peakY}
						r="3.8"
						fill="var(--danger)"
					/>
					<text
						x={Math.min(168, tempProfile.peakX + 7)}
						y={Math.max(28, tempProfile.peakY + 3)}
						fill="var(--danger)"
						font-size="8.5"
						font-weight="600"
						font-family="var(--font-mono)"
					>
						inversion nose
					</text>
				{/if}

				<text x="44" y="204" fill="var(--dim)" font-size="8" font-family="var(--font-mono)">5°C</text>
				<text x="126" y="204" text-anchor="middle" fill="var(--dim)" font-size="8" font-family="var(--font-mono)">
					air temp (°C)
				</text>
				<text x="214" y="204" text-anchor="end" fill="var(--dim)" font-size="8" font-family="var(--font-mono)">28°C</text>
				<text x="36" y={TOP_Y + 4} text-anchor="end" fill="var(--dim)" font-size="8" font-family="var(--font-mono)">1.9k</text>
				<text x="36" y={GROUND_Y} text-anchor="end" fill="var(--dim)" font-size="8" font-family="var(--font-mono)">0m</text>
			</svg>

			<div class="mono flex items-center justify-between gap-2 border-t pt-2 text-[11px]" style="border-color: var(--border);">
				<label for="blh-slider" style="color: var(--muted);">drag lid:</label>
				<input
					id="blh-slider"
					type="range"
					min="80"
					max="1700"
					step="20"
					value={blhMeters}
					oninput={(e) => onSliderInput(Number((e.currentTarget as HTMLInputElement).value))}
					class="w-32 cursor-pointer accent-[#61afef]"
				/>
				<span class="tabular-nums" style="color: var(--text);">{blhMeters}m</span>
			</div>
		</div>
	</div>

	<!-- khalido.dev-style interactive stepper bar below the visual -->
	<div
		class="flex flex-wrap items-center justify-between gap-3 border-t pt-2.5 text-xs"
		style="border-color: var(--border);"
	>
		<div class="flex flex-wrap items-center gap-1.5">
			{#each REGIMES as reg, idx}
				<button
					type="button"
					onclick={() => selectRegime(idx)}
					class="mono cursor-pointer rounded border px-2 py-0.5 text-[11px] transition-colors"
					style="border-color: {!sliderOverride && regimeIdx === idx
						? idx === 3
							? 'var(--success)'
							: 'var(--accent)'
						: 'var(--border)'}; color: {!sliderOverride && regimeIdx === idx
						? idx === 3
							? 'var(--success)'
							: 'var(--accent)'
						: 'var(--muted)'}; background: {!sliderOverride && regimeIdx === idx
						? 'var(--surface-2)'
						: 'transparent'};"
				>
					0{idx + 1} · {reg.short}
				</button>
			{/each}
		</div>

		<button
			type="button"
			onclick={stepNext}
			class="mono cursor-pointer text-xs font-semibold underline underline-offset-4"
			style="color: var(--accent);"
		>
			Next ({regimeIdx + 1}/{REGIMES.length}) →
		</button>
	</div>

	<p class="text-xs leading-relaxed" style="color: var(--muted);">
		{sliderOverride
			? `Custom boundary-layer lid at ${blhMeters} m (${compressionRatio}× volume compression vs. 1,600 m afternoon mixing) → ~${simulatedPm25} µg/m³ surface PM2.5.`
			: activeRegime.caption}
	</p>
</div>
