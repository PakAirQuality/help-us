<script lang="ts">
	import { onMount } from 'svelte';

	let {
		cleared = false,
		onToggleSky
	}: {
		cleared?: boolean;
		onToggleSky?: () => void;
	} = $props();

	const COLS = 60; // 10 years (2016..2026), 6 bi-monthly columns per year
	const MAX_ROWS = 13;
	const CELL_W = 10;
	const CELL_H = 8;
	const GAP_X = 4.2;
	const GAP_Y = 3.2;
	const PAD_X = 16;
	const BASE_Y = 174;

	let phase = $state(0);
	let hoverCol = $state<number | null>(null);

	onMount(() => {
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		let raf = 0;
		let last = performance.now();
		function tick(now: number) {
			const dt = Math.min(0.05, (now - last) / 1000);
			last = now;
			// Slow, calm harmonic drift — meditative rather than frantic
			phase = (phase + dt * 0.65) % (Math.PI * 200);
			raf = requestAnimationFrame(tick);
		}
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	});

	// Deterministic 0..1 micro-variation per column so each year's wave feels empirical, not synthetic
	function jitter(c: number): number {
		const s = Math.sin(c * 12.9898 + 78.233) * 43758.5453;
		return s - Math.floor(s);
	}

	interface ColumnState {
		c: number;
		x: number;
		year: number;
		blocks: number;
		ghostBlocks: number;
		isLockdown: boolean;
		density: number;
	}

	const columns = $derived.by<ColumnState[]>(() => {
		const out: ColumnState[] = [];
		for (let c = 0; c < COLS; c++) {
			const progress = c / (COLS - 1); // 0.0 (2016) -> 1.0 (2026)
			const year = 2016 + progress * 10;

			// Seasonal smog sine wave (10 cycles across 2016-2026) + slow travelling harmonic ripple
			const seasonal = 0.5 + 0.5 * Math.sin(progress * Math.PI * 2 * 5 - Math.PI * 0.45 + phase * 0.28);
			const ripple = 0.5 + 0.5 * Math.sin(c * 0.34 - phase * 1.1);
			const combinedWave = seasonal * 0.72 + ripple * 0.28;

			// Evolution of PAQI data coverage from 2016 (1 sparse Lahore sensor) -> 2026 (full satellite + monitor record)
			// Smooth S-curve growth in data density left-to-right
			const coverage = 0.14 + 0.86 * Math.pow(progress, 0.85);
			const isLockdown = year >= 2020.1 && year <= 2020.65;
			const lockdownDip = isLockdown ? 0.58 : 1.0;

			// When clean-air Easter egg is active, wave settles calmly under the WHO guideline band
			let targetBlocks: number;
			if (cleared) {
				targetBlocks = Math.max(1, Math.round(1.6 + combinedWave * 2.1));
			} else {
				const raw =
					(1.0 + combinedWave * (MAX_ROWS - 1.5)) *
					coverage *
					lockdownDip *
					(0.88 + jitter(c) * 0.22);
				// Early 2016-2017 stays intentionally sparse (single lone readings & gaps)
				if (c < 7 && c % 2 === 1) {
					targetBlocks = 0;
				} else if (c < 11) {
					targetBlocks = Math.max(1, Math.min(3, Math.round(raw)));
				} else {
					targetBlocks = Math.max(1, Math.min(MAX_ROWS, Math.round(raw)));
				}
			}

			// Subtle background ghost height to hint at unmeasured air in early years
			const ghostBlocks = Math.max(
				targetBlocks,
				Math.round(2 + seasonal * (MAX_ROWS - 3.5))
			);

			out.push({
				c,
				x: PAD_X + c * (CELL_W + GAP_X),
				year,
				blocks: targetBlocks,
				ghostBlocks,
				isLockdown,
				density: coverage
			});
		}
		return out;
	});

	function blockColor(rowIdx: number, totalBlocks: number, isCleared: boolean): string {
		if (isCleared) {
			return rowIdx <= 1 ? 'var(--success)' : 'var(--accent)';
		}
		const ratio = rowIdx / Math.max(1, MAX_ROWS - 1);
		if (rowIdx === totalBlocks - 1 && totalBlocks >= 9) return 'var(--danger)';
		if (ratio >= 0.68) return 'var(--danger)';
		if (ratio >= 0.44) return 'var(--warn)';
		if (ratio >= 0.2) return 'var(--accent)';
		return 'var(--success)';
	}

	function blockOpacity(rowIdx: number, totalBlocks: number, colIdx: number): number {
		const isHovered = hoverCol === colIdx;
		if (isHovered) return 1;
		// Top crest block glows brightest; lower body carries crisp editorial rhythm
		if (rowIdx === totalBlocks - 1) return 0.96;
		return 0.5 + (rowIdx / Math.max(1, totalBlocks)) * 0.42;
	}

	const YEAR_TICKS = [2016, 2018, 2020, 2022, 2024, 2026].map((yr) => {
		const frac = (yr - 2016) / 10;
		const col = Math.round(frac * (COLS - 1));
		return { yr, x: PAD_X + col * (CELL_W + GAP_X) + CELL_W / 2 };
	});

	const SVG_W = PAD_X * 2 + COLS * (CELL_W + GAP_X) - GAP_X;
	const WHO_LINE_Y = BASE_Y - 3 * (CELL_H + GAP_Y) + 1;
</script>

<div class="w-full select-none">
	<button
		type="button"
		onclick={() => onToggleSky?.()}
		title={cleared
			? 'Clean-air horizon active — click to restore 2016–2026 data wave'
			: '2016–2026 PAQI data evolution — click to preview clean-air horizon'}
		class="group block w-full cursor-pointer rounded-lg border p-3 text-left transition-colors sm:p-4"
		style="border-color: var(--border); background: var(--bg);"
	>
		<svg
			viewBox="0 0 {SVG_W} 204"
			class="block w-full overflow-visible"
			role="img"
			aria-label="Abstract block sine wave illustrating the evolution of Pakistan Air Quality Initiative data points from sparse readings in 2016 to high-resolution atmospheric coverage in 2026"
		>
			<!-- Subtle WHO guideline horizon line -->
			<line
				x1={PAD_X}
				y1={WHO_LINE_Y}
				x2={SVG_W - PAD_X}
				y2={WHO_LINE_Y}
				stroke={cleared ? 'var(--success)' : 'var(--border)'}
				stroke-width={cleared ? '1.2' : '0.9'}
				stroke-dasharray="3 4"
				opacity={cleared ? '0.85' : '0.7'}
			/>
			<text
				x={SVG_W - PAD_X}
				y={WHO_LINE_Y - 5}
				text-anchor="end"
				fill={cleared ? 'var(--success)' : 'var(--dim)'}
				font-size="9"
				font-family="var(--font-mono)"
			>
				{cleared ? 'WHO clean-air band (≤ 15 µg/m³)' : 'WHO 24h line'}
			</text>

			<!-- Discrete block columns -->
			{#each columns as col}
				<g
					role="presentation"
					onmouseenter={() => (hoverCol = col.c)}
					onmouseleave={() => {
						if (hoverCol === col.c) hoverCol = null;
					}}
				>
					<!-- Faint unmeasured ghost blocks in early years (2016-2020) -->
					{#if !cleared && col.c < 26}
						{#each Array.from({ length: col.ghostBlocks }) as _, r}
							{#if r >= col.blocks}
								<rect
									x={col.x}
									y={BASE_Y - (r + 1) * (CELL_H + GAP_Y)}
									width={CELL_W}
									height={CELL_H}
									rx="1.6"
									fill="none"
									stroke="var(--border)"
									stroke-width="0.7"
									opacity="0.32"
								/>
							{/if}
						{/each}
					{/if}

					<!-- Active measured data-point blocks -->
					{#each Array.from({ length: col.blocks }) as _, r}
						<rect
							x={col.x}
							y={BASE_Y - (r + 1) * (CELL_H + GAP_Y)}
							width={CELL_W}
							height={CELL_H}
							rx="1.6"
							fill={blockColor(r, col.blocks, cleared)}
							opacity={blockOpacity(r, col.blocks, col.c)}
						/>
					{/each}
				</g>
			{/each}

			<!-- Baseline axis -->
			<line
				x1={PAD_X}
				y1={BASE_Y + 3}
				x2={SVG_W - PAD_X}
				y2={BASE_Y + 3}
				stroke="var(--border-strong)"
				stroke-width="1"
			/>

			<!-- Year ticks: 2016 .. 2026 -->
			{#each YEAR_TICKS as tk}
				<line
					x1={tk.x}
					y1={BASE_Y + 3}
					x2={tk.x}
					y2={BASE_Y + 8}
					stroke="var(--border-strong)"
					stroke-width="1"
				/>
				<text
					x={tk.x}
					y={BASE_Y + 20}
					text-anchor="middle"
					fill={tk.yr === 2016 || tk.yr === 2026 ? 'var(--text)' : 'var(--dim)'}
					font-size="10"
					font-weight={tk.yr === 2016 || tk.yr === 2026 ? '600' : '400'}
					font-family="var(--font-mono)"
				>
					{tk.yr}
				</text>
			{/each}
		</svg>

		<div
			class="mono mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
			style="color: var(--dim);"
		>
			<span>2016: one sensor in Lahore</span>
			<span class="transition-colors group-hover:text-[var(--accent)]">
				{cleared
					? '● clean-air horizon active · click to restore wave'
					: '2026: ground monitors · 1 km satellite PM2.5 · PakEmis · forecasts'}
			</span>
		</div>
	</button>
</div>
