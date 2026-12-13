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
			x: 64,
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
			x: 164,
			yPct: 170,
			humanV: 1.0,
			totalV: 1.2,
			pct: '~15%',
			total: '~1.2×',
			line: 'Autocomplete suggests snippets; total output still tracks human typing speed.'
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
			line: 'Most new code AI-written; whole scientific pipelines, apps, and migrations ship in days.'
		},
		{
			id: '2027',
			year: '2027+',
			x: 376,
			yPct: 32,
			humanV: 1.2,
			totalV: [20, 50],
			pct: '→ 100%',
			total: '20–50×',
			line: 'AI share flattens at the 100% ceiling while total software and scientific output shoots 20–50× past the human baseline.'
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
		const yRange = Array.isArray(m.totalV) ? ([logY(m.totalV[0]), logY(m.totalV[1])] as const) : null;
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

	const humanPts = milestones.map((m) => `${m.x} ${m.yHuman.toFixed(1)}`);
	const solidHumanPath = `M ${humanPts.slice(0, 4).join(' L ')}`;
	const dashedHumanPath = `M ${humanPts.slice(3).join(' L ')}`;

	// Start on index 2 ("Nov 2025") or index 3 ("2026") — default to index 3 (2026)
	let activeIdx = $state(3);
	const active = $derived(milestones[activeIdx]);

	function nextStep() {
		activeIdx = (activeIdx + 1) % milestones.length;
	}
</script>

<div class="space-y-3">
	<div class="grid gap-x-8 gap-y-4 md:grid-cols-2">
		<!-- Chart 1: Share of new code written by AI -->
		<div>
			<div class="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
				<span class="font-medium" style="color: var(--text);">Share of new code written by AI</span>
				<span class="mono text-[11px]" style="color: var(--muted);">illustrative, caps at 100%</span>
			</div>
			<svg
				viewBox="0 0 410 226"
				class="w-full rounded border"
				style="border-color: var(--border); background: var(--bg);"
				role="img"
				aria-label="Chart 1: Share of new code written by AI approaching 100 percent asymptotically around 2027"
			>
				<line
					x1="52"
					y1="30"
					x2="388"
					y2="30"
					stroke="var(--accent)"
					stroke-width="1"
					stroke-dasharray="3 4"
					opacity="0.55"
				/>
				<text
					x="58"
					y="22"
					fill="var(--accent)"
					font-size="10.5"
					font-weight="600"
					font-family="var(--font-mono)"
					opacity="0.9"
				>
					100% asymptote (~2027)
				</text>

				<!-- Y ticks -->
				<text x="45" y="34" text-anchor="end" fill="var(--dim)" font-size="9.5" font-family="var(--font-mono)">100%</text>
				<text x="45" y="116" text-anchor="end" fill="var(--dim)" font-size="9.5" font-family="var(--font-mono)">50%</text>
				<text x="45" y="198" text-anchor="end" fill="var(--dim)" font-size="9.5" font-family="var(--font-mono)">0%</text>

				<line x1="52" y1="30" x2="52" y2="196" stroke="var(--border)" stroke-width="1.2" />
				<line x1="52" y1="196" x2="388" y2="196" stroke="var(--border)" stroke-width="1.2" />

				<!-- S-curve -->
				<path
					d="M 64 194 C 118 192, 140 180, 164 170 C 206 152, 224 138, 248 120 C 278 96, 294 74, 314 60"
					fill="none"
					stroke="var(--accent)"
					stroke-width="2.8"
					stroke-linecap="round"
				/>
				<path
					d="M 314 60 C 336 44, 354 34, 376 32"
					fill="none"
					stroke="var(--accent)"
					stroke-width="2.6"
					stroke-dasharray="5 4"
					stroke-linecap="round"
				/>

				<!-- Crosshair for active milestone -->
				<line
					x1="52"
					y1={active.yPct}
					x2={active.x}
					y2={active.yPct}
					stroke="var(--accent)"
					stroke-width="1"
					stroke-dasharray="3 3"
					opacity="0.6"
				/>
				<line
					x1={active.x}
					y1={active.yPct}
					x2={active.x}
					y2="196"
					stroke="var(--muted)"
					stroke-width="1"
					stroke-dasharray="2 3"
					opacity="0.5"
				/>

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
						<circle cx={m.x} cy={m.yPct} r="11" fill="transparent" />
						<circle
							cx={m.x}
							cy={m.yPct}
							r={idx === activeIdx ? 5 : 3.2}
							fill={idx === activeIdx ? 'var(--accent)' : 'var(--surface)'}
							stroke="var(--accent)"
							stroke-width="2"
						/>
						<text
							x={m.x}
							y="213"
							text-anchor="middle"
							fill={idx === activeIdx ? 'var(--text)' : 'var(--dim)'}
							font-size="9"
							font-weight={idx === activeIdx ? '700' : '400'}
							font-family="var(--font-mono)"
						>
							{m.year}
						</text>
					</g>
				{/each}
			</svg>
		</div>

		<!-- Chart 2: Total software & scientific output produced (vs. 2024) -->
		<div>
			<div class="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
				<span class="font-medium" style="color: var(--text);">Total output produced (vs. 2024)</span>
				<span class="mono text-[11px]" style="color: var(--muted);">illustrative, human trend vs. AI</span>
			</div>
			<svg
				viewBox="0 0 410 226"
				class="w-full rounded border"
				style="border-color: var(--border); background: var(--bg);"
				role="img"
				aria-label="Chart 2: Total software produced comparing a flat human-only baseline against exponential AI-amplified volume rising toward 20 to 50x"
			>
				{#each Y_TICKS as tk}
					<line
						x1="52"
						y1={tk.y}
						x2="388"
						y2={tk.y}
						stroke="var(--border)"
						stroke-width="0.7"
						stroke-dasharray="2 4"
					/>
					<text
						x="45"
						y={tk.y + 3.5}
						text-anchor="end"
						fill="var(--dim)"
						font-size="9.5"
						font-family="var(--font-mono)"
					>
						{tk.label}
					</text>
				{/each}

				<line x1="52" y1="26" x2="52" y2="196" stroke="var(--border)" stroke-width="1.2" />
				<line x1="52" y1="196" x2="388" y2="196" stroke="var(--border)" stroke-width="1.2" />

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
					x="380"
					y="182"
					text-anchor="end"
					fill="var(--muted)"
					font-size="10"
					font-weight="600"
					font-family="var(--font-mono)"
				>
					Humans alone (~1×)
				</text>

				<!-- Humans + AI (20-50x) -->
				<path d={solidTotalPath} fill="none" stroke="var(--accent)" stroke-width="2.8" stroke-linecap="round" />
				<path
					d={dashedTotalPath}
					fill="none"
					stroke="var(--accent)"
					stroke-width="2.8"
					stroke-dasharray="5 4"
					stroke-linecap="round"
				/>
				<text
					x="372"
					y="22"
					text-anchor="end"
					fill="var(--accent)"
					font-size="10.5"
					font-weight="700"
					font-family="var(--font-mono)"
				>
					Humans + AI (20–50×)
				</text>

				<!-- Crosshair -->
				<line
					x1="52"
					y1={active.yTotal}
					x2={active.x}
					y2={active.yTotal}
					stroke="var(--accent)"
					stroke-width="1"
					stroke-dasharray="3 3"
					opacity="0.6"
				/>
				<line
					x1={active.x}
					y1={active.yTotal}
					x2={active.x}
					y2="196"
					stroke="var(--muted)"
					stroke-width="1"
					stroke-dasharray="2 3"
					opacity="0.5"
				/>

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
						<circle cx={m.x} cy={m.yTotal} r="11" fill="transparent" />
						<circle
							cx={m.x}
							cy={m.yTotal}
							r={idx === activeIdx ? 5 : 3.2}
							fill={idx === activeIdx ? 'var(--accent)' : 'var(--surface)'}
							stroke="var(--accent)"
							stroke-width="2"
						/>
						<text
							x={m.x}
							y="213"
							text-anchor="middle"
							fill={idx === activeIdx ? 'var(--text)' : 'var(--dim)'}
							font-size="9"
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

	<!-- Milestone readout bar -->
	<div
		class="flex flex-wrap items-baseline justify-between gap-3 border-t pt-2.5 text-xs"
		style="border-color: var(--border);"
	>
		<div class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
			<span class="mono font-bold" style="color: var(--text);">{active.year}</span>
			<span class="mono font-semibold" style="color: var(--accent);">AI {active.pct}</span>
			<span class="mono font-semibold" style="color: var(--accent);">Total {active.total}</span>
			<span style="color: var(--muted);"> — {active.line}</span>
		</div>
		<button
			type="button"
			onclick={nextStep}
			class="mono cursor-pointer text-xs font-semibold underline underline-offset-4"
			style="color: var(--accent);"
		>
			Next ({activeIdx + 1}/{milestones.length}) →
		</button>
	</div>
</div>
