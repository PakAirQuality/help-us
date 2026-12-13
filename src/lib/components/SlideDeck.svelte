<script lang="ts">
	import { onMount } from 'svelte';
	import { LayoutGrid, Maximize2, Minimize2, Moon, StickyNote, Sun } from '@lucide/svelte';
	import { bandForPm25 } from '$lib/aqi';
	import type { HawanamaLiveSnapshot } from '$lib/server/hawanama';
	import BlockWave from './BlockWave.svelte';
	import ExponentialCharts from './ExponentialCharts.svelte';

	let {
		hawanama,
		selectedCityIdx = $bindable(0),
		skyCleared = false,
		isDark = true,
		onToggleTheme,
		onToggleSky,
		onNotesOpened
	}: {
		hawanama: HawanamaLiveSnapshot;
		selectedCityIdx?: number;
		skyCleared: boolean;
		isDark: boolean;
		onToggleTheme: () => void;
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
			act: 'Intro',
			kicker: 'PAKISTAN AIR QUALITY INITIATIVE · 2016 → 2026',
			title: 'Evidence for cleaner air in Pakistan.',
			refs: [
				{ label: 'pakairquality.com', href: 'https://pakairquality.com' },
				{ label: 'hawanama.org', href: 'https://hawanama.org' },
				{ label: 'emissions.hawanama.org', href: 'https://emissions.hawanama.org' }
			],
			notes: [
				'In 2016 there was almost no public air-quality data in Pakistan: sparse, isolated points on the left.',
				'Over ten seasonal waves, that single Lahore sensor grew into an open national record combining ground networks, daily 1 km satellite PM2.5, fire tracking, and a ten-sector emissions inventory.',
				'Hover or click across the wave to explore 2016 to 2026 milestones, or preview the WHO clean-air horizon.'
			]
		},
		{
			act: 'Act I · The Stakes',
			kicker: 'WHY THIS PROBLEM · PM2.5 & SLCPs',
			title: 'Solving air pollution solves everything.',
			refs: [
				{
					label: "PAQI — Unveiling Pakistan's Air Pollution",
					href: 'https://doi.org/10.5281/zenodo.17629179'
				},
				{
					label: 'EPIC UChicago AQLI (4.4 yrs lost in Lahore)',
					href: 'https://aqli.epic.uchicago.edu/'
				},
				{ label: 'Hawanama Live Map', href: 'https://hawanama.org' }
			],
			notes: [
				'Air pollution is not a siloed environmental topic. Air is where every physical system in a country meets.',
				'Short-Lived Climate Pollutants (SLCPs) link local air directly to climate and water security: black carbon from kilns, diesel, and crop fires settles on Hindu Kush-Himalaya glaciers and accelerates snowmelt, while methane (CH4) drives rapid near-term warming.',
				'Because the atmosphere responds directly to real source reductions and exposes cosmetic fixes immediately, cleaning the air forces modernising energy, transport, industry, agriculture, and governance together.'
			]
		},
		{
			act: 'Act I · The Record',
			kicker: '2016 → 2026 · OPEN INFRASTRUCTURE',
			title: 'Ten years of measuring what nobody else would publish.',
			refs: [
				{ label: 'Hawanama', href: 'https://hawanama.org' },
				{ label: 'PakEmis Explorer', href: 'https://emissions.hawanama.org' },
				{ label: 'PAQI Reports', href: 'https://reports.hawanama.org' },
				{
					label: 'Satellite PM2.5 Mapping (Public Repo)',
					href: 'https://github.com/PakAirQuality/pak_quality_estimation'
				}
			],
			notes: [
				'PAQI began in 2016 when Abid Omar put one low-cost sensor online in Lahore. Without data, there is no accountability.',
				'Everything PAQI publishes is open under CC BY 4.0 and MIT, cited by doctors, journalists, universities, courts, and federal and provincial institutions.',
				'London, Los Angeles, and Beijing proved dirty air is not the inevitable price of growth. The same is achievable here.'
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
				'2011: Andreessen, "Software is eating the world".',
				'Two shifts at once: AI writes most new code, and far more software and scientific tooling gets built.',
				'Both charts are illustrative. The direction is the point: Nov 2025 crossed the daily bar for coding agents with files, terminal, and tests; late 2026 unlocks whole spatial pipelines and apps in days.',
				'Models keep leapfrogging each other. Do not lock to one vendor.'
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
				'Mollick is hearing this from manufacturers and financial services, not just tech startups.',
				'His follow-up post: there is no playbook yet, and these teams cut across departments, so big firms fight over structure and politics rather than shipping.',
				'At PAQI, there are zero corporate turf wars: every gain in leverage goes straight into national environmental intelligence.'
			]
		},
		{
			act: 'Act II · The Shift',
			kicker: 'EMPIRICAL EVIDENCE, NOT HYPE',
			title: 'High-value AI means changing the workflow',
			refs: [
				{
					label: 'Anthropic — Working with AI (Nov 2026)',
					href: 'https://www.anthropic.com/research/working-with-ai'
				},
				{
					label: 'Simon Willison — Agentic Engineering Patterns',
					href: 'https://simonwillison.net/guides/agentic-engineering-patterns/'
				},
				{
					label: 'OpenAI — How Orgs Use AI (8.3× gap)',
					href: 'https://openai.com/index/how-organizations-use-ai-evidence-from-chatgpt/'
				},
				{ label: 'kotools (ko CLI)', href: 'https://kotools.khalido.dev/' }
			],
			notes: [
				'Inside Anthropic: 6 hours of AI agent work per human hour company-wide (19× in R&D); non-technical staff coding-agent sessions jumped from 2 to 90 a month.',
				'Across 58 enterprises and ~300 use cases (r = +0.39): pasting into chat yields little value; high-value outcomes come from redesigning the workflow around sharp composable tools (kotools) and red/green verification loops.',
				'Writing code is cheap now, as Simon Willison notes, yet good code still has a cost: never inflict unreviewed code on collaborators.'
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
					label: 'PakAirQuality / pakemis-explorer',
					href: 'https://github.com/PakAirQuality/pakemis-explorer'
				},
				{ label: 'Hamel Husain — AI Evals FAQ', href: 'https://hamel.dev/blog/posts/evals-faq/' }
			],
			notes: [
				'A Git repo and three diagrams is not ownership.',
				'Ownership means someone inside can trace a number on a dashboard all the way back to the source, fix it, understand what the fix means, and update the check.',
				'Pair linear walkthroughs and interactive explanations with deterministic checks so human understanding never lags behind agent output.'
			]
		},
		{
			act: 'Act III · Close',
			kicker: 'WHAT TO DO NEXT · TALK IS CHEAP. BUILD SOMETHING USEFUL.',
			title: 'Help us trace.',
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
					label: 'Simon Willison — Agentic Engineering Patterns',
					href: 'https://simonwillison.net/guides/agentic-engineering-patterns/'
				}
			],
			notes: [
				'Ground monitoring is already running. The next frontier is seeing the ground from orbit, tracking SLCPs (black carbon and methane), modelling the atmosphere in near real time, and turning complex science into stories the whole country understands.',
				'Plain physics, SQL, and Python are always allowed to beat an LLM.',
				'Scroll below to share three things worth reading and one concrete problem we should tackle next.'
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
	aria-label="Presentation: Pakistan Air Quality Initiative & Hawanama"
	class="my-6 flex flex-col overflow-hidden rounded-xl border lg:relative lg:left-1/2 lg:w-[min(1120px,calc(100vw-2.5rem))] lg:-translate-x-1/2"
	style="border-color: var(--border); background: var(--surface);"
>
	<!-- Top khalido.dev deck toolbar (with light/dark mode toggle included) -->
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
				onclick={onToggleTheme}
				title="Switch light / dark theme (T)"
				aria-label="Toggle light or dark theme"
				class="cursor-pointer rounded p-1.5 transition-opacity hover:opacity-80"
				style="color: var(--muted);"
			>
				{#if isDark}
					<Sun size={16} strokeWidth={1.8} />
				{:else}
					<Moon size={16} strokeWidth={1.8} />
				{/if}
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
					<div class="font-sans-slide mt-0.5 text-xs font-medium leading-snug">{s.title}</div>
				</button>
			{/each}
		</div>
	{/if}

	<!-- Slide Stage -->
	<div class="flex min-h-[455px] flex-1 flex-col justify-between p-5 sm:p-8">
		{#if current === 0}
			<!-- SLIDE 01: Clean Title + Subtitle + Interactive 2016-2026 Block Sine-Wave -->
			<div class="flex flex-1 flex-col justify-between gap-6 py-1">
				<div class="space-y-2.5">
					<div
						class="mono text-[11px] font-semibold tracking-wider uppercase"
						style="color: var(--accent);"
					>
						{SLIDES[0].kicker}
					</div>
					<h2 class="font-sans-slide text-3xl font-bold tracking-tight sm:text-4xl lg:text-[44px] lg:leading-[1.12]">
						{SLIDES[0].title}
					</h2>
					<p class="font-sans-slide max-w-2xl text-base leading-relaxed sm:text-lg" style="color: var(--muted);">
						Ten years of turning invisible pollution into an open national record, and what comes
						next.
					</p>
				</div>

				<BlockWave cleared={skyCleared} {onToggleSky} />
			</div>
		{:else}
			<div class="space-y-5">
				<div>
					<div
						class="mono text-[11px] font-semibold tracking-wider uppercase"
						style="color: var(--accent);"
					>
						{SLIDES[current].kicker}
					</div>
					<h2 class="font-sans-slide mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
						{SLIDES[current].title}
					</h2>
				</div>

				{#if current === 1}
					<!-- SLIDE 02: Why Solving Air Pollution Solves Everything (+ SLCPs: black carbon & methane) -->
					<div class="space-y-4">
						<p class="font-sans-slide max-w-3xl text-sm leading-relaxed sm:text-[15px]" style="color: var(--muted);">
							Air is not a separate "environment" category; <strong style="color: var(--text);">it is where every physical system in a country meets.</strong> Winter inversions trap particulate pollution over the Indo-Gangetic Plain, costing residents of Lahore an average of <strong style="color: var(--text);">4.4 years of life expectancy</strong> (EPIC AQLI), while <strong style="color: var(--text);">Short-Lived Climate Pollutants (SLCPs)</strong> link local air directly to glacier melt and rapid warming.
						</p>

						<div class="mono grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
							<div class="rounded-lg border p-3.5" style="border-color: var(--border); background: var(--bg);">
								<div class="font-semibold" style="color: var(--accent);">01 · energy &amp; the grid</div>
								<p class="font-sans-slide mt-1 leading-relaxed" style="color: var(--muted);">
									Furnace oil, coal, and backup diesel generators firing whenever the grid falters.
								</p>
							</div>
							<div class="rounded-lg border p-3.5" style="border-color: var(--border); background: var(--bg);">
								<div class="font-semibold" style="color: var(--accent);">02 · transport &amp; urban form</div>
								<p class="font-sans-slide mt-1 leading-relaxed" style="color: var(--muted);">
									Fuel quality, ageing two-stroke and diesel fleets, and car-first cities without transit.
								</p>
							</div>
							<div class="rounded-lg border p-3.5" style="border-color: var(--border); background: var(--bg);">
								<div class="font-semibold" style="color: var(--accent);">03 · industry, kilns &amp; agriculture</div>
								<p class="font-sans-slide mt-1 leading-relaxed" style="color: var(--muted);">
									Unmonitored boilers, brick kilns, waste burning, and narrow post-harvest crop-residue windows.
								</p>
							</div>
							<div class="rounded-lg border p-3.5" style="border-color: var(--border); background: var(--bg);">
								<div class="font-semibold" style="color: var(--accent);">04 · SLCPs: black carbon &amp; methane</div>
								<p class="font-sans-slide mt-1 leading-relaxed" style="color: var(--muted);">
									Black carbon darkening Hindu Kush-Himalaya glaciers (accelerating Indus Basin melt) alongside methane (CH₄) from agriculture, waste, and energy.
								</p>
							</div>
						</div>

						<div class="mono flex flex-wrap items-center gap-2 pt-1 text-[11px]" style="color: var(--muted);">
							<span>{hawanama.live ? '● live hawanama:' : '○ hawanama snapshot:'}</span>
							{#each hawanama.cities as city, idx}
								{@const cb = bandForPm25(city.meanPm25)}
								<button
									type="button"
									onclick={() => (selectedCityIdx = idx)}
									class="inline-flex cursor-pointer items-center gap-1.5 rounded border px-2 py-0.5 transition-colors"
									style="border-color: {idx === selectedCityIdx
										? 'var(--accent)'
										: 'var(--border)'}; background: var(--bg);"
								>
									<span class="h-1.5 w-1.5 rounded-full" style="background: {cb.color};"></span>
									<span style="color: var(--text);">{city.label}</span>
									{#if city.meanPm25 !== null}
										<span style="color: {cb.textColor};">{Math.round(city.meanPm25)} µg/m³</span>
									{/if}
								</button>
							{/each}
						</div>
					</div>
				{:else if current === 2}
					<!-- SLIDE 03: 2016 -> 2026 What PAQI Built & Horizon -->
					<div class="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
						<div class="mono divide-y rounded-lg border text-xs" style="border-color: var(--border); background: var(--bg);">
							<div class="grid grid-cols-[4.2rem_1fr] gap-3 px-3.5 py-2.5" style="border-color: var(--border);">
								<span class="font-semibold" style="color: var(--accent);">2016</span>
								<span class="font-sans-slide" style="color: var(--muted);">Abid Omar puts the first open community sensor online in Lahore.</span>
							</div>
							<div class="grid grid-cols-[4.2rem_1fr] gap-3 px-3.5 py-2.5" style="border-color: var(--border);">
								<span class="font-semibold" style="color: var(--accent);">2020</span>
								<span class="font-sans-slide" style="color: var(--muted);">COVID-19 lockdowns yield Pakistan’s first direct empirical source-drop baseline.</span>
							</div>
							<div class="grid grid-cols-[4.2rem_1fr] gap-3 px-3.5 py-2.5" style="border-color: var(--border);">
								<span class="font-semibold" style="color: var(--accent);">2024</span>
								<span class="font-sans-slide" style="color: var(--muted);">Unveiling Pakistan’s Air Pollution published; daily 1 km satellite PM2.5 modelling begins.</span>
							</div>
							<div class="grid grid-cols-[4.2rem_1fr] gap-3 px-3.5 py-2.5" style="border-color: var(--border);">
								<span class="font-semibold" style="color: var(--accent);">2026</span>
								<span class="font-sans-slide" style="color: var(--text);">
									<a href="https://hawanama.org" target="_blank" rel="noopener" class="underline">hawanama.org</a>,
									<a href="https://emissions.hawanama.org" target="_blank" rel="noopener" class="underline">emissions.hawanama.org</a>
									(PakEmis 10-sector inventory), and
									<a href="https://reports.hawanama.org" target="_blank" rel="noopener" class="underline">reports.hawanama.org</a>.
								</span>
							</div>
						</div>

						<div class="flex flex-col justify-between gap-3">
							<div class="mono grid grid-cols-2 gap-2.5 text-xs">
								<div class="rounded-lg border p-3" style="border-color: var(--border); background: var(--bg);">
									<div class="text-[10px] uppercase" style="color: var(--dim);">regional monitors (24h)</div>
									<div class="mt-1 text-xl font-bold" style="color: var(--text);">
										{hawanama.activeStations24h?.toLocaleString('en-US') ?? '—'}
									</div>
								</div>
								<div class="rounded-lg border p-3" style="border-color: var(--border); background: var(--bg);">
									<div class="text-[10px] uppercase" style="color: var(--dim);">satellite fires (24h)</div>
									<div class="mt-1 text-xl font-bold" style="color: var(--text);">
										{hawanama.fires24h?.toLocaleString('en-US') ?? '—'}
									</div>
								</div>
							</div>

							<div class="deck-win text-xs">
								<div class="deck-win-bar">
									<span>what is achievable here</span>
									<span style="color: var(--success);">WHO ≤ 15 µg/m³</span>
								</div>
								<div class="font-sans-slide p-3 leading-relaxed" style="color: var(--muted);">
									Polluted air is not the inevitable price of growth. London, Los Angeles, and
									Beijing cut particulate pollution dramatically through sustained, evidence-based
									policy. The same is achievable across Pakistan.
								</div>
							</div>
						</div>
					</div>
				{:else if current === 3}
					<!-- SLIDE 04: 2011 -> 2026 Exponential Shift -->
					<p class="font-sans-slide text-sm" style="color: var(--muted);">
						Two separate shifts: AI share approaching 100%, while total software and scientific
						output explodes past the human baseline.
					</p>
					<ExponentialCharts />
				{:else if current === 4}
					<!-- SLIDE 05: Ethan Mollick Quote Card -->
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
										<div class="font-sans-slide text-sm font-semibold">Ethan Mollick</div>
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
								class="font-sans-slide mt-3.5 text-base leading-relaxed sm:text-lg"
								style="color: var(--text);"
							>
								“Thing I am hearing from a number of big firms, from manufacturers to financial
								services: we have scattered teams of 2-3 people using AI that are doing the work of
								dozens of folks in a fraction of the time, creating large-scale management fights
								over the implications and politics.”
							</blockquote>

							<div class="mono mt-4 flex flex-wrap gap-2 text-xs">
								<span
									class="rounded-full border px-3 py-1"
									style="border-color: var(--accent); color: var(--accent);"
								>
									2-3 people
								</span>
								<span
									class="rounded-full border px-3 py-1"
									style="border-color: var(--accent); color: var(--accent);"
								>
									10×-100× output
								</span>
								<span
									class="rounded-full border px-3 py-1"
									style="border-color: var(--success); color: var(--success);"
								>
									Zero turf politics at PAQI
								</span>
							</div>
						</div>

						<p class="font-sans-slide text-xs leading-relaxed sm:text-sm" style="color: var(--muted);">
							What once required a 60-person research institute and multi-year donor contracts (mapping
							industrial kilns across every district from Sentinel-2, running operational atmospheric
							models, and producing visual journalism) can now be built and run directly.
						</p>
					</div>
				{:else if current === 5}
					<!-- SLIDE 06: Anthropic Research (2026), kotools & Simon Willison Patterns -->
					<div class="space-y-5">
						<p class="font-sans-slide text-sm" style="color: var(--muted);">
							Inside an AI-native frontier lab, across 58 enterprises (~300 use cases), and why
							redesigning the workflow beats pasting into chat.
						</p>

						<div class="grid gap-6 md:grid-cols-2">
							<div class="rounded-xl border p-4" style="border-color: var(--border); background: var(--bg);">
								<div class="mono text-xs" style="color: var(--muted);">Inside Anthropic, Aug 2026</div>
								<div class="mono mt-1 text-5xl font-bold tracking-tight sm:text-6xl" style="color: var(--text);">
									6 : 1
								</div>
								<p class="font-sans-slide mt-2 text-sm" style="color: var(--muted);">
									6 hours of AI agent work for every 1 hour of human work (19× in R&amp;D).
								</p>
							</div>

							<div class="rounded-xl border p-4" style="border-color: var(--border); background: var(--bg);">
								<div class="mono text-xs" style="color: var(--muted);">58 enterprises, ~300 use cases</div>
								<div class="mono mt-1 text-5xl font-bold tracking-tight sm:text-6xl" style="color: var(--text);">
									2 in 3
								</div>
								<p class="font-sans-slide mt-2 text-sm" style="color: var(--muted);">
									Companies buying AI capacity and redesigned workflows instead of legacy layers.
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
								Top 10% adopters: <strong style="color: var(--accent);">8.3× output</strong>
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
				{:else if current === 6}
					<!-- SLIDE 07: Real Ownership -->
					<div class="flex flex-col justify-center space-y-5 py-3">
						<blockquote
							class="font-sans-slide text-xl font-semibold leading-snug tracking-tight sm:text-2xl lg:text-3xl"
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
									→ A Git repo and three diagrams is not ownership. Never inflict unreviewed code on
									collaborators, and use red/green checks plus linear walkthroughs so humans own every line.
								</div>
								<div style="color: var(--text);">
									→ Every figure PAQI publishes traces back to a raw packet, satellite pass, or
									source document. Missing days stay empty, never clamped or zero-filled.
								</div>
							</div>
						</div>
					</div>
				{:else}
					<!-- SLIDE 08: Help Us Trace (Payoff with SLCPs & Bridge to Step 01) -->
					<div class="space-y-4">
						<div class="deck-win text-xs sm:text-[13px]">
							<div class="deck-win-bar">
								<span>paqi://help-us/trace</span>
								<span style="color: var(--success);">open call</span>
							</div>
							<div class="divide-y p-3.5 sm:p-4" style="border-color: var(--border);">
								<div class="py-2.5 first:pt-0">
									<span style="color: var(--accent);">01 · help us trace sources &amp; SLCPs from orbit — </span>
									brick kilns, industrial boilers, black carbon plumes heading toward Himalayan
									glaciers, and methane (CH₄) via Sentinel-2, TROPOMI, Landsat, and VIIRS.
								</div>
								<div class="py-2.5">
									<span style="color: var(--accent);">02 · help us trace the air through the boundary layer — </span>
									near-real-time atmospheric transport, winter inversion physics, and dispersion
									models from smokestack to street exposure.
								</div>
								<div class="py-2.5">
									<span style="color: var(--accent);">03 · help us trace every figure to a receipt — </span>
									composable CLI tools (<a href="https://kotools.khalido.dev/" target="_blank" rel="noopener" class="underline">kotools</a>-style),
									red/green verification loops, and plain physics or code whenever it beats an LLM.
								</div>
								<div class="py-2.5 last:pb-0">
									<span style="color: var(--accent);">04 · help us trace the human story clearly — </span>
									visual journalism, scientific animation, interactive cartography, and plainspoken
									writing that connect the dots across Pakistan and beyond.
								</div>
							</div>
						</div>

						<div class="flex flex-wrap items-center justify-between gap-3 pt-1">
							<span class="mono text-xs" style="color: var(--muted);">
								Talk is cheap. Build something useful.
							</span>
							<a href="#apply" class="terminal-btn">start step 01 ↓</a>
						</div>
					</div>
				{/if}
			</div>
		{/if}

		<!-- Bottom REF citation bar -->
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
