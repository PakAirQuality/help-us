<script lang="ts">
	import { onMount } from 'svelte';
	import { bandForPm25, WHO_DAILY_PM25, whoMultiple } from '$lib/aqi';

	let {
		pm25 = 245,
		cityName = 'Lahore',
		cleared = false,
		onClearSky
	}: {
		pm25: number | null;
		cityName: string;
		cleared: boolean;
		onClearSky?: () => void;
	} = $props();

	const COLS = 62;
	const ROWS = 8;

	let tick = $state(0);
	let gustProgress = $state(0);

	$effect(() => {
		if (cleared) {
			gustProgress = 0.05;
		} else {
			gustProgress = 0;
		}
	});

	onMount(() => {
		const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduced) return;

		let raf = 0;
		let last = performance.now();
		function loop(now: number) {
			if (now - last >= 75) {
				last = now;
				tick = (tick + 1) % 10000;
				if (cleared && gustProgress < 1.35) {
					gustProgress = Math.min(1.35, gustProgress + 0.075);
				}
			}
			raf = requestAnimationFrame(loop);
		}
		raf = requestAnimationFrame(loop);
		return () => cancelAnimationFrame(raf);
	});

	const effectivePm25 = $derived(cleared ? 5.0 : (pm25 ?? 120));
	const band = $derived(bandForPm25(effectivePm25));
	const multiple = $derived(whoMultiple(effectivePm25));

	// Deterministic hash so particles drift coherently rather than flickering like static noise
	function hash2d(x: number, y: number): number {
		let h = Math.imul(x * 374761393 + y * 668265263, 1274126177);
		h = (h ^ (h >>> 13)) >>> 0;
		return (h % 1000) / 1000;
	}

	const MOUNTAIN_ROW_TOP =
		'       /\\          /\\    /▲\\                     /\\           ';
	const MOUNTAIN_ROW_MID =
		'     /\\  \\   /\\   /  \\  /   \\  /\\               /  \\    /\\    ';
	const SKYLINE_ROW =
		'▄▄▂▁/  \\__\\_/  \\_/    \\/     \\/  \\▁▂▃▅▂▁___▁▂▄▃/    \\__/  \\▁▂▄';

	const asciiFrame = $derived.by(() => {
		const val = effectivePm25;
		// Normalize density between 0.02 (clean 5 µg/m³) and 0.72 (severe 420+ µg/m³)
		const rawDensity = Math.min(0.74, Math.max(0.025, val / 520));
		const lines: string[] = [];

		for (let r = 0; r < ROWS; r++) {
			let rowStr = '';
			// Smog pools thicker closer to the ground during winter temperature inversions
			const inversionWeight = 0.68 + (r / ROWS) * 0.58;
			const rowDensity = cleared && gustProgress >= 1 ? 0.02 : rawDensity * inversionWeight;

			for (let c = 0; c < COLS; c++) {
				// During wind-clear animation, sweep a gust front left-to-right across the grid
				const gustCol = Math.floor(gustProgress * COLS);
				if (cleared && gustProgress < 1.2) {
					if (c === gustCol || c === gustCol - 1) {
						rowStr += r % 2 === 0 ? '≈' : '~';
						continue;
					}
					if (c < gustCol - 1) {
						// Already swept clean behind the gust front: reveal crisp mountain horizon
						if (r === ROWS - 3) {
							rowStr += MOUNTAIN_ROW_TOP[c] ?? ' ';
							continue;
						}
						if (r === ROWS - 2) {
							rowStr += MOUNTAIN_ROW_MID[c] ?? ' ';
							continue;
						}
						if (r === ROWS - 1) {
							rowStr += SKYLINE_ROW[c] ?? '_';
							continue;
						}
						const breeze = hash2d((c - tick + 10000) % 97, r + 11);
						rowStr += breeze < 0.018 ? '·' : ' ';
						continue;
					}
				}

				if (cleared && gustProgress >= 1.2) {
					if (r === ROWS - 3) {
						rowStr += MOUNTAIN_ROW_TOP[c] ?? ' ';
						continue;
					}
					if (r === ROWS - 2) {
						rowStr += MOUNTAIN_ROW_MID[c] ?? ' ';
						continue;
					}
					if (r === ROWS - 1) {
						rowStr += SKYLINE_ROW[c] ?? '_';
						continue;
					}
					const breeze = hash2d((c - Math.floor(tick / 2) + 10000) % 97, r + 11);
					rowStr += breeze < 0.016 ? '·' : ' ';
					continue;
				}

				// Bottom horizon: obscured by haze when PM2.5 > 140, emerging when cleaner
				if (r === ROWS - 1) {
					const skyChar = SKYLINE_ROW[c] ?? '_';
					const obscure = hash2d((c - Math.floor(tick / 2) + 10000) % 89, r * 17);
					if (val > 220 && obscure < 0.55) {
						rowStr += '▒';
					} else if (val > 120 && obscure < 0.3) {
						rowStr += '░';
					} else {
						rowStr += skyChar;
					}
					continue;
				}

				if (r === ROWS - 2 && val < 110) {
					const mChar = MOUNTAIN_ROW_MID[c] ?? ' ';
					if (mChar !== ' ') {
						rowStr += mChar;
						continue;
					}
				}

				// Horizontal drift speed slows under stagnant winter inversion (high PM2.5)
				const drift = val > 200 ? Math.floor(tick / 3) : Math.floor(tick / 2);
				const sample = hash2d((c - drift + r * 7 + 10000) % 113, r + Math.floor(tick / 19));

				if (sample < rowDensity * 0.22 && val > 210) {
					rowStr += '▓';
				} else if (sample < rowDensity * 0.48 && val > 110) {
					rowStr += '▒';
				} else if (sample < rowDensity * 0.72 && val > 45) {
					rowStr += '░';
				} else if (sample < rowDensity * 0.88) {
					rowStr += '∙';
				} else if (sample < rowDensity) {
					rowStr += '·';
				} else {
					rowStr += ' ';
				}
			}
			lines.push(rowStr);
		}

		return lines.join('\n');
	});
</script>

<button
	type="button"
	onclick={() => onClearSky?.()}
	title={cleared
		? 'Clean-air horizon active (5 µg/m³ WHO annual target)'
		: 'Click the atmosphere to send a clean-air gust through the haze'}
	class="group relative block w-full cursor-pointer overflow-hidden rounded-lg border text-left transition-colors"
	style="border-color: var(--border); background: var(--bg);"
>
	<div
		class="mono flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px]"
		style="border-color: var(--border); background: var(--surface-2); color: var(--muted);"
	>
		<span class="flex items-center gap-1.5">
			<span
				class="inline-block h-2 w-2 rounded-full"
				style="background-color: {band.color};"
			></span>
			<strong style="color: var(--text);">{cityName}</strong>
			<span>·</span>
			<span style="color: {band.textColor};">
				{effectivePm25.toFixed(1)} µg/m³ PM2.5
			</span>
			{#if multiple && !cleared}
				<span class="opacity-80">({multiple} WHO {WHO_DAILY_PM25} µg/m³ limit)</span>
			{:else if cleared}
				<span style="color: var(--success);">(WHO 5 µg/m³ annual target · clear horizon)</span>
			{/if}
		</span>
		<span class="text-[10px] opacity-75 transition-opacity group-hover:opacity-100">
			{cleared ? '[click to restore live sensor haze]' : '[click sky to clear haze]'}
		</span>
	</div>

	<pre
		aria-label="ASCII atmospheric particulate density simulation for {cityName}"
		class="mono m-0 overflow-x-hidden px-3 py-2 text-[11px] leading-[1.22] select-none sm:text-xs sm:leading-[1.26]"
		style="color: {cleared ? 'var(--success)' : band.textColor};">{asciiFrame}</pre>
</button>
