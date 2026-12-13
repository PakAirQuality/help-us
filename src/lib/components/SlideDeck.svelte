<script lang="ts">
	import { onMount } from 'svelte';
	import { LayoutGrid, Maximize2, Minimize2, StickyNote } from '@lucide/svelte';
	import type { HawanamaLiveSnapshot } from '$lib/server/hawanama';
	import ExponentialCharts from './ExponentialCharts.svelte';
	import InversionSim from './InversionSim.svelte';

	let {
		hawanama,
		selectedCityIdx = $bindable(0),
		skyCleared = false,
		onToggleSky,
		onNotesOpened
	}: {
		hawanama: HawanamaLiveSnapshot;
		selectedCityIdx?: number;
		skyCleared: boolean;
		onToggleSky: () => void;
		onNotesOpened?: () => void;
	} = $props();

	interface RefLink {
		label: string;
		href: string;
	}

	interface SlideDef {
		act: string;
		kicker: string;
		title: string;
		refs: RefLink[];
		notes: string[];
	}

	const SLIDES: SlideDef[] = [
		{
			act: 'Act I · The Atmosphere',
			kicker: 'THE ATMOSPHERIC BOUNDARY LAYER · LIVE HAWANAMA',
			title: "Why Pakistan's winter sky compresses into poison",
			refs: [
				{ label: 'Hawanama Live Map', href: 'https://hawanama.org' },
				{
					label: "PAQI — Unveiling Pakistan's Air Pollution (Ch. 2)",
					href: 'https://doi.org/10.5281/zenodo.17629179'
				},
				{ label: 'EPIC UChicago AQLI (4.4 yrs lost in Lahore)', href: 'https://aqli.epic.uchicago.edu/' }
			],
			notes: [
				'In late autumn and winter, rapid radiative cooling chills surface air beneath a warmer layer aloft — forming a thermal inversion cap at ~120 m instead of 1,600 m.',
				'With the Himalaya and Hindu Kush hemming the airshed to the north, identical daily emissions from kilns, vehicles, boilers, and crop fires compress >10× near the ground.',
				'Drag the boundary-layer lid or step through 01–04 above: we cannot switch off winter meteorology, so cutting emissions at the source is the only durable fix.'
			]
		},
		{
			act: 'Act I · Systems & Horizon',
			kicker: '2016 → 2026 · PAQI',
			title: 'Why working on clean air touches everything',
			refs: [
				{ label: 'pakairquality.com', href: 'https://pakairquality.com' },
				{ label: 'PakEmis Emissions Explorer', href: 'https://emissions.hawanama.org' },
				{ label: 'PAQI Daily Reports', href: 'https://reports.hawanama.org' },
				{
					label: 'Satellite PM2.5 Mapping (Zenodo)',
					href: 'https://github.com/PakAirQuality/pak_quality_estimation'
				}
			],
			notes: [
				'PAQI began in 2016 when Abid Omar put a single monitor online in Lahore because public air-quality data did not exist.',
				'Air is where every physical system in a country meets: grid reliability, fuel standards, transport, industrial boilers, brick kilns, agriculture, and HKH glacier melt.',
				'London, Los Angeles, and Beijing proved severe particulate pollution is solvable within a generation when policy is tied to credible measurement.'
			]
		},
		{
			act: 'Act II · The Shift',
			kicker: '2011 → 2026',
			title: 'Software is eating the world — exponentially',
			refs: [
				{
					label: 'Marc Andreessen — Why Software Is Eating the World (2011)',
					href: 'https://a16z.com/why-software-is-eating-the-world/'
				},
				{
					label: 'Anthropic — Claude Fable & Mythos 5.2 (Nov 2026)',
					href: 'https://www.anthropic.com/claude-fable-and-mythos-5-2'
				},
				{
					label: 'Simon Willison — Three LLM inflection points',
					href: 'https://simonwillison.net/2026/Nov/24/llm-inflection-points/'
				},
				{
					label: 'METR Long Tasks',
					href: 'https://metr.org/blog/2025-03-19-measuring-ai-ability-to-complete-long-tasks/'
				}
			],
			notes: [
				'2011: Andreessen, “Software is eating the world”.',
				'Two shifts at once: AI writes most new code, and far more software and scientific tooling gets built.',
				'Both charts are illustrative — the direction is the point. Nov 2025: coding agents crossed the daily bar with files, terminal, and tests.',
				'Models keep leapfrogging each other. Stay model-agnostic and don’t lock to one vendor.'
			]
		},
		{
			act: 'Act II · The Shift',
			kicker: 'INSIDE BIG FIRMS',
			title: 'Small high-agency teams doing the work of dozens',
			refs: [
				{
					label: 'Ethan Mollick on X',
					href: 'https://x.com/emollick/status/2125267894644916669'
				},
				{
					label: 'Ethan Mollick — the follow-up post',
					href: 'https://x.com/emollick/status/2125268803206398206'
				},
				{
					label: 'The Dot and the Swarm',
					href: 'https://www.oneusefulthing.org/p/the-dot-and-the-swarm'
				}
			],
			notes: [
				'Mollick is hearing this from manufacturers and financial services, not startups.',
				'Inside large firms, there is no playbook yet and the fights are about departmental politics rather than technology.',
				'At an independent public-interest institution like PAQI, there are zero turf wars: national-scale satellite vision, atmospheric models, and public tools ship directly.'
			]
		},
		{
			act: 'Act II · The Shift',
			kicker: 'EMPIRICAL EVIDENCE, NOT HYPE',
			title: 'Anthropic Research (2026) — and changing the workflow',
			refs: [
				{
					label: 'Anthropic — Working with AI (Nov 2026)',
					href: 'https://www.anthropic.com/research/working-with-ai'
				},
				{
					label: 'Anthropic — Employment at Anthropic (Oct 2026)',
					href: 'https://www.anthropic.com/research/employment-at-anthropic'
				},
				{
					label: 'OpenAI — How Orgs Use AI (8.3× gap)',
					href: 'https://openai.com/index/how-organizations-use-ai-evidence-from-chatgpt/'
				},
				{
					label: 'OpenAI — Work at the Frontier',
					href: 'https://openai.com/index/work-at-the-frontier-how-ai-is-expanding-what-people-do-at-work/'
				},
				{ label: 'kotools (ko CLI)', href: 'https://kotools.khalido.dev/' }
			],
			notes: [
				'Inside Anthropic: 6 hours of AI agent work per human hour company-wide (19× in R&D); non-technical staff went from 2 to 90 coding-agent sessions/month.',
				'OpenAI & Wharton across 1,500+ organisations: the top 10% of adopters get 8.3× the output per user.',
				'Anthropic’s scatter plot across ~300 enterprise use cases (r = +0.39): high-value AI comes from changing the workflow around sharp composable tools (like kotools) and verification loops — not ad-hoc chat.'
			]
		},
		{
			act: 'Act III · Ownership',
			kicker: 'REAL OWNERSHIP',
			title: 'What real ownership looks like',
			refs: [
				{
					label: 'Anthropic — Working with AI',
					href: 'https://www.anthropic.com/research/working-with-ai'
				},
				{
					label: 'PakAirQuality/pakemis-explorer',
					href: 'https://github.com/PakAirQuality/pakemis-explorer'
				},
				{ label: 'Hamel Husain — AI Evals FAQ', href: 'https://hamel.dev/blog/posts/evals-faq/' }
			],
			notes: [
				'A Git repo and three diagrams isn’t ownership.',
				'Ownership: someone inside can trace a number on a map or inventory table all the way back to the raw satellite pass or source ledger, fix it, and update the check.',
				'An outside firm isn’t there on a Tuesday morning in November when Lahore hits 430 µg/m³ and a number looks wrong.'
			]
		},
		{
			act: 'Act III · Close',
			kicker: 'WHAT TO DO NEXT',
			title: 'Talk is cheap. Build something useful.',
			refs: [
				{
					label: 'Khalid Omar — You can build this yourself',
					href: 'https://khalido.dev/blog/you-can-build-this-yourself'
				},
				{
					label: 'Sean Goedecke — When in doubt, flail about',
					href: 'https://www.seangoedecke.com/when-in-doubt-flail-about/'
				},
				{
					label: 'Simon Willison — NICAR 2026 Workshop',
					href: 'https://simonw.github.io/nicar-2026-coding-agents/'
				}
			],
			notes: [
				'Waiting for perfect specs is a trap. Give curious builders frontier tools, real satellite and atmospheric data, and a concrete national problem.',
				'Compare plain physics/SQL/Python and AI side by side — plain code is always allowed to win.',
				'Scroll below the deck to share three things worth reading and one problem PAQI should build or sharpen next.'
			]
		}
	];

	let current = $state(0);
	let showGrid = $state(false);
	let showNotes = $state(false);
	let isFullscreen = $state(false);
	let deckEl = $state<HTMLElement | null>(null);

	function prev() {
		if (current > 0) current -= 1;
	}

	function next() {
		if (current < SLIDES.length - 1) current += 1;
	}

	function toggleNotes() {
		showNotes = !showNotes;
		if (showNotes) onNotesOpened?.();
	}

	async function toggleFullscreen() {
		if (!deckEl) return;
		if (!document.fullscreenElement) {
			await deckEl.requestFullscreen().catch(() => {});
		} else {
			await document.exitFullscreen().catch(() => {});
		}
	}

	onMount(() => {
		function onFsChange() {
			isFullscreen = Boolean(document.fullscreenElement);
		}
		function onKeydown(e: KeyboardEvent) {
			const tag = (e.target as HTMLElement | null)?.tagName;
			if (
				tag === 'INPUT' ||
				tag === 'TEXTAREA' ||
				tag === 'SELECT' ||
				(e.target as HTMLElement | null)?.isContentEditable
			) {
				return;
			}
			if (e.metaKey || e.ctrlKey || e.altKey) return;

			if (e.key === 'ArrowRight') {
				e.preventDefault();
				next();
			} else if (e.key === 'ArrowLeft') {
				e.preventDefault();
				prev();
			} else if (e.key === 'n' || e.key === 'N') {
				e.preventDefault();
				toggleNotes();
			} else if (e.key === 'g' || e.key === 'G') {
				e.preventDefault();
				showGrid = !showGrid;
			} else if (e.key === 'f' || e.key === 'F') {
				e.preventDefault();
				toggleFullscreen();
			}
		}

		document.addEventListener('fullscreenchange', onFsChange);
		window.addEventListener('keydown', onKeydown);
		return () => {
			document.removeEventListener('fullscreenchange', onFsChange);
			window.removeEventListener('keydown', onKeydown);
		};
	});
</script>

<section
	bind:this={deckEl}
	data-presentation=""
	aria-label="Presentation: PAQI, Hawanama & Agentic Science"
	class="my-7 flex flex-col overflow-hidden rounded-xl border lg:relative lg:left-1/2 lg:w-[min(1040px,calc(100vw-2.5rem))] lg:-translate-x-1/2"
	style="border-color: var(--border); background: var(--surface);"
>
	<!-- Top khalido.dev deck control bar -->
	<div
		class="mono flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs sm:px-4"
		style="border-color: var(--border); background: var(--surface);"
	>
		<div class="flex min-w-0 items-center gap-1.5">
			<button
				type="button"
				onclick={prev}
				disabled={current === 0}
				aria-label="Previous slide"
				class="cursor-pointer rounded border px-2 py-0.5 text-[11px] transition-opacity disabled:cursor-not-allowed disabled:opacity-35"
				style="border-color: var(--border); color: var(--text);"
			>
				←
			</button>
			<button
				type="button"
				onclick={() => (showGrid = !showGrid)}
				aria-label="Toggle slide grid"
				class="cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums transition-opacity hover:opacity-80"
				style="background: var(--surface-2); color: var(--accent);"
			>
				{String(current + 1).padStart(2, '0')} / {String(SLIDES.length).padStart(2, '0')}
			</button>
			<button
				type="button"
				onclick={next}
				disabled={current === SLIDES.length - 1}
				aria-label="Next slide"
				class="cursor-pointer rounded border px-2 py-0.5 text-[11px] font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-35"
				style="border-color: var(--accent); color: var(--accent);"
			>
				→
			</button>
			<span class="hidden truncate pl-1.5 text-[11px] sm:inline" style="color: var(--muted);">
				{SLIDES[current].act}
			</span>
		</div>

		<div class="flex items-center gap-1">
			<button
				type="button"
				onclick={() => (showGrid = !showGrid)}
				aria-pressed={showGrid}
				title="Slide grid (G)"
				aria-label="Slide grid"
				class="cursor-pointer rounded p-1.5 transition-opacity hover:opacity-80"
				style="color: {showGrid ? 'var(--accent)' : 'var(--muted)'};"
			>
				<LayoutGrid size={16} strokeWidth={1.8} />
			</button>
			<button
				type="button"
				onclick={toggleNotes}
				aria-pressed={showNotes}
				title="Speaker notes (N)"
				aria-label="Speaker notes"
				class="cursor-pointer rounded p-1.5 transition-opacity hover:opacity-80"
				style="color: {showNotes ? 'var(--accent)' : 'var(--muted)'};"
			>
				<StickyNote size={16} strokeWidth={1.8} />
			</button>
			<button
				type="button"
				onclick={toggleFullscreen}
				title="Fullscreen (F)"
				aria-label="Toggle fullscreen"
				class="cursor-pointer rounded p-1.5 transition-opacity hover:opacity-80"
				style="color: var(--muted);"
			>
				{#if isFullscreen}
					<Minimize2 size={16} strokeWidth={1.8} />
				{:else}
					<Maximize2 size={16} strokeWidth={1.8} />
				{/if}
			</button>
		</div>
	</div>

	{#if showGrid}
		<div
			class="grid grid-cols-1 gap-2 border-b p-3 sm:grid-cols-2 lg:grid-cols-4"
			style="border-color: var(--border); background: var(--surface-2);"
		>
			{#each SLIDES as s, idx}
				<button
					type="button"
					onclick={() => {
						current = idx;
						showGrid = false;
					}}
					class="cursor-pointer rounded-lg border p-2.5 text-left transition-colors"
					style="border-color: {idx === current
						? 'var(--accent)'
						: 'var(--border)'}; background: var(--surface);"
				>
					<div class="mono text-[10px]" style="color: var(--accent);">
						{String(idx + 1).padStart(2, '0')} · {s.act}
					</div>
					<div class="mt-0.5 text-xs font-medium leading-snug">{s.title}</div>
				</button>
			{/each}
		</div>
	{/if}

	<!-- Slide Stage -->
	<div class="flex min-h-[430px] flex-1 flex-col justify-between p-5 sm:p-7">
		<div class="space-y-4">
			<!-- Uppercase Kicker + Slide Title -->
			<div>
				<div
					class="mono text-[11px] font-semibold tracking-wider uppercase"
					style="color: var(--accent);"
				>
					{SLIDES[current].kicker}
				</div>
				<h2 class="mt-1 text-xl font-bold tracking-tight sm:text-2xl lg:text-[26px]">
					{SLIDES[current].title}
				</h2>
			</div>

			{#if current === 0}
				<!-- SLIDE 01: Mahad's Temperature Inversion & Boundary Layer Compression -->
				<InversionSim
					cities={hawanama.cities}
					bind:selectedCityIdx
					{skyCleared}
					{onToggleSky}
				/>

				<div class="mono grid grid-cols-2 gap-2 pt-1 text-xs sm:grid-cols-4" style="color: var(--muted);">
					<div class="rounded border px-2.5 py-1.5" style="border-color: var(--border); background: var(--bg);">
						<div class="text-[10px] uppercase">regional monitors (24h)</div>
						<div class="text-sm font-semibold" style="color: var(--text);">
							{hawanama.activeStations24h?.toLocaleString('en-US') ?? '—'}
						</div>
					</div>
					<div class="rounded border px-2.5 py-1.5" style="border-color: var(--border); background: var(--bg);">
						<div class="text-[10px] uppercase">satellite fires (24h)</div>
						<div class="text-sm font-semibold" style="color: var(--text);">
							{hawanama.fires24h?.toLocaleString('en-US') ?? '—'}
						</div>
					</div>
					<div class="rounded border px-2.5 py-1.5" style="border-color: var(--border); background: var(--bg);">
						<div class="text-[10px] uppercase">Lahore life expectancy cost</div>
						<div class="text-sm font-semibold" style="color: var(--warn);">−4.4 years (AQLI)</div>
					</div>
					<div class="rounded border px-2.5 py-1.5" style="border-color: var(--border); background: var(--bg);">
						<div class="text-[10px] uppercase">feed status</div>
						<div class="text-sm font-semibold" style="color: {hawanama.live ? 'var(--success)' : 'var(--muted)'};">
							{hawanama.live ? '● live hawanama api' : '○ cached snapshot'}
						</div>
					</div>
				</div>
			{:else if current === 1}
				<!-- SLIDE 02: PAQI 2016->2026 & Why Clean Air Touches Everything -->
				<div class="grid gap-5 lg:grid-cols-[1.05fr_1.15fr]">
					<div class="space-y-3">
						<p class="text-sm leading-relaxed" style="color: var(--muted);">
							PAQI began in 2016 when Abid Omar placed a single monitor online in Lahore because
							reliable public air-quality data did not exist. Over a decade that grew into
							<a href="https://hawanama.org" target="_blank" rel="noopener" class="underline" style="color: var(--text);">Hawanama</a>,
							<a href="https://emissions.hawanama.org" target="_blank" rel="noopener" class="underline" style="color: var(--text);">PakEmis</a>
							(ten sectors, FY2015–16 to FY2023–24),
							<a href="https://reports.hawanama.org" target="_blank" rel="noopener" class="underline" style="color: var(--text);">PAQI Reports</a>,
							and peer-reviewed national research.
						</p>

						<div class="deck-win text-xs">
							<div class="deck-win-bar">
								<span>horizon · what is achievable here</span>
								<span style="color: var(--success);">target ≤ 15 µg/m³</span>
							</div>
							<div class="space-y-1.5 p-3 leading-relaxed" style="color: var(--muted);">
								<p>
									Polluted air is not the inevitable price of growth. London, Los Angeles, and
									Beijing each cut severe particulate pollution dramatically once measurement,
									public pressure, and source policy aligned.
								</p>
								<p style="color: var(--text);">
									Clean air is the baseline for a dignified life and a modern Pakistan.
								</p>
							</div>
						</div>
					</div>

					<div class="mono grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
						<div class="rounded-lg border p-3" style="border-color: var(--border); background: var(--bg);">
							<div class="font-semibold" style="color: var(--accent);">01 · energy &amp; the grid</div>
							<p class="mt-1 leading-relaxed" style="color: var(--muted);">
								Furnace oil, coal, and backup diesel generators firing across cities whenever grid supply falters.
							</p>
						</div>
						<div class="rounded-lg border p-3" style="border-color: var(--border); background: var(--bg);">
							<div class="font-semibold" style="color: var(--accent);">02 · transport &amp; fuels</div>
							<p class="mt-1 leading-relaxed" style="color: var(--muted);">
								Fuel quality, ageing two-stroke and diesel fleets, and car-first urban sprawl without mass transit.
							</p>
						</div>
						<div class="rounded-lg border p-3" style="border-color: var(--border); background: var(--bg);">
							<div class="font-semibold" style="color: var(--accent);">03 · industry, kilns &amp; fields</div>
							<p class="mt-1 leading-relaxed" style="color: var(--muted);">
								Unmonitored industrial boilers, brick kilns, waste burning, and narrow post-harvest residue windows.
							</p>
						</div>
						<div class="rounded-lg border p-3" style="border-color: var(--border); background: var(--bg);">
							<div class="font-semibold" style="color: var(--accent);">04 · glaciers &amp; governance</div>
							<p class="mt-1 leading-relaxed" style="color: var(--muted);">
								Black carbon settling on Hindu Kush–Himalaya ice, and an atmosphere that exposes cosmetic policy immediately.
							</p>
						</div>
					</div>
				</div>
			{:else if current === 2}
				<!-- SLIDE 03: 2011 -> 2026 Exponential Shift (Khalid's dual SVG curves) -->
				<p class="text-sm" style="color: var(--muted);">
					Two separate shifts: AI share approaching 100%, while total software and scientific output
					explodes past the human baseline.
				</p>
				<ExponentialCharts />
			{:else if current === 3}
				<!-- SLIDE 04: Ethan Mollick Quote Card -->
				<div class="space-y-4">
					<div
						class="rounded-xl border p-4 sm:p-5"
						style="border-color: var(--border-strong); background: var(--bg);"
					>
						<div class="flex flex-wrap items-center justify-between gap-2">
							<a
								href="https://x.com/emollick/status/2125267894644916669"
								target="_blank"
								rel="noopener"
								class="flex items-center gap-2.5 hover:opacity-85"
							>
								<span
									class="mono flex h-9 w-9 items-center justify-center rounded-full border text-xs font-bold"
									style="border-color: var(--accent); background: var(--surface-2); color: var(--accent);"
								>
									EM
								</span>
								<div>
									<div class="text-sm font-semibold">Ethan Mollick</div>
									<div class="mono text-[11px]" style="color: var(--muted);">
										@emollick · Wharton Professor
									</div>
								</div>
							</a>
							<a
								href="https://x.com/emollick/status/2125267894644916669"
								target="_blank"
								rel="noopener"
								class="mono text-xs hover:underline"
								style="color: var(--accent);"
							>
								2026 · View post on X ↗
							</a>
						</div>

						<blockquote
							class="mt-3.5 text-base leading-relaxed sm:text-lg"
							style="color: var(--text);"
						>
							“Thing I am hearing from a number of big firms, from manufacturers to financial
							services: we have scattered teams of 2–3 people using AI that are doing the work of
							dozens of folks in a fraction of the time, creating large-scale management fights over
							the implications and politics.”
						</blockquote>

						<div class="mono mt-4 flex flex-wrap gap-2 text-xs">
							<span
								class="rounded-full border px-3 py-1"
								style="border-color: var(--accent); color: var(--accent);"
							>
								Focused insiders
							</span>
							<span
								class="rounded-full border px-3 py-1"
								style="border-color: var(--accent); color: var(--accent);"
							>
								10×–100× output
							</span>
							<span
								class="rounded-full border px-3 py-1"
								style="border-color: var(--success); color: var(--success);"
							>
								Zero turf politics at PAQI
							</span>
						</div>
					</div>

					<p class="text-xs leading-relaxed sm:text-sm" style="color: var(--muted);">
						Why this matters for Pakistan's air: work that once demanded a sprawling institute and
						multi-year vendor contracts—mapping industrial kilns across every district from
						Sentinel-2, running operational atmospheric models, and telling visual science stories—can
						now be shipped directly by high-agency builders.
					</p>
				</div>
			{:else if current === 4}
				<!-- SLIDE 05: Anthropic Research (2026) & Changing the Workflow -->
				<div class="space-y-5">
					<p class="text-sm" style="color: var(--muted);">
						Inside an AI-native frontier lab, across 58 enterprises, and why
						<strong style="color: var(--text);">high-value AI means changing the workflow</strong>.
					</p>

					<div class="grid gap-6 md:grid-cols-2">
						<div class="rounded-xl border p-4" style="border-color: var(--border); background: var(--bg);">
							<div class="mono text-xs" style="color: var(--muted);">Inside Anthropic · Aug 2026</div>
							<div class="mono mt-1 text-5xl font-bold tracking-tight sm:text-6xl" style="color: var(--text);">
								6 : 1
							</div>
							<p class="mt-2 text-sm" style="color: var(--muted);">
								6 hours of AI agent work for every 1 hour of human work (19× in R&amp;D).
							</p>
						</div>

						<div class="rounded-xl border p-4" style="border-color: var(--border); background: var(--bg);">
							<div class="mono text-xs" style="color: var(--muted);">58 enterprises · ~300 use cases</div>
							<div class="mono mt-1 text-5xl font-bold tracking-tight sm:text-6xl" style="color: var(--text);">
								2 in 3
							</div>
							<p class="mt-2 text-sm" style="color: var(--muted);">
								Organisations investing in AI capacity and redesigned workflows rather than legacy layers.
							</p>
						</div>
					</div>

					<div
						class="mono flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs"
						style="border-color: var(--border); background: var(--bg);"
					>
						<span>
							Non-technical staff coding-agent sessions:
							<strong style="color: var(--accent);">2 → 90 / month</strong>
						</span>
						<span style="color: var(--muted);">·</span>
						<span>
							Top-decile orgs: <strong style="color: var(--accent);">8.3× output</strong> (OpenAI/Wharton)
						</span>
						<span style="color: var(--muted);">·</span>
						<a
							href="https://kotools.khalido.dev/"
							target="_blank"
							rel="noopener"
							class="underline"
							style="color: var(--success);"
						>
							sharp CLI tools + receipts (kotools) ↗
						</a>
					</div>
				</div>
			{:else if current === 5}
				<!-- SLIDE 06: Real Ownership -->
				<div class="flex flex-col justify-center space-y-5 py-3">
					<blockquote
						class="text-xl font-semibold leading-snug tracking-tight sm:text-2xl lg:text-3xl"
						style="color: var(--text);"
					>
						“Can someone on your team trace a number on a dashboard all the way back to the source,
						fix it, understand what the fix means, and update the eval?”
					</blockquote>

					<div class="deck-win text-xs">
						<div class="deck-win-bar">
							<span>pakemis &amp; hawanama · provenance invariant</span>
							<span style="color: var(--accent);">SHA-256 receipt</span>
						</div>
						<div class="space-y-1.5 p-3.5 leading-relaxed" style="color: var(--muted);">
							<div>
								→ A Git repository and three slide diagrams is not ownership. An outside contractor
								is not there on Tuesday morning in November when Lahore hits 432 µg/m³ and a tile
								looks wrong.
							</div>
							<div style="color: var(--text);">
								→ Every figure PAQI publishes traces back to a raw sensor packet, satellite retrieval,
								or source ledger—and missing days stay empty, never clamped or zero-filled.
							</div>
						</div>
					</div>
				</div>
			{:else}
				<!-- SLIDE 07: What To Do Next — Talk is cheap. Build something useful. -->
				<div class="space-y-4">
					<div class="deck-win text-xs sm:text-[13px]">
						<div class="deck-win-bar">
							<span>paqi://help-us — changing the workflow</span>
							<span style="color: var(--success);">ready</span>
						</div>
						<div class="divide-y p-3.5 sm:p-4" style="border-color: var(--border);">
							<div class="py-2 first:pt-0">
								<span style="color: var(--accent);">01 ·</span>
								<strong> Frontier tools + real physical data.</strong> Pair Claude Code, Codex, Gemini,
								Antigravity, and sharp CLI tools (<a href="https://kotools.khalido.dev/" target="_blank" rel="noopener" class="underline">kotools</a>)
								directly with multispectral satellite archives and atmospheric reanalysis.
							</div>
							<div class="py-2">
								<span style="color: var(--accent);">02 ·</span>
								<strong> Solve ground blind spots from orbit &amp; physics.</strong> Super-resolved
								Sentinel-2 kiln detection, TROPOMI plumes, boundary-layer dispersion models, and
								spatiotemporal forecasts.
							</div>
							<div class="py-2">
								<span style="color: var(--accent);">03 ·</span>
								<strong> Make the evidence unmistakable.</strong> Visual journalism, scientific
								animation, cartography, and plainspoken writing that connect the dots across Pakistan.
							</div>
							<div class="py-2 last:pb-0">
								<span style="color: var(--accent);">04 ·</span>
								<strong> Plain code &amp; physics are allowed to win.</strong> Own the code, write
								the eval, and never ship plausible-looking AI slop you cannot defend.
							</div>
						</div>
					</div>

					<div class="flex items-center justify-between pt-1">
						<span class="mono text-xs" style="color: var(--muted);">
							keys: ←/→ slides · G grid · N speaker notes · T theme · F fullscreen
						</span>
						<a href="#apply" class="terminal-btn">start step 01 ↓</a>
					</div>
				</div>
			{/if}
		</div>

		<!-- Bottom REF citation bar (exact khalido.dev pattern) -->
		<div
			class="mono mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-2.5 text-[11px]"
			style="border-color: var(--border); color: var(--muted);"
		>
			<span class="font-semibold" style="color: var(--dim);">REF:</span>
			{#each SLIDES[current].refs as ref}
				<a
					href={ref.href}
					target="_blank"
					rel="noopener"
					class="underline decoration-dotted underline-offset-3 transition-colors hover:opacity-85"
					style="color: var(--accent);"
				>
					{ref.label} ↗
				</a>
			{/each}
		</div>
	</div>

	<!-- khalido.dev-style Speaker Notes panel -->
	{#if showNotes}
		<div
			class="border-t px-5 py-3.5 text-xs leading-relaxed"
			style="border-color: var(--border); background: var(--surface-2);"
		>
			<div class="mono mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
				<span class="font-semibold uppercase" style="color: var(--accent);">
					SPEAKER NOTES · SLIDE {current + 1}
				</span>
				{#if current < SLIDES.length - 1}
					<button
						type="button"
						onclick={next}
						class="cursor-pointer hover:underline"
						style="color: var(--muted);"
					>
						Next → {SLIDES[current + 1].title}
					</button>
				{/if}
			</div>
			<ul class="space-y-1" style="color: var(--muted);">
				{#each SLIDES[current].notes as line}
					<li>• {line}</li>
				{/each}
			</ul>
		</div>
	{/if}
</section>
