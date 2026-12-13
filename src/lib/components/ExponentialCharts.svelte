<script lang="ts">
	interface Milestone {
		id: string;
		year: string;
		x: number;
		yPct: number;
		humanV: number;
		totalV: number | [number, number];
		pct: string;
		total: string;
		line: string;
	}

	const RAW_MILESTONES: Milestone[] = [
		{
			id: '2011',
			year: '2011',
			x: 62,
			yPct: 194,
			humanV: 0.6,
			totalV: 0.6,
			pct: '0%',
			total: '0.6×',
			line: '“Software is eating the world” — written 100% by hand.'
		},
		{
			id: '2024',
			year: '2022–24',
			x: 162,
			yPct: 170,
			humanV: 1.0,
			totalV: 1.2,
			pct: '~15%',
			total: '~1.2×',
			line: 'Autocomplete suggests snippets; output still tracks human typing speed.'
		},
		{
			id: '2025',
			year: 'Nov 2025',
			x: 248,
			yPct: 120,
			humanV: 1.05,
			totalV: 2.0,
			pct: '~45%',
			total: '~2×',
			line: 'Coding agents cross the daily bar with files, terminal, and tests.'
		},
		{
			id: '2026',
			year: '2026',
			x: 314,
			yPct: 60,
			humanV: 1.1,
			totalV: 5.0,
			pct: '~80%',
			total: '~5×',
			line: 'Most new code AI-written; total code ~5× (whole runtimes & pipelines rebuilt).'
		},
		{
			id: '2027',
			year: '2027+',
			x: 378,
			yPct: 32,
			humanV: 1.2,
			totalV: [20, 50],
			pct: '→ 100%',
			total: '20–50×',
			line: 'AI share flattens at 100% while total output shoots 20–50× past the human baseline.'
		}
	];

	function logY(val: number): number {
		const minLog = Math.log10(0.5);
		const maxLog = Math.log10(50);
		return 196 - ((Math.log10(val) - minLog) / (maxLog - minLog)) * 166;
	}

	const milestones = RAW_MILESTONES.map((m) => {
		const yHuman = logY(m.humanV);
		const midVal = Array.isArray(m.totalV) ? Math.sqrt(m.totalV[0] * m.totalV[1]) : m.totalV;
		const yTotal = logY(midVal);
		const yRange = Array.isArray(m.totalV)
			? ([logY(m.totalV[0]), logY(m.totalV[1])] as const)
			: null;
		return { ...m, yHuman, yTotal, yRange };
	});

	const Y_TICKS = [1, 5, 10, 50].map((v) => ({ label: `${v}×`, y: logY(v) }));

	// Catmull-Rom to cubic Bezier spline (exact khalido.dev geometry)
	function splineSegments(pts: Array<[number, number]>) {
		return pts.slice(0, -1).map((p, idx) => {
			const prev = pts[Math.max(0, idx - 1)];
			const next = pts[idx + 1];
			const next2 = pts[Math.min(pts.length - 1, idx + 2)];
			const fmt = (v: number) => v.toFixed(1);
			const c1 = `${fmt(p[0] + (next[0] - prev[0]) / 6)} ${fmt(p[1] + (next[1] - prev[1]) / 6)}`;
			const c2 = `${fmt(next[0] - (next2[0] - p[0]) / 6)} ${fmt(next[1] - (next2[1] - p[1]) / 6)}`;
			return {
				from: `${p[0]} ${fmt(p[1])}`,
				c: `C ${c1}, ${c2}, ${next[0]} ${fmt(next[1])}`
			};
		});
	}

	const segs = splineSegments(milestones.map((m) => [m.x, m.yTotal]));
	const solidTotalPath = `M ${segs[0].from} ${segs
		.slice(0, 3)
		.map((s) => s.c)
		.join(' ')}`;
	const dashedTotalPath = `M ${segs[3].from} ${segs[3].c}`;

	// Shaded area between Humans+AI and Humans-alone curve (matches PDF Page 2)
	const fullTotalSpline = `M ${segs[0].from} ${segs.map((s) => s.c).join(' ')}`;
	const reverseHumanLine = [...milestones]
		.reverse()
		.map((m) => `L ${m.x} ${m.yHuman.toFixed(1)}`)
		.join(' ');
	const areaBetweenPath = `${fullTotalSpline} ${reverseHumanLine} Z`;

	const humanPts = milestones.map((m) => `${m.x} ${m.yHuman.toFixed(1)}`);
	const solidHumanPath = `M ${humanPts.slice(0, 4).join(' L ')}`;
	const dashedHumanPath = `M ${humanPts.slice(3).join(' L ')}`;

	let activeIdx = $state(3); // Default to 2026 (~80%, ~5x) like PDF Page 2
	const active = $derived(milestones[activeIdx]);

	function nextStep() {
		activeIdx = (activeIdx + 1) % milestones.length;
	}
</script>

<!-- Borderless khalido.dev Page 2 dual interactive charts -->
<div class="space-y-4">
	<div class="grid gap-x-10 gap-y-6 md:grid-cols-2">
		<!-- Chart 1: Share of new code written by AI -->
		<div>
			<div class="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
				<span class="text-sm font-semibold" style="color: var(--heading);">
					Share of new code written by AI
				</span>
				<span class="text-xs" style="color: var(--dim);">illustrative, caps at 100%</span>
			</div>

			<svg
				viewBox="0 0 410 226"
				class="w-full overflow-visible"
				role="img"
				aria-label="Chart 1: Share of new code written by AI approaching 100 percent asymptotically around 2027"
			>
				<!-- 100% asymptote -->
				<line
					x1="50"
					y1="30"
					x2="390"
					y2="30"
					stroke="var(--accent)"
					stroke-width="1"
					stroke-dasharray="3 4"
					opacity="0.55"
				/>
				<text
					x="56"
					y="21"
					fill="var(--accent)"
					font-size="11"
					font-weight="600"
					font-family="var(--font-mono)"
				>
					100% asymptote (~2027)
				</text>

				<!-- Y ticks -->
				<text x="43" y="34" text-anchor="end" fill="var(--muted)" font-size="10.5" font-family="var(--font-mono)">100%</text>
				<text x="43" y="116" text-anchor="end" fill="var(--muted)" font-size="10.5" font-family="var(--font-mono)">50%</text>
				<text x="43" y="198" text-anchor="end" fill="var(--muted)" font-size="10.5" font-family="var(--font-mono)">0%</text>

				<line x1="50" y1="30" x2="50" y2="196" stroke="var(--border)" stroke-width="1" />
				<line x1="50" y1="196" x2="390" y2="196" stroke="var(--border)" stroke-width="1" />

				<!-- S-curve -->
				<path
					d="M 62 194 C 116 192, 138 180, 162 170 C 204 152, 224 138, 248 120 C 278 96, 294 74, 314 60"
					fill="none"
					stroke="var(--accent)"
					stroke-width="3"
					stroke-linecap="round"
				/>
				<path
					d="M 314 60 C 336 44, 356 34, 378 32"
					fill="none"
					stroke="var(--accent)"
					stroke-width="2.8"
					stroke-dasharray="5 4"
					stroke-linecap="round"
				/>

				<!-- Crosshair for active milestone -->
				<line
					x1="50"
					y1={active.yPct}
					x2={active.x}
					y2={active.yPct}
					stroke="var(--accent)"
					stroke-width="1"
					stroke-dasharray="3 3"
					opacity="0.55"
				/>
				<line
					x1={active.x}
					y1={active.yPct}
					x2={active.x}
					y2="196"
					stroke="var(--muted)"
					stroke-width="1"
					stroke-dasharray="2 3"
					opacity="0.45"
				/>

				<!-- Floating value callout above active point (e.g. ~80%) -->
				<text
					x={active.x - (activeIdx === 4 ? 14 : 6)}
					y={Math.max(46, active.yPct - 12)}
					text-anchor={activeIdx === 0 ? 'start' : 'end'}
					fill="var(--accent)"
					font-size="13"
					font-weight="700"
					font-family="var(--font-mono)"
				>
					{active.pct}
				</text>

				{#each milestones as m, idx}
					<g
						class="cursor-pointer"
						role="button"
						tabindex="0"
						aria-label="Select {m.year}"
						onclick={() => (activeIdx = idx)}
						onkeydown={(e) => {
							if (e.key === 'Enter' || e.key === ' ') activeIdx = idx;
						}}
					>
						<circle cx={m.x} cy={m.yPct} r="12" fill="transparent" />
						<circle
							cx={m.x}
							cy={m.yPct}
							r={idx === activeIdx ? 5.5 : 3.4}
							fill={idx === activeIdx ? 'var(--accent)' : 'var(--accent)'}
							stroke={idx === activeIdx ? 'var(--deck-bg)' : 'none'}
							stroke-width={idx === activeIdx ? 1.5 : 0}
						/>
						<text
							x={m.x}
							y="214"
							text-anchor="middle"
							fill={idx === activeIdx ? 'var(--heading)' : 'var(--muted)'}
							font-size="10.5"
							font-weight={idx === activeIdx ? '700' : '400'}
							font-family="var(--font-mono)"
						>
							{m.year}
						</text>
					</g>
				{/each}
			</svg>
		</div>

		<!-- Chart 2: Total code produced (vs. 2024) -->
		<div>
			<div class="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
				<span class="text-sm font-semibold" style="color: var(--heading);">
					Total code produced (vs. 2024)
				</span>
				<span class="text-xs" style="color: var(--dim);">illustrative, human trend vs. AI</span>
			</div>

			<svg
				viewBox="0 0 410 226"
				class="w-full overflow-visible"
				role="img"
				aria-label="Chart 2: Total code produced comparing humans alone against humans plus AI rising toward 20 to 50x"
			>
				<!-- Subtle shaded area between Humans+AI and Humans alone -->
				<path d={areaBetweenPath} fill="var(--accent)" opacity="0.1" />

				{#each Y_TICKS as tk}
					<text
						x="43"
						y={tk.y + 3.5}
						text-anchor="end"
						fill="var(--muted)"
						font-size="10.5"
						font-family="var(--font-mono)"
					>
						{tk.label}
					</text>
				{/each}

				<line x1="50" y1="26" x2="50" y2="196" stroke="var(--border)" stroke-width="1" />
				<line x1="50" y1="196" x2="390" y2="196" stroke="var(--border)" stroke-width="1" />

				<!-- Humans alone (~1x) -->
				<path d={solidHumanPath} fill="none" stroke="var(--muted)" stroke-width="2" stroke-linecap="round" />
				<path
					d={dashedHumanPath}
					fill="none"
					stroke="var(--muted)"
					stroke-width="2"
					stroke-dasharray="4 4"
					stroke-linecap="round"
				/>
				<text
					x="382"
					y="184"
					text-anchor="end"
					fill="var(--muted)"
					font-size="11"
					font-weight="600"
					font-family="var(--font-mono)"
				>
					Humans alone (~1×)
				</text>

				<!-- 2027+ range bar -->
				{#if milestones[4].yRange}
					<line
						x1={milestones[4].x}
						y1={milestones[4].yRange[0]}
						x2={milestones[4].x}
						y2={milestones[4].yRange[1]}
						stroke="var(--accent)"
						stroke-width="2.5"
						stroke-linecap="round"
						opacity="0.5"
					/>
				{/if}

				<!-- Humans + AI (20-50x) -->
				<path d={solidTotalPath} fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" />
				<path
					d={dashedTotalPath}
					fill="none"
					stroke="var(--accent)"
					stroke-width="2.8"
					stroke-dasharray="5 4"
					stroke-linecap="round"
				/>
				<text
					x="374"
					y="21"
					text-anchor="end"
					fill="var(--accent)"
					font-size="11.5"
					font-weight="700"
					font-family="var(--font-mono)"
				>
					Humans + AI (20–50×)
				</text>

				<!-- Crosshair -->
				<line
					x1="50"
					y1={active.yTotal}
					x2={active.x}
					y2={active.yTotal}
					stroke="var(--accent)"
					stroke-width="1"
					stroke-dasharray="3 3"
					opacity="0.55"
				/>
				<line
					x1={active.x}
					y1={active.yTotal}
					x2={active.x}
					y2="196"
					stroke="var(--muted)"
					stroke-width="1"
					stroke-dasharray="2 3"
					opacity="0.45"
				/>

				<!-- Floating value callout above active point (e.g. ~5x) -->
				<text
					x={active.x - (activeIdx === 4 ? 14 : 6)}
					y={Math.max(44, active.yTotal - 12)}
					text-anchor={activeIdx === 0 ? 'start' : 'end'}
					fill="var(--accent)"
					font-size="13"
					font-weight="700"
					font-family="var(--font-mono)"
				>
					{active.total}
				</text>

				{#each milestones as m, idx}
					<g
						class="cursor-pointer"
						role="button"
						tabindex="0"
						aria-label="Select {m.year}"
						onclick={() => (activeIdx = idx)}
						onkeydown={(e) => {
							if (e.key === 'Enter' || e.key === ' ') activeIdx = idx;
						}}
					>
						<circle cx={m.x} cy={m.yTotal} r="12" fill="transparent" />
						<circle
							cx={m.x}
							cy={m.yTotal}
							r={idx === activeIdx ? 5.5 : 3.4}
							fill="var(--accent)"
							stroke={idx === activeIdx ? 'var(--deck-bg)' : 'none'}
							stroke-width={idx === activeIdx ? 1.5 : 0}
						/>
						<text
							x={m.x}
							y="214"
							text-anchor="middle"
							fill={idx === activeIdx ? 'var(--heading)' : 'var(--muted)'}
							font-size="10.5"
							font-weight={idx === activeIdx ? '700' : '400'}
							font-family="var(--font-mono)"
						>
							{m.year}
						</text>
					</g>
				{/each}
			</svg>
		</div>
	</div>

	<!-- Milestone readout bar (matches Screenshot 1) -->
	<div
		class="flex flex-wrap items-baseline justify-between gap-3 border-t pt-3.5 text-xs sm:text-[13px]"
		style="border-color: var(--border);"
	>
		<div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
			<span class="font-bold" style="color: var(--heading);">{active.year}</span>
			<span class="font-semibold" style="color: var(--accent);">AI {active.pct}</span>
			<span class="font-semibold" style="color: var(--accent);">Total {active.total}</span>
			<span style="color: var(--muted);">{active.line}</span>
		</div>
		<button
			type="button"
			onclick={nextStep}
			class="cursor-pointer font-semibold underline underline-offset-4"
			style="color: var(--accent);"
		>
			Next ({activeIdx + 1}/{milestones.length}) →
		</button>
	</div>
</div>
