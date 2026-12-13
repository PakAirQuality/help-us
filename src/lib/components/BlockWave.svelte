<script lang="ts">
	import { onMount } from 'svelte';

	let {
		cleared = false,
		onToggleSky
	}: {
		cleared?: boolean;
		onToggleSky?: () => void;
	} = $props();

	const COLS = 60; // 2016..2026 (6 bi-monthly columns per year)
	const MAX_ROWS = 13;
	const CELL_W = 10;
	const CELL_H = 8;
	const GAP_X = 4.2;
	const GAP_Y = 3.2;
	const PAD_X = 16;
	const BASE_Y = 174;
	const SVG_W = PAD_X * 2 + COLS * (CELL_W + GAP_X) - GAP_X;
	const WHO_LINE_Y = BASE_Y - 3 * (CELL_H + GAP_Y) + 1;

	let phase = $state(0);
	let hoverCol = $state<number | null>(null);
	let isPointerDown = $state(false);
	let pulseOrigin = $state<number | null>(null);
	let pulseAge = $state(99);
	let svgEl = $state<SVGSVGElement | null>(null);

	onMount(() => {
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		let raf = 0;
		let last = performance.now();
		function tick(now: number) {
			const dt = Math.min(0.05, (now - last) / 1000);
			last = now;
			phase = (phase + dt * 0.65) % (Math.PI * 200);
			if (pulseAge < 4.0) {
				pulseAge += dt * 2.2;
			}
			raf = requestAnimationFrame(tick);
		}
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	});

	function jitter(c: number): number {
		const s = Math.sin(c * 12.9898 + 78.233) * 43758.5453;
		return s - Math.floor(s);
	}

	function milestoneForYear(yr: number): string {
		if (yr < 2017.5) return '2016 · first open low-cost sensor online in Lahore';
		if (yr < 2019.8) return '2018 · citizen network expands to Karachi and Islamabad';
		if (yr < 2021.2) return '2020 · COVID-19 lockdown baseline reveals direct source drops';
		if (yr < 2023.5) return '2022 · population-optimised monitor siting across nine cities';
		if (yr < 2025.3) return "2024 · Unveiling Pakistan's Air Pollution & satellite PM2.5 modelling";
		return '2026 · Hawanama live map, 1 km estimates, PakEmis & SLCP tracking';
	}

	function colFromPointerEvent(e: PointerEvent): number {
		if (!svgEl) return 0;
		const rect = svgEl.getBoundingClientRect();
		const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * SVG_W;
		const idx = Math.round((relX - PAD_X - CELL_W / 2) / (CELL_W + GAP_X));
		return Math.max(0, Math.min(COLS - 1, idx));
	}

	function onPointerMove(e: PointerEvent) {
		const col = colFromPointerEvent(e);
		hoverCol = col;
		if (isPointerDown) {
			pulseOrigin = col;
			pulseAge = 0;
		}
	}

	function onPointerDown(e: PointerEvent) {
		isPointerDown = true;
		const col = colFromPointerEvent(e);
		hoverCol = col;
		pulseOrigin = col;
		pulseAge = 0;
	}

	function onPointerUp() {
		isPointerDown = false;
	}

	interface ColumnState {
		c: number;
		x: number;
		year: number;
		blocks: number;
		ghostBlocks: number;
	}

	const columns = $derived.by<ColumnState[]>(() => {
		const out: ColumnState[] = [];
		for (let c = 0; c < COLS; c++) {
			const progress = c / (COLS - 1);
			const year = 2016 + progress * 10;

			const seasonal =
				0.5 + 0.5 * Math.sin(progress * Math.PI * 2 * 5 - Math.PI * 0.45 + phase * 0.28);
			const ripple = 0.5 + 0.5 * Math.sin(c * 0.34 - phase * 1.1);
			const combinedWave = seasonal * 0.72 + ripple * 0.28;

			const coverage = 0.14 + 0.86 * Math.pow(progress, 0.85);
			const isLockdown = year >= 2020.1 && year <= 2020.65;
			const lockdownDip = isLockdown ? 0.58 : 1.0;

			// Interactive pointer proximity lift + travelling click-impulse wave
			let interactiveBoost = 0;
			if (hoverCol !== null) {
				const dist = Math.abs(c - hoverCol);
				if (dist < 6) {
					interactiveBoost += Math.cos((dist / 6) * (Math.PI / 2)) * 2.1;
				}
			}
			if (pulseOrigin !== null && pulseAge < 3.6) {
				const dist = Math.abs(c - pulseOrigin);
				const waveFront = pulseAge * 18;
				const envelope = Math.exp(-Math.pow(dist - waveFront, 2) / 14) * Math.exp(-pulseAge * 0.75);
				interactiveBoost += Math.sin((dist - waveFront) * 0.9) * 3.2 * envelope;
			}

			let targetBlocks: number;
			if (cleared) {
				targetBlocks = Math.max(1, Math.min(5, Math.round(1.6 + combinedWave * 2.1 + interactiveBoost * 0.5)));
			} else {
				const raw =
					(1.0 + combinedWave * (MAX_ROWS - 1.5)) *
						coverage *
						lockdownDip *
						(0.88 + jitter(c) * 0.22) +
					interactiveBoost;

				if (c < 7 && c % 2 === 1 && interactiveBoost < 0.7) {
					targetBlocks = 0;
				} else if (c < 11) {
					targetBlocks = Math.max(1, Math.min(5, Math.round(raw)));
				} else {
					targetBlocks = Math.max(1, Math.min(MAX_ROWS, Math.round(raw)));
				}
			}

			const ghostBlocks = Math.max(targetBlocks, Math.round(2 + seasonal * (MAX_ROWS - 3.5)));

			out.push({
				c,
				x: PAD_X + c * (CELL_W + GAP_X),
				year,
				blocks: targetBlocks,
				ghostBlocks
			});
		}
		return out;
	});

	const activeColumn = $derived(hoverCol !== null ? columns[hoverCol] : null);
	const statusReadout = $derived.by(() => {
		if (cleared) return 'clean-air horizon active (WHO ≤ 15 µg/m³)';
		if (activeColumn) return milestoneForYear(activeColumn.year);
		return 'hover or click the wave to scrub 2016 to 2026';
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
		if (hoverCol !== null && Math.abs(colIdx - hoverCol) <= 1) return 1;
		if (rowIdx === totalBlocks - 1) return 0.96;
		return 0.5 + (rowIdx / Math.max(1, totalBlocks)) * 0.42;
	}

	const YEAR_TICKS = [2016, 2018, 2020, 2022, 2024, 2026].map((yr) => {
		const frac = (yr - 2016) / 10;
		const col = Math.round(frac * (COLS - 1));
		return { yr, x: PAD_X + col * (CELL_W + GAP_X) + CELL_W / 2 };
	});
</script>

<div class="w-full select-none">
	<div
		class="rounded-lg border p-3 sm:p-4"
		style="border-color: var(--border); background: var(--bg);"
	>
		<!-- Interactive top micro-status bar -->
		<div class="mono mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
			<span style="color: {activeColumn || cleared ? 'var(--accent)' : 'var(--muted)'};">
				{statusReadout}
			</span>
			<button
				type="button"
				onclick={() => onToggleSky?.()}
				class="cursor-pointer rounded border px-2 py-0.5 text-[10px] transition-colors hover:opacity-90"
				style="border-color: {cleared ? 'var(--success)' : 'var(--border)'}; color: {cleared
					? 'var(--success)'
					: 'var(--muted)'};"
			>
				{cleared ? 'restore 2016-2026 wave' : 'preview clean air (WHO ≤ 15)'}
			</button>
		</div>

		<svg
			bind:this={svgEl}
			viewBox="0 0 {SVG_W} 204"
			class="block w-full cursor-crosshair touch-none overflow-visible"
			role="img"
			aria-label="Interactive block sine wave illustrating the evolution of PAQI data points from sparse readings in 2016 to high-resolution atmospheric coverage in 2026"
			onpointermove={onPointerMove}
			onpointerdown={onPointerDown}
			onpointerup={onPointerUp}
			onpointerleave={() => {
				hoverCol = null;
				isPointerDown = false;
			}}
		>
			<!-- WHO 24-hour guideline reference line -->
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
				x={PAD_X}
				y={WHO_LINE_Y - 6}
				text-anchor="start"
				fill={cleared ? 'var(--success)' : 'var(--dim)'}
				font-size="9"
				font-family="var(--font-mono)"
			>
				{cleared ? 'WHO clean-air band (≤ 15 µg/m³)' : 'WHO 24h guideline'}
			</text>

			<!-- Hover hairline cursor -->
			{#if activeColumn}
				<line
					x1={activeColumn.x + CELL_W / 2}
					y1="14"
					x2={activeColumn.x + CELL_W / 2}
					y2={BASE_Y + 3}
					stroke="var(--accent)"
					stroke-width="1"
					stroke-dasharray="2 3"
					opacity="0.55"
				/>
			{/if}

			<!-- Discrete block columns -->
			{#each columns as col}
				<g>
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
			<span>2026: ground monitors · 1 km satellite PM2.5 · PakEmis · SLCPs · forecasts</span>
		</div>
	</div>
</div>
