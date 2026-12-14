<script lang="ts">
	import { onMount } from 'svelte';
	import LayoutGrid from '@lucide/svelte/icons/layout-grid';
	import Maximize2 from '@lucide/svelte/icons/maximize-2';
	import Minimize2 from '@lucide/svelte/icons/minimize-2';
	import Moon from '@lucide/svelte/icons/moon';
	import StickyNote from '@lucide/svelte/icons/sticky-note';
	import Sun from '@lucide/svelte/icons/sun';
	import { bandForPm25 } from '$lib/aqi';
	import type { HawanamaLiveSnapshot } from '$lib/server/hawanama';
	import BlockWave from './BlockWave.svelte';
	import ExponentialCharts from './ExponentialCharts.svelte';

	let {
		hawanama,
		selectedCityIdx = $bindable(0),
		skyCleared = false,
		isDark = true,
		initialFoundDeckEgg = false,
		onToggleTheme,
		onToggleSky,
		onNotesOpened,
		onDeckEggFound
	}: {
		hawanama: HawanamaLiveSnapshot;
		selectedCityIdx?: number;
		skyCleared: boolean;
		isDark: boolean;
		initialFoundDeckEgg?: boolean;
		onToggleTheme: () => void;
		onToggleSky: () => void;
		onNotesOpened?: () => void;
		onDeckEggFound?: () => void;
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
			kicker: 'PAKISTAN AIR QUALITY INITIATIVE',
			title: 'Evidence for cleaner air.',
			refs: [
				{ label: 'pakairquality.com', href: 'https://pakairquality.com' },
				{ label: 'hawanama.org', href: 'https://hawanama.org' },
				{ label: 'emissions.hawanama.org', href: 'https://emissions.hawanama.org' }
			],
			notes: [
				'In 2016 there was almost no public air-quality data in Pakistan — sparse isolated readings on the left.',
				'Over ten seasonal waves, that single Lahore monitor grew into an open national record: ground stations, daily 1 km satellite PM2.5, fire detections, and a ten-sector emissions inventory.',
				'Hover or click the wave to scrub 2016 to 2026 milestones, or preview the WHO clean-air horizon.'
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
					label: 'EPIC UChicago AQLI (−4.4 yrs in Lahore)',
					href: 'https://aqli.epic.uchicago.edu/'
				},
				{ label: 'Hawanama Live Map', href: 'https://hawanama.org' }
			],
			notes: [
				'Air pollution is not a siloed environmental topic. Air is where every physical system in a country meets.',
				'Short-Lived Climate Pollutants (SLCPs) tie local smoke directly to regional climate and water security: black carbon settles on Hindu Kush-Himalaya glaciers and speeds Indus Basin melt, while methane drives rapid warming.',
				'Because the atmosphere responds directly to real source reductions and exposes cosmetic fixes immediately, cleaning the air forces real modernisation.'
			]
		},
		{
			act: 'Act I · The Record',
			kicker: '2016 → 2026 · OPEN INFRASTRUCTURE',
			title: 'Measuring what nobody else would publish',
			refs: [
				{ label: 'Hawanama', href: 'https://hawanama.org' },
				{ label: 'PakEmis Explorer', href: 'https://emissions.hawanama.org' },
				{ label: 'PAQI Reports', href: 'https://reports.hawanama.org' },
				{
					label: 'Satellite PM2.5 (Public Repo)',
					href: 'https://github.com/PakAirQuality/pak_quality_estimation'
				}
			],
			notes: [
				'PAQI began in 2016 when Abid Omar placed one open community monitor online in Lahore. Without data there is no accountability.',
				'Everything PAQI publishes is open under CC BY 4.0 and MIT, cited by doctors, journalists, universities, courts, and government institutions.',
				'London, Los Angeles, and Beijing proved dirty air is not the inevitable price of growth. Ground monitoring is running — now we need the next leap.'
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
				'Two shifts at once: AI writes most new code, and far more code and scientific tooling gets built.',
				'Both charts are illustrative. The direction is the point: a public-interest initiative can now build national geospatial and atmospheric tools that used to require giant institutes.',
				'Models keep leapfrogging each other. Do not lock to one vendor.'
			]
		},
		{
			act: 'Act II · The Shift',
			kicker: 'INSIDE BIG FIRMS',
			title: '2-3 people doing the work of dozens',
			refs: [
				{
					label: 'Ethan Mollick on X',
					href: 'https://x.com/emollick/status/2125267894644916669'
				},
				{
					label: 'Ethan Mollick — the follow-up post',
					href: 'https://x.com/emollick/status/2125268803206398206'
				}
			],
			notes: [
				'Mollick is hearing this from manufacturers and financial services, not just software startups.',
				'His follow-up post: there is no playbook yet, and these teams cut across departments — so legacy organisations fight over structure and politics.',
				'At PAQI there are no corporate turf wars. Every gain in leverage goes directly into public air-quality science.'
			]
		},
		{
			act: 'Act II · The Shift',
			kicker: 'EMPIRICAL EVIDENCE · CHANGING THE WORKFLOW',
			title: 'High-value AI means changing the workflow',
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
				}
			],
			notes: [
				'Inside Anthropic: 6 hours of AI agent work per human hour company-wide (19× in R&D). Non-technical staff coding-agent sessions jumped from 2 to 90 a month.',
				'Across 58 enterprises (~300 use cases): chatbots and static slide decks sit at the bottom of the value chart. Real gains come from re-engineering the workflow.',
				'A few sharp composable CLI tools with deterministic outputs and receipts beat one vast opaque platform.'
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
				'Ownership means someone inside can trace a number on a dashboard all the way back to the source, fix it, understand what the fix means, and update the eval.',
				'Hint: curious readers actually click "trace a number" on this slide (or press 0) to see the live raw packet.'
			]
		},
		{
			act: 'Act III · Close',
			kicker: 'WHAT TO DO NEXT · TALK IS CHEAP. BUILD SOMETHING USEFUL.',
			title: 'Help us trace.',
			refs: [
				{ label: 'Hawanama', href: 'https://hawanama.org' },
				{ label: 'PakEmis Explorer', href: 'https://emissions.hawanama.org' },
				{
					label: 'PakAirQuality / help-us',
					href: 'https://github.com/PakAirQuality/help-us'
				}
			],
			notes: [
				'Ground monitoring is already running. Next: seeing industrial and SLCP sources from orbit, modelling the boundary layer in near real time, shipping sharp tools with receipts, and telling the human story clearly.',
				'Always keep permission NOT to use AI whenever plain physics, SQL, or code wins.',
				'Scroll below to share three things worth reading and one concrete problem we should tackle next.'
			]
		}
	];

	let current = $state(0);
	let lastRegularSlide = $state(0);
	let showHiddenTrace = $state(false);
	let discoveredHiddenTrace = $state(false);
	$effect(() => {
		if (initialFoundDeckEgg) discoveredHiddenTrace = true;
	});
	let showGrid = $state(false);
	let showNotes = $state(false);
	let isFullscreen = $state(false);
	let deckEl = $state<HTMLElement | null>(null);
	let touchStartX = 0;
	let touchStartY = 0;
	let ignoreTouchSwipe = false;

	function onStageTouchStart(e: TouchEvent) {
		const target = e.target as HTMLElement | null;
		ignoreTouchSwipe = Boolean(target?.closest('[data-interactive-scrub]'));
		if (e.touches.length === 1) {
			touchStartX = e.touches[0].clientX;
			touchStartY = e.touches[0].clientY;
		}
	}

	function onStageTouchEnd(e: TouchEvent) {
		if (ignoreTouchSwipe || e.changedTouches.length !== 1) return;
		const dx = e.changedTouches[0].clientX - touchStartX;
		const dy = e.changedTouches[0].clientY - touchStartY;
		if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.35) {
			if (dx < 0) next();
			else prev();
		}
	}

	const activeCity = $derived(hawanama.cities[selectedCityIdx] ?? hawanama.cities[0]);
	const progressPct = $derived(
		showHiddenTrace ? 100 : ((current + 1) / SLIDES.length) * 100
	);

	function openHiddenTrace() {
		if (!showHiddenTrace) {
			lastRegularSlide = current;
		}
		showHiddenTrace = true;
		showGrid = false;
		if (!discoveredHiddenTrace) {
			discoveredHiddenTrace = true;
			onDeckEggFound?.();
		}
	}

	function exitHiddenTrace() {
		showHiddenTrace = false;
		current = lastRegularSlide;
	}

	function prev() {
		if (showHiddenTrace) {
			exitHiddenTrace();
			return;
		}
		if (current > 0) current -= 1;
	}

	function next() {
		if (showHiddenTrace) {
			exitHiddenTrace();
			return;
		}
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

			if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
				e.preventDefault();
				next();
			} else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
				e.preventDefault();
				prev();
			} else if (e.key === '0') {
				e.preventDefault();
				if (showHiddenTrace) exitHiddenTrace();
				else openHiddenTrace();
			} else if (e.key === 'Escape' && showHiddenTrace) {
				e.preventDefault();
				exitHiddenTrace();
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
	class="my-7 flex flex-col overflow-hidden rounded-xl border lg:relative lg:left-1/2 lg:w-[min(1120px,calc(100vw-2.5rem))] lg:-translate-x-1/2"
	style="border-color: var(--border); background: var(--deck-bg);"
>
	<!-- Top khalido.dev deck toolbar -->
	<div
		class="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2 text-xs sm:px-4"
		style="border-color: var(--border); background: var(--bg);"
	>
		<div class="flex min-w-0 items-center gap-1.5">
			<button
				type="button"
				onclick={prev}
				disabled={!showHiddenTrace && current === 0}
				aria-label="Previous slide"
				class="cursor-pointer rounded border px-2.5 py-1 text-[11px] transition-opacity disabled:cursor-not-allowed disabled:opacity-35 sm:px-2 sm:py-0.5"
				style="border-color: var(--border); color: var(--text);"
			>
				←
			</button>
			<button
				type="button"
				onclick={() => (showGrid = !showGrid)}
				aria-label="Toggle slide grid"
				class="cursor-pointer rounded px-2 py-1 text-[11px] font-semibold tabular-nums transition-opacity hover:opacity-80 sm:py-0.5"
				style="background: var(--surface-2); color: {showHiddenTrace
					? 'var(--success)'
					: 'var(--accent)'};"
			>
				{#if showHiddenTrace}
					00 / {String(SLIDES.length).padStart(2, '0')}
				{:else}
					{String(current + 1).padStart(2, '0')} / {String(SLIDES.length).padStart(2, '0')}
				{/if}
			</button>
			<button
				type="button"
				onclick={next}
				disabled={!showHiddenTrace && current === SLIDES.length - 1}
				aria-label="Next slide"
				class="cursor-pointer rounded border px-2.5 py-1 text-[11px] font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-35 sm:px-2 sm:py-0.5"
				style="border-color: var(--accent); color: var(--accent);"
			>
				→
			</button>
			<span class="hidden truncate pl-2 text-[11px] sm:inline" style="color: var(--muted);">
				{showHiddenTrace ? 'Hidden Trace · Raw Packet' : SLIDES[current].act}
			</span>
			{#if discoveredHiddenTrace && !showHiddenTrace}
				<button
					type="button"
					onclick={openHiddenTrace}
					class="ml-1 cursor-pointer rounded border px-1.5 py-0.5 text-[10px] transition-opacity hover:opacity-85"
					style="border-color: var(--success); color: var(--success);"
				>
					00 · trace
				</button>
			{/if}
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

	<!-- Thin 2px progress bar matching khalido.dev PDF -->
	<div class="h-[2px] w-full" style="background: var(--border);">
		<div
			class="h-full transition-[width] duration-200 ease-out"
			style="width: {progressPct}%; background: {showHiddenTrace ? 'var(--success)' : 'var(--accent)'};"
		></div>
	</div>

	<!-- Slide Grid Overlay -->
	{#if showGrid}
		<div
			class="grid grid-cols-1 gap-2.5 border-b p-4 sm:grid-cols-2 lg:grid-cols-4"
			style="border-color: var(--border); background: var(--bg);"
		>
			{#each SLIDES as s, idx}
				<button
					type="button"
					onclick={() => {
						showHiddenTrace = false;
						current = idx;
						showGrid = false;
					}}
					class="cursor-pointer rounded-lg border p-3 text-left transition-colors"
					style="border-color: {!showHiddenTrace && idx === current
						? 'var(--accent)'
						: 'var(--border)'}; background: var(--deck-bg);"
				>
					<div class="text-[11px] font-semibold" style="color: var(--accent);">
						{String(idx + 1).padStart(2, '0')} · {s.act}
					</div>
					<div class="mt-1 text-xs font-medium leading-snug" style="color: var(--heading);">
						{s.title}
					</div>
				</button>
			{/each}
		</div>
	{/if}

	<!-- Main Widescreen Slide Stage (projector, laptop & phone touch-swipe ready) -->
	<div
		role="region"
		aria-roledescription="slide"
		aria-label="Slide {showHiddenTrace ? '00' : String(current + 1).padStart(2, '0')}"
		ontouchstart={onStageTouchStart}
		ontouchend={onStageTouchEnd}
		class="deck-stage flex min-h-[480px] flex-1 flex-col justify-between px-5 pt-6 pb-5 sm:min-h-[555px] sm:px-12 sm:pt-9 lg:px-14"
	>
		{#if showHiddenTrace}
			<!-- HIDDEN EASTER EGG SLIDE 00: Live Trace Receipt (inspired by khalido.dev Slide 20) -->
			<div class="flex flex-1 flex-col justify-between gap-6">
				<div>
					<div class="text-xs font-semibold tracking-wider uppercase" style="color: var(--success);">
						HIDDEN SLIDE 00 · YOU TRACED THE NUMBER
					</div>
					<h2
						class="mt-1.5 text-2xl font-bold tracking-tight sm:text-4xl"
						style="color: var(--heading);"
					>
						Live trace: {activeCity?.label ?? 'Lahore'} AQI {activeCity?.aqi ?? '—'}
					</h2>
					<p class="mt-2 text-sm sm:text-base" style="color: var(--muted);">
						You clicked through to verify the source. That instinct is most of the job.
					</p>
				</div>

				<div class="deck-win my-auto text-xs sm:text-[13px]">
					<div class="deck-win-bar">
						<span style="color: var(--accent);">hawanama://trace/{activeCity?.city ?? 'Lahore'}</span>
						<span style="color: var(--success);">
							{hawanama.live ? '● live api verified' : '○ cached snapshot'}
						</span>
					</div>
					<div class="divide-y px-5 py-4 sm:px-6" style="border-color: var(--border);">
						<div class="border-l-2 py-3 pl-4 first:pt-1" style="border-left-color: var(--accent); border-color: var(--border);">
							<div class="flex flex-wrap justify-between gap-2 text-[11px]" style="color: var(--muted);">
								<span style="color: var(--accent);">01 · UI surface</span>
								<span>header badge · {hawanama.fetchedAt}</span>
							</div>
							<div class="mt-1 font-semibold" style="color: var(--heading);">
								{activeCity?.label ?? 'Lahore'} shows mean {activeCity?.meanPm25 ?? '—'} µg/m³ → AQI {activeCity?.aqi ?? '—'}
							</div>
						</div>

						<div class="border-l-2 py-3 pl-4" style="border-left-color: var(--warn); border-color: var(--border);">
							<div class="flex flex-wrap justify-between gap-2 text-[11px]" style="color: var(--muted);">
								<span style="color: var(--warn);">02 · Raw station telemetry</span>
								<span>GET /api/v1/cities/{activeCity?.city ?? 'Lahore'}/current</span>
							</div>
							<div class="mt-1" style="color: var(--text);">
								{activeCity?.stationCount ?? 0} active stations · peak {activeCity?.peakPm25 ?? '—'} µg/m³
								{#if activeCity?.peakStation}({activeCity.peakStation}){/if}
								· min {activeCity?.minPm25 ?? '—'} µg/m³
								{#if activeCity?.minStation}({activeCity.minStation}){/if}
							</div>
						</div>

						<div class="border-l-2 py-3 pl-4" style="border-left-color: var(--success); border-color: var(--border);">
							<div class="flex flex-wrap justify-between gap-2 text-[11px]" style="color: var(--muted);">
								<span style="color: var(--success);">03 · Provenance invariant</span>
								<span>src/lib/aqi.ts · CC BY 4.0</span>
							</div>
							<div class="mt-1" style="color: var(--text);">
								Unclamped US EPA PM2.5 → AQI formula. Missing hours stay NULL — never smoothed, clamped at 500, or zero-filled.
							</div>
						</div>

						<div class="pt-3.5 text-xs" style="color: var(--muted);">
							<span style="color: var(--success);">✓ [found deck trace]</span>
							recorded on your session for our review queue. Tip for Step 01 below: skip generic homepages and hype listicles — send three specific sources you actually read.
						</div>
					</div>
				</div>

				<div class="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
					<button
						type="button"
						onclick={exitHiddenTrace}
						class="cursor-pointer font-semibold underline underline-offset-4"
						style="color: var(--accent);"
					>
						← back to slide {String(lastRegularSlide + 1).padStart(2, '0')}
					</button>
					<a
						href="#apply"
						class="font-semibold underline underline-offset-4"
						style="color: var(--success);"
					>
						jump to step 01 ↓
					</a>
				</div>
			</div>
		{:else if current === 0}
			<!-- SLIDE 01: Exact khalido.dev Page 1 two-column split -->
			<div class="my-auto grid grid-cols-1 items-center gap-8 py-4 lg:grid-cols-[0.9fr_1.15fr] lg:gap-12">
				<div>
					<h2
						class="text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.25rem]"
						style="color: var(--heading);"
					>
						Evidence for<br />
						<span style="color: var(--accent);">cleaner air.</span>
					</h2>
					<p class="mt-5 max-w-md text-base leading-relaxed sm:text-lg" style="color: var(--muted);">
						Open air-quality science for Pakistan. Measure the problem, trace the source.
					</p>
					<div class="mt-7 text-sm">
						<span class="font-semibold" style="color: var(--heading);">Abid Omar</span>
						<span style="color: var(--dim);"> · pakairquality.com</span>
					</div>
				</div>

				<div>
					<BlockWave cleared={skyCleared} {onToggleSky} onOriginClick={openHiddenTrace} />
				</div>
			</div>
		{:else if current === 1}
			<!-- SLIDE 02: Why Solving Air Pollution Solves Everything (Clean borderless vertical-bar layout) -->
			<div class="flex flex-1 flex-col justify-between gap-6">
				<div>
					<div class="text-xs font-semibold tracking-wider uppercase" style="color: var(--accent);">
						{SLIDES[1].kicker}
					</div>
					<h2
						class="mt-1.5 text-2xl font-bold tracking-tight sm:text-4xl"
						style="color: var(--heading);"
					>
						{SLIDES[1].title}
					</h2>
					<p class="mt-2 max-w-3xl text-sm sm:text-base" style="color: var(--muted);">
						Air is not a separate "environment" silo — it is where every physical system meets.
					</p>
				</div>

				<div class="my-auto grid grid-cols-1 items-center gap-8 lg:grid-cols-[0.86fr_1.14fr] lg:gap-12">
					<!-- Stark anchor stat + live Hawanama readings -->
					<div class="space-y-6">
						<div class="border-l-2 pl-5" style="border-color: var(--danger);">
							<div class="text-xs uppercase tracking-wide" style="color: var(--muted);">
								EPIC AQLI · Lahore
							</div>
							<div
								class="mt-1 text-5xl font-bold leading-none tracking-tight sm:text-6xl"
								style="color: var(--danger);"
							>
								−4.4 yrs
							</div>
							<p class="mt-2.5 text-sm leading-relaxed" style="color: var(--muted);">
								Average life expectancy lost to particulate pollution.
							</p>
						</div>

						<div class="border-t pt-4" style="border-color: var(--border);">
							<div class="mb-2 text-[11px]" style="color: var(--dim);">
								{hawanama.live ? '● live hawanama · click a city' : '○ hawanama snapshot'}
							</div>
							<div class="flex flex-wrap gap-2 text-xs">
								{#each hawanama.cities as city, idx}
									{@const cb = bandForPm25(city.meanPm25)}
									<button
										type="button"
										onclick={() => (selectedCityIdx = idx)}
										class="inline-flex cursor-pointer items-center gap-1.5 rounded border px-2.5 py-1 transition-colors"
										style="border-color: {idx === selectedCityIdx
											? 'var(--accent)'
											: 'var(--border)'}; background: transparent;"
									>
										<span class="h-2 w-2 rounded-full" style="background: {cb.color};"></span>
										<span style="color: var(--heading);">{city.label}</span>
										{#if city.meanPm25 !== null}
											<span style="color: {cb.textColor};">{Math.round(city.meanPm25)} µg/m³</span>
										{/if}
									</button>
								{/each}
							</div>
						</div>
					</div>

					<!-- 3 spacious borderless vertical-bar points (matching PDF Page 6 right column) -->
					<div class="space-y-6">
						<div class="border-l-2 pl-4" style="border-color: var(--dim);">
							<div class="text-xs" style="color: var(--dim);">Every physical system</div>
							<div class="mt-0.5 text-base font-bold sm:text-lg" style="color: var(--heading);">
								Energy, transport, industry, agriculture
							</div>
							<p class="mt-1 text-xs leading-relaxed sm:text-sm" style="color: var(--muted);">
								Backup diesel, ageing fleets, brick kilns, boilers, and post-harvest crop fires.
							</p>
						</div>

						<div class="border-l-2 pl-4" style="border-color: var(--warn);">
							<div class="text-xs" style="color: var(--warn);">
								Short-Lived Climate Pollutants (SLCPs)
							</div>
							<div class="mt-0.5 text-base font-bold sm:text-lg" style="color: var(--heading);">
								Black carbon &amp; methane (CH₄)
							</div>
							<p class="mt-1 text-xs leading-relaxed sm:text-sm" style="color: var(--muted);">
								Black carbon darkens Hindu Kush-Himalaya glaciers and speeds Indus Basin melt;
								methane drives rapid warming.
							</p>
						</div>

						<div class="border-l-2 pl-4" style="border-color: var(--success);">
							<div class="text-xs" style="color: var(--success);">One honest scoreboard</div>
							<div class="mt-0.5 text-base font-bold sm:text-lg" style="color: var(--heading);">
								The sky cannot be fooled
							</div>
							<p class="mt-1 text-xs leading-relaxed sm:text-sm" style="color: var(--muted);">
								Cosmetic fixes fail immediately — cleaning the air forces modern grids, transit, and
								governance.
							</p>
						</div>
					</div>
				</div>
			</div>
		{:else if current === 2}
			<!-- SLIDE 03: Ten Years of Open Evidence (Borderless live stats + clean rule table like PDF Page 21) -->
			<div class="flex flex-1 flex-col justify-between gap-6">
				<div>
					<div class="text-xs font-semibold tracking-wider uppercase" style="color: var(--accent);">
						{SLIDES[2].kicker}
					</div>
					<h2
						class="mt-1.5 text-2xl font-bold tracking-tight sm:text-4xl"
						style="color: var(--heading);"
					>
						{SLIDES[2].title}
					</h2>
					<p class="mt-2 max-w-3xl text-sm sm:text-base" style="color: var(--muted);">
						Without open data there is no accountability. Ground monitoring is running — now we build the next leap.
					</p>
				</div>

				<div class="my-auto grid grid-cols-1 items-center gap-8 lg:grid-cols-[0.86fr_1.14fr] lg:gap-12">
					<!-- Giant borderless live Hawanama numbers + WHO conviction -->
					<div class="space-y-7">
						<div class="grid grid-cols-2 gap-6">
							<div>
								<div class="text-xs" style="color: var(--dim);">regional monitors (24h)</div>
								<div
									class="mt-1.5 text-4xl font-bold leading-none tracking-tight sm:text-5xl"
									style="color: var(--heading);"
								>
									{hawanama.activeStations24h?.toLocaleString('en-US') ?? '—'}
								</div>
							</div>
							<div>
								<div class="text-xs" style="color: var(--dim);">satellite fires (24h)</div>
								<div
									class="mt-1.5 text-4xl font-bold leading-none tracking-tight sm:text-5xl"
									style="color: var(--heading);"
								>
									{hawanama.fires24h?.toLocaleString('en-US') ?? '—'}
								</div>
							</div>
						</div>

						<div class="border-l-2 pl-5" style="border-color: var(--success);">
							<div class="text-xs font-semibold" style="color: var(--success);">
								WHO 24h guideline · ≤ 15 µg/m³
							</div>
							<div class="mt-1 text-base font-bold sm:text-lg" style="color: var(--heading);">
								London, LA &amp; Beijing proved it
							</div>
							<p class="mt-1 text-xs leading-relaxed sm:text-sm" style="color: var(--muted);">
								Polluted air is not the inevitable price of growth. Sustained, evidence-based policy
								is achievable here.
							</p>
						</div>
					</div>

					<!-- Clean borderless horizontal-rule table (matching PDF Page 21) -->
					<div class="divide-y text-sm" style="border-color: var(--border);">
						<div class="grid grid-cols-[4.5rem_1fr] gap-4 py-3.5 first:pt-0" style="border-color: var(--border);">
							<span class="font-bold" style="color: var(--accent);">2016</span>
							<span style="color: var(--text);">First open community monitor online in Lahore.</span>
						</div>
						<div class="grid grid-cols-[4.5rem_1fr] gap-4 py-3.5" style="border-color: var(--border);">
							<span class="font-bold" style="color: var(--accent);">2020</span>
							<span style="color: var(--text);">
								Lockdowns yield Pakistan’s first direct source-drop baseline.
							</span>
						</div>
						<div class="grid grid-cols-[4.5rem_1fr] gap-4 py-3.5" style="border-color: var(--border);">
							<span class="font-bold" style="color: var(--accent);">2024</span>
							<span style="color: var(--text);">
								Unveiling Pakistan’s Air Pollution + daily 1 km satellite PM2.5.
							</span>
						</div>
						<div class="grid grid-cols-[4.5rem_1fr] gap-4 py-3.5 last:pb-0" style="border-color: var(--border);">
							<span class="font-bold" style="color: var(--accent);">2026</span>
							<span style="color: var(--heading);">
								<a href="https://hawanama.org" target="_blank" rel="noopener" class="underline decoration-dotted underline-offset-4" style="color: var(--accent);">hawanama.org</a>,
								<a href="https://emissions.hawanama.org" target="_blank" rel="noopener" class="underline decoration-dotted underline-offset-4" style="color: var(--accent);">emissions.hawanama.org</a>
								(PakEmis), and
								<a href="https://reports.hawanama.org" target="_blank" rel="noopener" class="underline decoration-dotted underline-offset-4" style="color: var(--accent);">reports.hawanama.org</a>.
							</span>
						</div>
					</div>
				</div>
			</div>
		{:else if current === 3}
			<!-- SLIDE 04: Exact khalido.dev Page 2 Exponential Shift -->
			<div class="flex flex-1 flex-col justify-between gap-5">
				<div>
					<div class="text-xs font-semibold tracking-wider uppercase" style="color: var(--accent);">
						{SLIDES[3].kicker}
					</div>
					<h2
						class="mt-1.5 text-2xl font-bold tracking-tight sm:text-4xl"
						style="color: var(--heading);"
					>
						{SLIDES[3].title}
					</h2>
					<p class="mt-2 text-sm sm:text-base" style="color: var(--muted);">
						Two separate shifts: AI share approaching 100%, while total software output explodes
						past the human baseline.
					</p>
				</div>

				<div class="my-auto pt-2">
					<ExponentialCharts />
				</div>
			</div>
		{:else if current === 4}
			<!-- SLIDE 05: Exact khalido.dev Page 4 Ethan Mollick X Card -->
			<div class="flex flex-1 flex-col justify-between gap-6">
				<div>
					<div class="text-xs font-semibold tracking-wider uppercase" style="color: var(--accent);">
						{SLIDES[4].kicker}
					</div>
					<h2
						class="mt-1.5 text-2xl font-bold tracking-tight sm:text-4xl"
						style="color: var(--heading);"
					>
						{SLIDES[4].title}
					</h2>
				</div>

				<div
					class="mx-auto my-auto w-full max-w-2xl rounded-xl border px-6 py-5 sm:px-8 sm:py-6"
					style="border-color: var(--border); background: var(--bg);"
				>
					<div class="flex items-start justify-between gap-3">
						<a
							href="https://x.com/emollick/status/2125267894644916669"
							target="_blank"
							rel="noopener"
							class="flex items-center gap-3 hover:opacity-85"
						>
							<span
								class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-xs font-bold"
								style="border-color: var(--accent); background: var(--surface-2); color: var(--accent);"
							>
								EM
							</span>
							<div>
								<div class="flex items-center gap-1.5 text-sm font-bold" style="color: var(--heading);">
									<span>Ethan Mollick</span>
									<svg viewBox="0 0 24 24" class="h-4 w-4" fill="var(--accent)" aria-hidden="true">
										<path d="M22.5 12.5c0-1.58-.875-2.95-2.148-3.6.154-.435.238-.905.238-1.4 0-2.21-1.71-3.998-3.818-3.998-.47 0-.92.084-1.336.25C14.818 2.415 13.51 1.5 12 1.5s-2.816.917-3.437 2.25c-.415-.165-.866-.25-1.336-.25-2.11 0-3.818 1.79-3.818 4 0 .494.083.964.237 1.4-1.272.65-2.147 2.018-2.147 3.6 0 1.495.782 2.798 1.942 3.486-.02.17-.032.34-.032.514 0 2.21 1.708 4 3.818 4 .47 0 .92-.086 1.335-.25.62 1.334 1.926 2.25 3.437 2.25 1.512 0 2.818-.916 3.437-2.25.415.163.865.248 1.336.248 2.11 0 3.818-1.79 3.818-4 0-.174-.012-.344-.033-.513 1.158-.687 1.943-1.99 1.943-3.484zm-6.616-3.334l-4.334 6.5c-.145.217-.382.334-.625.334-.143 0-.288-.04-.416-.126l-.115-.094-2.415-2.415c-.293-.293-.293-.768 0-1.06s.768-.294 1.06 0l1.77 1.767 3.825-5.74c.23-.345.696-.436 1.04-.207.346.23.44.696.21 1.04z" />
									</svg>
								</div>
								<div class="text-xs" style="color: var(--muted);">@emollick · Wharton Professor</div>
							</div>
						</a>
						<span class="text-base font-bold" style="color: var(--heading);" aria-hidden="true">𝕏</span>
					</div>

					<blockquote
						class="font-sans-tweet mt-5 text-lg leading-[1.55] sm:text-[1.28rem]"
						style="color: var(--heading);"
					>
						Thing I am hearing from a number of big firms, from manufacturers to financial services:
						we have scattered teams of 2-3 people using AI that are doing the work of dozens of folks
						in a fraction of the time, creating large-scale management fights over the implications
						and politics.
					</blockquote>

					<div class="mt-5 flex items-center justify-between text-xs">
						<span style="color: var(--dim);">2026 · X</span>
						<a
							href="https://x.com/emollick/status/2125267894644916669"
							target="_blank"
							rel="noopener"
							class="hover:underline"
							style="color: var(--accent);"
						>
							View post on X ↗
						</a>
					</div>
				</div>

				<!-- Exact khalido.dev Page 4 borderless bold takeaways -->
				<div class="grid grid-cols-1 gap-3 text-center text-xl font-bold sm:grid-cols-3 sm:text-2xl">
					<div style="color: var(--heading);">2-3 people</div>
					<div style="color: var(--heading);">10×–100× output</div>
					<div style="color: var(--accent);">Politics first</div>
				</div>
			</div>
		{:else if current === 5}
			<!-- SLIDE 06: Exact khalido.dev Page 5 Giant Borderless Stats + Workflow -->
			<div class="flex flex-1 flex-col justify-between gap-6">
				<div>
					<div class="text-xs font-semibold tracking-wider uppercase" style="color: var(--accent);">
						{SLIDES[5].kicker}
					</div>
					<h2
						class="mt-1.5 text-2xl font-bold tracking-tight sm:text-4xl"
						style="color: var(--heading);"
					>
						{SLIDES[5].title}
					</h2>
					<p class="mt-2 text-sm sm:text-base" style="color: var(--muted);">
						Inside an AI-native company, across 58 enterprises, and why sharp tools beat chat.
					</p>
				</div>

				<div class="my-auto grid grid-cols-1 gap-10 py-2 md:grid-cols-2 md:gap-14">
					<div>
						<div class="text-sm" style="color: var(--muted);">Inside Anthropic, Aug 2026</div>
						<div
							class="mt-2 text-6xl font-bold leading-none tracking-tight sm:text-7xl lg:text-[5rem]"
							style="color: var(--heading);"
						>
							6 : 1
						</div>
						<p class="mt-4 text-base font-medium leading-snug sm:text-lg" style="color: var(--text);">
							6 hours of AI agent work for every 1 hour of human work.
						</p>
					</div>

					<div>
						<div class="text-sm" style="color: var(--muted);">58 enterprises, ~300 use cases</div>
						<div
							class="mt-2 text-6xl font-bold leading-none tracking-tight sm:text-7xl lg:text-[5rem]"
							style="color: var(--heading);"
						>
							2 in 3
						</div>
						<p class="mt-4 text-base font-medium leading-snug sm:text-lg" style="color: var(--text);">
							Companies buying AI capacity instead of hiring headcount.
						</p>
					</div>
				</div>

				<div class="border-t pt-4" style="border-color: var(--border);">
					<div class="text-base font-semibold sm:text-xl" style="color: var(--heading);">
						Non-technical staff coding-agent sessions:
						<span style="color: var(--accent);"> 2 → 90 / month</span>
					</div>
					<div class="mt-1.5 text-xs sm:text-sm" style="color: var(--muted);">
						Skip chatbots and static decks — re-engineer the workflow around sharp tools and
						deterministic checks.
					</div>
				</div>
			</div>
		{:else if current === 6}
			<!-- SLIDE 07: Exact khalido.dev Page 22 Monumental Ownership Question (+ hidden Easter egg trigger) -->
			<div class="flex flex-1 flex-col justify-between gap-6">
				<div>
					<div class="text-xs font-semibold tracking-wider uppercase" style="color: var(--accent);">
						{SLIDES[6].kicker}
					</div>
					<h2
						class="mt-1.5 text-2xl font-bold tracking-tight sm:text-4xl"
						style="color: var(--heading);"
					>
						{SLIDES[6].title}
					</h2>
				</div>

				<div class="my-auto max-w-4xl py-2">
					<p
						class="text-2xl font-bold leading-[1.34] tracking-tight sm:text-4xl lg:text-[2.6rem]"
						style="color: var(--heading);"
					>
						Can someone on your team
						<button
							type="button"
							onclick={openHiddenTrace}
							title="Trace the live reading"
							class="inline cursor-pointer border-0 bg-transparent p-0 font-bold text-inherit underline decoration-transparent decoration-dotted underline-offset-8 transition-colors hover:decoration-[var(--accent)]"
						>trace a number</button>
						on a dashboard all the way back to the source,
						<span style="color: var(--accent);">fix it</span>,
						<span style="color: var(--accent);">understand what the fix means</span>,
						and <span style="color: var(--accent);">update the eval</span>?
					</p>
				</div>
			</div>
		{:else}
			<!-- SLIDE 08: Exact khalido.dev Page 27 Open 2x2 Numbered Grid ("Help us trace.") -->
			<div class="flex flex-1 flex-col justify-between gap-6">
				<div>
					<div class="text-xs font-semibold tracking-wider uppercase" style="color: var(--accent);">
						{SLIDES[7].kicker}
					</div>
					<h2
						class="mt-1.5 text-3xl font-bold tracking-tight sm:text-4xl lg:text-[2.65rem]"
						style="color: var(--heading);"
					>
						{SLIDES[7].title}
					</h2>
				</div>

				<div class="my-auto grid grid-cols-1 gap-x-12 gap-y-8 py-2 md:grid-cols-2">
					<div class="grid grid-cols-[1.6rem_1fr] gap-3">
						<span class="text-2xl font-bold leading-snug" style="color: var(--dim);">1</span>
						<p class="text-sm font-medium leading-relaxed sm:text-base lg:text-[17px]" style="color: var(--heading);">
							See sources &amp; SLCPs from orbit — map kilns, boilers, black carbon on glaciers, and
							methane from Sentinel-2, TROPOMI, and VIIRS.
						</p>
					</div>

					<div class="grid grid-cols-[1.6rem_1fr] gap-3">
						<span class="text-2xl font-bold leading-snug" style="color: var(--dim);">2</span>
						<p class="text-sm font-medium leading-relaxed sm:text-base lg:text-[17px]" style="color: var(--heading);">
							Model the air through the boundary layer — near-real-time atmospheric transport, winter
							inversions, and 1 km to street forecasts.
						</p>
					</div>

					<div class="grid grid-cols-[1.6rem_1fr] gap-3">
						<span class="text-2xl font-bold leading-snug" style="color: var(--dim);">3</span>
						<p class="text-sm font-medium leading-relaxed sm:text-base lg:text-[17px]" style="color: var(--heading);">
							Own every number with a receipt — sharp composable tools, deterministic checks, and
							full permission to let plain physics or code win.
						</p>
					</div>

					<div class="grid grid-cols-[1.6rem_1fr] gap-3">
						<span class="text-2xl font-bold leading-snug" style="color: var(--dim);">4</span>
						<p class="text-sm font-medium leading-relaxed sm:text-base lg:text-[17px]" style="color: var(--heading);">
							Tell the human story clearly — visual journalism, animation, cartography, and science
							communication that moves Pakistan to act.
						</p>
					</div>
				</div>

				<div class="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs sm:text-sm">
					<span style="color: var(--muted);">
						Full brief, workflow &amp; 3-step call below on
						<strong style="color: var(--heading);">pakairquality/help-us</strong>
					</span>
					<a
						href="#apply"
						class="font-semibold underline underline-offset-4"
						style="color: var(--accent);"
					>
						start step 01 ↓
					</a>
				</div>
			</div>
		{/if}

		<!-- Bottom REF citation bar -->
		<div
			class="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-3 text-[11px]"
			style="border-color: var(--border); color: var(--muted);"
		>
			<span class="font-semibold" style="color: var(--dim);">REF:</span>
			{#if showHiddenTrace}
				<a
					href="https://hawanama.org"
					target="_blank"
					rel="noopener"
					class="underline decoration-dotted underline-offset-3 hover:opacity-85"
					style="color: var(--accent);"
				>
					hawanama.org live API ↗
				</a>
				<a
					href="https://github.com/PakAirQuality/help-us"
					target="_blank"
					rel="noopener"
					class="underline decoration-dotted underline-offset-3 hover:opacity-85"
					style="color: var(--accent);"
				>
					PakAirQuality/help-us source ↗
				</a>
			{:else}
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
			{/if}
		</div>
	</div>

	<!-- khalido.dev-style Speaker Notes panel -->
	{#if showNotes}
		<div
			class="border-t px-6 py-4 text-xs leading-relaxed sm:px-12"
			style="border-color: var(--border); background: var(--bg);"
		>
			<div class="mb-2 flex items-center justify-between">
				<span class="font-semibold uppercase tracking-wide" style="color: var(--accent);">
					{#if showHiddenTrace}
						SPEAKER NOTES · HIDDEN TRACE 00
					{:else}
						SPEAKER NOTES · SLIDE {current + 1}
					{/if}
				</span>
				{#if !showHiddenTrace && current < SLIDES.length - 1}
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
			<ul class="space-y-1.5" style="color: var(--muted);">
				{#if showHiddenTrace}
					<li>→ Live city telemetry is pulled straight from Hawanama's public API with zero smoothing or clamping.</li>
					<li>→ Press 0 or Esc anytime to return to the deck.</li>
				{:else}
					{#each SLIDES[current].notes as line}
						<li>→ {line}</li>
					{/each}
				{/if}
			</ul>
		</div>
	{/if}
</section>
