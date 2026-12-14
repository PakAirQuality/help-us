<script lang="ts">
	import { onMount } from 'svelte';

	let {
		cleared = false,
		onToggleSky,
		onOriginClick
	}: {
		cleared?: boolean;
		onToggleSky?: () => void;
		onOriginClick?: () => void;
	} = $props();

	// Square pixel-block matrix inspired by khalido.dev Slide 01
	const COLS = 30; // 2016 .. 2026 (3 seasonal samples per year)
	const MAX_ROWS = 14;
	const CELL = 12;
	const GAP = 4.5;
	const STEP = CELL + GAP;
	const PAD_X = 8;
	const PAD_TOP = 10;
	const BASE_Y = PAD_TOP + MAX_ROWS * STEP;
	const SVG_W = PAD_X * 2 + COLS * STEP - GAP;
	const SVG_H = BASE_Y + 28;
	const WHO_LINE_Y = BASE_Y - 3 * STEP + GAP / 2;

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

	function hash(a: number, b: number): number {
		const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
		return s - Math.floor(s);
	}

	// Ambient sparse backdrop squares (like khalido.dev Page 1 dot/square field)
	const BACKDROP_CELLS: Array<{ x: number; y: number; o: number }> = [];
	for (let c = 0; c < COLS; c++) {
		for (let r = 0; r < MAX_ROWS; r++) {
			const h = hash(c + 3, r + 11);
			if (h > 0.72) {
				BACKDROP_CELLS.push({
					x: PAD_X + c * STEP,
					y: BASE_Y - (r + 1) * STEP,
					o: 0.08 + (h - 0.72) * 0.25
				});
			}
		}
	}

	function milestoneForYear(yr: number): { yrLabel: string; text: string } {
		if (yr < 2017.5) return { yrLabel: '2016', text: 'first open monitor in Lahore' };
		if (yr < 2019.8) return { yrLabel: '2018', text: 'citizen sensors reach Karachi & Islamabad' };
		if (yr < 2021.3) return { yrLabel: '2020', text: 'lockdowns reveal source-drop baseline' };
		if (yr < 2023.5) return { yrLabel: '2022', text: 'population-weighted siting across 9 cities' };
		if (yr < 2025.3) return { yrLabel: '2024', text: 'national landscape report & 1 km satellite PM2.5' };
		return { yrLabel: '2026', text: 'Hawanama, PakEmis & SLCP tracking' };
	}

	function colFromPointerEvent(e: PointerEvent): number {
		if (!svgEl) return 0;
		const rect = svgEl.getBoundingClientRect();
		const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * SVG_W;
		const idx = Math.round((relX - PAD_X - CELL / 2) / STEP);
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
	}

	const columns = $derived.by<ColumnState[]>(() => {
		const out: ColumnState[] = [];
		for (let c = 0; c < COLS; c++) {
			const progress = c / (COLS - 1);
			const year = 2016 + progress * 10;

			// Distinct seasonal sine wave across 2016..2026
			const seasonal =
				0.5 + 0.5 * Math.sin(progress * Math.PI * 2 * 4.5 - Math.PI * 0.45 + phase * 0.28);
			const ripple = 0.5 + 0.5 * Math.sin(c * 0.48 - phase * 1.15);
			const combinedWave = seasonal * 0.72 + ripple * 0.28;

			// Coverage grows from sparse 2016 points to dense 2026 high-res monitoring
			const coverage = 0.16 + 0.84 * Math.pow(progress, 0.82);
			const isLockdown = year >= 2020.0 && year <= 2020.8;
			const lockdownDip = isLockdown ? 0.55 : 1.0;

			let interactiveBoost = 0;
			if (hoverCol !== null) {
				const dist = Math.abs(c - hoverCol);
				if (dist < 4.5) {
					interactiveBoost += Math.cos((dist / 4.5) * (Math.PI / 2)) * 2.2;
				}
			}
			if (pulseOrigin !== null && pulseAge < 3.6) {
				const dist = Math.abs(c - pulseOrigin);
				const waveFront = pulseAge * 10;
				const envelope = Math.exp(-Math.pow(dist - waveFront, 2) / 8) * Math.exp(-pulseAge * 0.75);
				interactiveBoost += Math.sin((dist - waveFront) * 1.1) * 3.0 * envelope;
			}

			let targetBlocks: number;
			if (cleared) {
				targetBlocks = Math.max(
					1,
					Math.min(5, Math.round(1.6 + combinedWave * 2.0 + interactiveBoost * 0.5))
				);
			} else {
				const raw =
					(1.1 + combinedWave * (MAX_ROWS - 1.6)) *
						coverage *
						lockdownDip *
						(0.88 + hash(c, 5) * 0.22) +
					interactiveBoost;

				if (c < 4 && c % 2 === 1 && interactiveBoost < 0.7) {
					targetBlocks = 0;
				} else if (c < 6) {
					targetBlocks = Math.max(1, Math.min(5, Math.round(raw)));
				} else {
					targetBlocks = Math.max(1, Math.min(MAX_ROWS, Math.round(raw)));
				}
			}

			out.push({
				c,
				x: PAD_X + c * STEP,
				year,
				blocks: targetBlocks
			});
		}
		return out;
	});

	const activeColumn = $derived(hoverCol !== null ? columns[hoverCol] : null);
	const activeMilestone = $derived(
		activeColumn ? milestoneForYear(activeColumn.year) : null
	);

	function blockColor(rowIdx: number, totalBlocks: number, isCleared: boolean): string {
		if (isCleared) {
			return rowIdx <= 1 ? 'var(--success)' : 'var(--accent)';
		}
		const ratio = rowIdx / Math.max(1, MAX_ROWS - 1);
		if (rowIdx === totalBlocks - 1 && totalBlocks >= 10) return 'var(--danger)';
		if (ratio >= 0.72) return 'var(--danger)';
		if (ratio >= 0.48) return 'var(--warn)';
		if (ratio >= 0.2) return 'var(--accent)';
		return 'var(--success)';
	}

	function blockOpacity(rowIdx: number, totalBlocks: number, colIdx: number): number {
		if (hoverCol !== null && Math.abs(colIdx - hoverCol) <= 1) return 1;
		if (rowIdx === totalBlocks - 1) return 0.98;
		return 0.58 + (rowIdx / Math.max(1, totalBlocks)) * 0.36;
	}

	const YEAR_TICKS = [2016, 2018, 2020, 2022, 2024, 2026].map((yr) => {
		const frac = (yr - 2016) / 10;
		const col = Math.round(frac * (COLS - 1));
		return { yr, x: PAD_X + col * STEP + CELL / 2 };
	});
</script>

<!-- Borderless interactive block wave floating directly on the slide canvas -->
<div class="w-full select-none">
	<svg
		bind:this={svgEl}
		data-interactive-scrub=""
		viewBox="0 0 {SVG_W} {SVG_H}"
		class="block w-full cursor-crosshair touch-none overflow-visible"
		role="img"
		aria-label="Interactive 2016 to 2026 block sine wave showing Pakistan air quality data growing from one sensor to a national record"
		onpointermove={onPointerMove}
		onpointerdown={onPointerDown}
		onpointerup={onPointerUp}
		onpointerleave={() => {
			hoverCol = null;
			isPointerDown = false;
		}}
	>
		<!-- Subtle ambient matrix backdrop -->
		{#each BACKDROP_CELLS as bg}
			<rect
				x={bg.x}
				y={bg.y}
				width={CELL}
				height={CELL}
				rx="2"
				fill="var(--text)"
				opacity={bg.o}
			/>
		{/each}

		<!-- WHO 24h clean-air horizon line -->
		<line
			x1={PAD_X}
			y1={WHO_LINE_Y}
			x2={SVG_W - PAD_X}
			y2={WHO_LINE_Y}
			stroke={cleared ? 'var(--success)' : 'var(--border)'}
			stroke-width={cleared ? '1.3' : '1'}
			stroke-dasharray="3 4"
			opacity={cleared ? '0.9' : '0.65'}
		/>

		<!-- Hover scrub hairline -->
		{#if activeColumn}
			<line
				x1={activeColumn.x + CELL / 2}
				y1={PAD_TOP}
				x2={activeColumn.x + CELL / 2}
				y2={BASE_Y + 2}
				stroke="var(--accent)"
				stroke-width="1"
				stroke-dasharray="2 3"
				opacity="0.55"
			/>
		{/if}

		<!-- Sine-wave block stacks -->
		{#each columns as col}
			<g>
				{#each Array.from({ length: col.blocks }) as _, r}
					<rect
						x={col.x}
						y={BASE_Y - (r + 1) * STEP}
						width={CELL}
						height={CELL}
						rx="2"
						fill={blockColor(r, col.blocks, cleared)}
						opacity={blockOpacity(r, col.blocks, col.c)}
					/>
				{/each}
			</g>
		{/each}

		<!-- Baseline & year ticks -->
		<line
			x1={PAD_X}
			y1={BASE_Y + 3}
			x2={SVG_W - PAD_X}
			y2={BASE_Y + 3}
			stroke="var(--border)"
			stroke-width="1"
		/>

		{#each YEAR_TICKS as tk}
			{#if tk.yr === 2016 && onOriginClick}
				<text
					x={tk.x}
					y={BASE_Y + 20}
					text-anchor="middle"
					fill="var(--text)"
					font-size="11"
					font-weight="600"
					font-family="var(--font-mono)"
					class="cursor-pointer"
					role="button"
					tabindex="0"
					aria-label="Inspect 2016 origin trace"
					onclick={(e) => {
						e.stopPropagation();
						onOriginClick();
					}}
					onkeydown={(e) => {
						if (e.key === 'Enter' || e.key === ' ') {
							e.preventDefault();
							onOriginClick();
						}
					}}
				>
					{tk.yr}
				</text>
			{:else}
				<text
					x={tk.x}
					y={BASE_Y + 20}
					text-anchor="middle"
					fill={tk.yr === 2016 || tk.yr === 2026 ? 'var(--text)' : 'var(--dim)'}
					font-size="11"
					font-weight={tk.yr === 2016 || tk.yr === 2026 ? '600' : '400'}
					font-family="var(--font-mono)"
				>
					{tk.yr}
				</text>
			{/if}
		{/each}
	</svg>

	<!-- Clean minimal caption line (exact khalido.dev Page 1 style) -->
	<div class="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-[13px]">
		<div class="min-w-0 truncate">
			{#if cleared}
				<span style="color: var(--success);">WHO ≤ 15 µg/m³</span>
				<span style="color: var(--muted);"> clean-air horizon</span>
			{:else if activeMilestone}
				<span style="color: var(--accent);">{activeMilestone.yrLabel}</span>
				<span style="color: var(--text);"> {activeMilestone.text}</span>
			{:else}
				<span style="color: var(--muted);">trace</span>
				<span style="color: var(--text);"> 2016 → 2026 · hover or click wave</span>
			{/if}
		</div>

		{#if onToggleSky}
			<button
				type="button"
				onclick={() => onToggleSky()}
				class="cursor-pointer text-xs underline decoration-dotted underline-offset-4 transition-opacity hover:opacity-80"
				style="color: {cleared ? 'var(--success)' : 'var(--dim)'};"
			>
				{cleared ? 'restore wave' : 'WHO ≤ 15 preview'}
			</button>
		{/if}
	</div>
</div>
