<script lang="ts">
	import { onMount } from 'svelte';
	import { LayoutGrid, Maximize2, Minimize2, StickyNote } from '@lucide/svelte';
	import { bandForPm25, whoMultiple } from '$lib/aqi';
	import type { HawanamaLiveSnapshot } from '$lib/server/hawanama';
	import AsciiAir from './AsciiAir.svelte';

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

	interface SlideMeta {
		tag: string;
		title: string;
		note: string;
	}

	const SLIDES: SlideMeta[] = [
		{
			tag: 'Live airshed',
			title: 'The air Pakistan breathes, right now',
			note: 'Live readings pulled from the Hawanama public API (/api/v1/cities/*/current and /api/v1/health/freshness) against the WHO 24-hour PM2.5 guideline of 15 µg/m³. Missing readings stay empty — never clamped or zero-filled.'
		},
		{
			tag: '2016 → 2026',
			title: 'From one monitor in Lahore to an open national record',
			note: '“The first step to solving a crisis is measuring it. Without data, there is no accountability.” — PAQI publishes its datasets under CC BY 4.0 and open-sources its methods under MIT.'
		},
		{
			tag: 'Systems',
			title: 'Why working on clean air touches everything',
			note: 'Ambient PM2.5 cannot be wished away on paper. When emissions drop at the source — as Pakistan saw briefly during the 2020 lockdowns — the atmosphere responds within days; when interventions are cosmetic, the monitors show that immediately too.'
		},
		{
			tag: 'Horizon',
			title: 'What is achievable here',
			note: 'London, Los Angeles, and Beijing each treated severe particulate pollution as an engineering, scientific, and governance problem — and cut concentrations dramatically over a single generation.'
		}
	];

	let current = $state(0);
	let showGrid = $state(false);
	let showNotes = $state(false);
	let isFullscreen = $state(false);
	let deckEl = $state<HTMLElement | null>(null);

	const activeCity = $derived(hawanama.cities[selectedCityIdx] ?? hawanama.cities[0]);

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
	class="my-6 flex flex-col overflow-hidden rounded-xl border"
	style="border-color: var(--border); background: var(--surface);"
>
	<!-- khalido.dev-style deck toolbar -->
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
			<span class="hidden truncate pl-1 text-[11px] sm:inline" style="color: var(--muted);">
				{SLIDES[current].tag}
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
			class="grid grid-cols-1 gap-2 border-b p-3 sm:grid-cols-2"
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
						{String(idx + 1).padStart(2, '0')} · {s.tag}
					</div>
					<div class="mt-0.5 text-xs font-medium">{s.title}</div>
				</button>
			{/each}
		</div>
	{/if}

	<!-- Slide viewport -->
	<div class="flex flex-1 flex-col justify-between p-4 sm:p-6">
		{#if current === 0}
			<div class="space-y-4">
				<div class="flex flex-wrap items-baseline justify-between gap-2">
					<h2 class="text-lg font-semibold tracking-tight sm:text-xl">
						The air Pakistan breathes, right now
					</h2>
					<span class="mono text-[11px]" style="color: var(--muted);">
						{hawanama.live ? '● live from hawanama api' : '○ cached hawanama snapshot'}
					</span>
				</div>

				<p class="text-sm leading-relaxed" style="color: var(--muted);">
					Across the Indo-Gangetic Plain and south to Karachi, particulate pollution is among the
					leading risks to health in Pakistan—cutting life expectancy in Lahore by an average of
					<strong style="color: var(--text);">4.4 years</strong> (EPIC AQLI), more than smoking or
					conflict. Yet most of the country still lives without routine ground measurement.
				</p>

				<!-- City toggles driving the live ASCII particulate simulation -->
				<div class="flex flex-wrap items-center gap-1.5">
					{#each hawanama.cities as city, idx}
						{@const b = bandForPm25(city.meanPm25)}
						<button
							type="button"
							onclick={() => (selectedCityIdx = idx)}
							class="mono flex cursor-pointer items-center gap-1.5 rounded border px-2.5 py-1 text-xs transition-colors"
							style="border-color: {idx === selectedCityIdx
								? 'var(--accent)'
								: 'var(--border)'}; background: {idx === selectedCityIdx
								? 'var(--surface-2)'
								: 'transparent'};"
						>
							<span class="h-1.5 w-1.5 rounded-full" style="background: {b.color};"></span>
							<span>{city.label}</span>
							{#if city.meanPm25 !== null}
								<span style="color: var(--muted);">{Math.round(city.meanPm25)}</span>
							{/if}
						</button>
					{/each}
				</div>

				{#if activeCity}
					<AsciiAir
						pm25={activeCity.meanPm25}
						cityName={activeCity.label}
						cleared={skyCleared}
						onClearSky={onToggleSky}
					/>
				{/if}

				<div
					class="mono grid grid-cols-2 gap-2 pt-1 text-xs sm:grid-cols-4"
					style="color: var(--muted);"
				>
					<div class="rounded border px-2.5 py-2" style="border-color: var(--border);">
						<div class="text-[10px] uppercase">regional monitors (24h)</div>
						<div class="mt-0.5 text-sm font-semibold" style="color: var(--text);">
							{hawanama.activeStations24h?.toLocaleString('en-US') ?? '—'}
						</div>
					</div>
					<div class="rounded border px-2.5 py-2" style="border-color: var(--border);">
						<div class="text-[10px] uppercase">satellite fires (24h)</div>
						<div class="mt-0.5 text-sm font-semibold" style="color: var(--text);">
							{hawanama.fires24h?.toLocaleString('en-US') ?? '—'}
						</div>
					</div>
					<div class="rounded border px-2.5 py-2" style="border-color: var(--border);">
						<div class="text-[10px] uppercase">{activeCity?.label ?? 'City'} peak station</div>
						<div class="mt-0.5 truncate text-sm font-semibold" style="color: var(--text);">
							{activeCity?.peakPm25 != null ? `${activeCity.peakPm25} µg/m³` : '—'}
						</div>
					</div>
					<div class="rounded border px-2.5 py-2" style="border-color: var(--border);">
						<div class="text-[10px] uppercase">vs WHO daily limit</div>
						<div class="mt-0.5 text-sm font-semibold" style="color: var(--warn);">
							{whoMultiple(activeCity?.meanPm25) ?? '—'} (15 µg/m³)
						</div>
					</div>
				</div>
			</div>
		{:else if current === 1}
			<div class="space-y-4">
				<h2 class="text-lg font-semibold tracking-tight sm:text-xl">
					2016 → 2026: From one monitor in Lahore to an open national record
				</h2>
				<p class="text-sm leading-relaxed" style="color: var(--muted);">
					The Pakistan Air Quality Initiative (PAQI) began in 2016 when Abid Omar put a single
					low-cost sensor online in Lahore because reliable, publicly accessible air quality data
					simply did not exist. Without data, there could be no serious public debate or
					accountability.
				</p>

				<div
					class="mono divide-y rounded-lg border text-xs"
					style="border-color: var(--border); background: var(--bg);"
				>
					<div class="grid grid-cols-[4.5rem_1fr] gap-3 px-3 py-2.5" style="border-color: var(--border);">
						<span style="color: var(--accent);">2016</span>
						<span>First open community air-quality sensor deployed in Lahore.</span>
					</div>
					<div class="grid grid-cols-[4.5rem_1fr] gap-3 px-3 py-2.5" style="border-color: var(--border);">
						<span style="color: var(--accent);">2020</span>
						<span>COVID-19 lockdowns yield Pakistan's first direct empirical baseline of source drops.</span>
					</div>
					<div class="grid grid-cols-[4.5rem_1fr] gap-3 px-3 py-2.5" style="border-color: var(--border);">
						<span style="color: var(--accent);">2024</span>
						<span>National Landscape Report published; satellite-derived PM2.5 modelling begins.</span>
					</div>
					<div class="grid grid-cols-[4.5rem_1fr] gap-3 px-3 py-2.5" style="border-color: var(--border);">
						<span style="color: var(--accent);">2026</span>
						<span>
							<a href="https://hawanama.org" target="_blank" rel="noopener" class="underline">hawanama.org</a>
							(monitors, 1 km satellite PM2.5, forecasts, fires),
							<a href="https://emissions.hawanama.org" target="_blank" rel="noopener" class="underline">emissions.hawanama.org</a>
							(PakEmis ten-sector inventory), and
							<a href="https://reports.hawanama.org" target="_blank" rel="noopener" class="underline">reports.hawanama.org</a>.
						</span>
					</div>
				</div>
			</div>
		{:else if current === 2}
			<div class="space-y-4">
				<h2 class="text-lg font-semibold tracking-tight sm:text-xl">
					Why working on clean air touches everything
				</h2>
				<p class="text-sm leading-relaxed" style="color: var(--muted);">
					Air pollution is not a siloed environmental topic; <strong style="color: var(--text);">the air is where every physical system in a country meets.</strong> Every inefficient process ends up in the same breath—and black carbon from the plains of Punjab settles directly onto the glaciers of the Hindu Kush–Himalaya.
				</p>

				<div
					class="mono grid grid-cols-1 gap-2 text-xs sm:grid-cols-2"
				>
					<div class="rounded border p-2.5" style="border-color: var(--border); background: var(--bg);">
						<div style="color: var(--accent);">→ energy &amp; the grid</div>
						<div class="mt-1" style="color: var(--muted);">
							Furnace-oil generation, coal, and thousands of backup diesel generators running whenever the grid falters.
						</div>
					</div>
					<div class="rounded border p-2.5" style="border-color: var(--border); background: var(--bg);">
						<div style="color: var(--accent);">→ transport &amp; urban form</div>
						<div class="mt-1" style="color: var(--muted);">
							Fuel standards, poorly maintained two-stroke and diesel fleets, and cities built around sprawl instead of transit.
						</div>
					</div>
					<div class="rounded border p-2.5" style="border-color: var(--border); background: var(--bg);">
						<div style="color: var(--accent);">→ industry, kilns &amp; agriculture</div>
						<div class="mt-1" style="color: var(--muted);">
							Unmonitored industrial boilers, brick kilns, informal waste burning, and narrow post-harvest crop-residue windows.
						</div>
					</div>
					<div class="rounded border p-2.5" style="border-color: var(--border); background: var(--bg);">
						<div style="color: var(--accent);">→ health &amp; public accountability</div>
						<div class="mt-1" style="color: var(--muted);">
							Cosmetic measures barely move the sensors; genuine policy shifts show up in the atmosphere within days.
						</div>
					</div>
				</div>

				<p class="text-xs leading-relaxed" style="color: var(--muted);">
					Solving air pollution means modernising energy, transport, industry, cities, public health, and governance together.
				</p>
			</div>
		{:else}
			<div class="space-y-4">
				<h2 class="text-lg font-semibold tracking-tight sm:text-xl">
					What is achievable here
				</h2>
				<p class="text-sm leading-relaxed" style="color: var(--muted);">
					Polluted air in Pakistan is not inevitable. Cities from London and Los Angeles to Beijing
					have shown that sustained, evidence-based policy brings particulate pollution down
					dramatically—and the same is achievable across Pakistan and the wider South Asian airshed.
				</p>

				<div
					class="mono rounded-lg border p-3.5 text-xs leading-relaxed"
					style="border-color: var(--border); background: var(--bg);"
				>
					<div style="color: var(--accent);">┌─ the next decade at PAQI / Hawanama</div>
					<div class="mt-1.5 space-y-1.5" style="color: var(--text);">
						<div>
							│ Observe and model every district, industrial corridor, and plume from orbit and atmospheric physics—even where no ground sensor exists.
						</div>
						<div>
							│ Tell the story clearly enough that citizens, doctors, journalists, courts, and ministries act on shared facts.
						</div>
						<div>
							│ Keep building until air within the WHO guideline (<span style="color: var(--success);">≤ 15 µg/m³</span>) and a clear winter horizon are ordinary life in Pakistan again.
						</div>
					</div>
				</div>
			</div>
		{/if}

		<!-- Bottom hint bar -->
		<div
			class="mono mt-5 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-[11px]"
			style="border-color: var(--border); color: var(--dim);"
		>
			<span>keys: ←/→ slides · G grid · N notes · T theme · F fullscreen</span>
			<a
				href="https://pakairquality.com"
				target="_blank"
				rel="noopener"
				class="hover:underline"
				style="color: var(--muted);"
			>
				ref: pakairquality.com ↗
			</a>
		</div>
	</div>

	{#if showNotes}
		<div
			class="mono border-t px-4 py-3 text-xs leading-relaxed"
			style="border-color: var(--border); background: var(--surface-2); color: var(--muted);"
		>
			<span style="color: var(--accent);">note [{String(current + 1).padStart(2, '0')}]:</span>
			{SLIDES[current].note}
		</div>
	{/if}
</section>
