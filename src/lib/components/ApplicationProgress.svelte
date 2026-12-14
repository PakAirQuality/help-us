<script lang="ts">
	import { onMount } from 'svelte';

	export interface SignalFlags {
		clearedSky: boolean;
		openedNotes: boolean;
		foundDeckEgg: boolean;
		inspectedDevtools: boolean;
	}

	let {
		pct = 0,
		activeStage = 1,
		step1Passed = false,
		step2Done = false,
		step3Unlocked = false,
		step3Done = false,
		nextHint = '',
		draftSavedLabel = null,
		canClearDraft = false,
		onClearDraft,
		usedSecretCode = false,
		signals
	}: {
		pct: number;
		activeStage: 1 | 2 | 3;
		step1Passed: boolean;
		step2Done: boolean;
		step3Unlocked: boolean;
		step3Done: boolean;
		nextHint: string;
		draftSavedLabel: string | null;
		canClearDraft?: boolean;
		onClearDraft?: () => void;
		usedSecretCode?: boolean;
		signals: SignalFlags;
	} = $props();

	let showQuests = $state(false);
	let questWrapEl = $state<HTMLDivElement | null>(null);

	const signalCount = $derived(
		Number(signals.clearedSky) +
			Number(signals.openedNotes) +
			Number(signals.foundDeckEgg) +
			Number(signals.inspectedDevtools)
	);

	const quests = $derived([
		{
			done: signals.clearedSky,
			title: 'Clear the sky',
			hint: 'Preview what WHO ≤ 15 µg/m³ looks like on the live AQI badge or wave.'
		},
		{
			done: signals.openedNotes,
			title: 'Read between the slides',
			hint: 'Open the speaker notes (N) inside the 8-slide presentation.'
		},
		{
			done: signals.foundDeckEgg,
			title: 'Trace the live number',
			hint: 'Find Hidden Slide 00 inside the presentation deck.'
		},
		{
			done: signals.inspectedDevtools,
			title: 'Peek under the hood',
			hint: 'Inspect HTML source or check your browser DevTools console.'
		}
	]);

	onMount(() => {
		function onPointerDown(e: PointerEvent) {
			if (showQuests && questWrapEl && !questWrapEl.contains(e.target as Node)) {
				showQuests = false;
			}
		}
		function onKeydown(e: KeyboardEvent) {
			if (showQuests && e.key === 'Escape') {
				showQuests = false;
			}
		}
		document.addEventListener('pointerdown', onPointerDown);
		window.addEventListener('keydown', onKeydown);
		return () => {
			document.removeEventListener('pointerdown', onPointerDown);
			window.removeEventListener('keydown', onKeydown);
		};
	});
</script>

<!-- Sticky progress HUD scoped exclusively inside #apply -->
<div
	class="sticky top-0 z-30 -mx-1 mb-5 rounded-lg border px-3.5 py-2.5 backdrop-blur-md"
	style="border-color: var(--border-strong); background: color-mix(in srgb, var(--surface) 92%, transparent);"
>
	<!-- Top row: 3-stage rail + live % & optional curiosity signals -->
	<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs">
		<div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
			<span
				class="inline-flex items-center gap-1 font-semibold"
				style="color: {step1Passed
					? 'var(--success)'
					: activeStage === 1
						? 'var(--accent)'
						: 'var(--dim)'};"
			>
				<span>{step1Passed ? '✓' : '01'}</span>
				<span>what you read</span>
			</span>

			<span style="color: var(--dim);">→</span>

			<span
				class="inline-flex items-center gap-1 font-semibold"
				style="color: {step2Done
					? 'var(--success)'
					: activeStage === 2
						? 'var(--accent)'
						: 'var(--dim)'};"
			>
				<span>{step2Done ? '✓' : '02'}</span>
				<span>what you'd build</span>
			</span>

			<span style="color: var(--dim);">→</span>

			<span
				class="inline-flex items-center gap-1 font-semibold"
				style="color: {step3Done
					? 'var(--success)'
					: step3Unlocked || activeStage === 3
						? 'var(--accent)'
						: 'var(--dim)'};"
			>
				<span>{step3Done ? '✓' : '03'}</span>
				<span>human in the loop</span>
			</span>
		</div>

		<div class="flex items-center gap-3">
			<!-- Optional curiosity side-quests pill -->
			<div bind:this={questWrapEl} class="relative">
				<button
					type="button"
					onclick={() => (showQuests = !showQuests)}
					aria-expanded={showQuests}
					title="Optional curiosity side-quests hidden around this page"
					class="inline-flex cursor-pointer items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] transition-colors hover:border-[var(--accent)]"
					style="border-color: {signalCount === 4
						? 'var(--success)'
						: 'var(--border)'}; background: var(--bg); color: {signalCount === 4
						? 'var(--success)'
						: 'var(--muted)'};"
				>
					<span class="tracking-tighter">
						{#each quests as q}
							<span style="color: {q.done ? 'var(--success)' : 'var(--dim)'};"
								>{q.done ? '●' : '○'}</span
							>
						{/each}
					</span>
					<span>signals {signalCount}/4</span>
				</button>

				{#if showQuests}
					<div
						role="dialog"
						aria-label="Optional curiosity signals"
						class="deck-win absolute top-full right-0 z-40 mt-2 w-[min(330px,calc(100vw-2rem))] text-left shadow-xl"
					>
						<div class="deck-win-bar">
							<span style="color: var(--heading);">optional curiosity signals</span>
							<span style="color: {signalCount === 4 ? 'var(--success)' : 'var(--accent)'};">
								{signalCount} / 4 found
							</span>
						</div>
						<div class="space-y-2 p-3 text-[11px] leading-snug">
							<p style="color: var(--dim); margin: 0;">
								Not required to apply — just four small rewards for people who poke around:
							</p>
							{#each quests as q}
								<div class="flex items-start gap-2">
									<span
										class="mt-0.5 shrink-0 font-bold"
										style="color: {q.done ? 'var(--success)' : 'var(--dim)'};"
									>
										{q.done ? '✓' : '○'}
									</span>
									<div>
										<span
											class="font-semibold"
											style="color: {q.done ? 'var(--heading)' : 'var(--text)'};"
										>
											{q.title}
										</span>
										<div style="color: var(--muted);">{q.hint}</div>
									</div>
								</div>
							{/each}
						</div>
					</div>
				{/if}
			</div>

			<span
				class="tabular-nums font-bold"
				style="color: {pct >= 100 ? 'var(--success)' : 'var(--accent)'};"
			>
				{pct}%
			</span>
		</div>
	</div>

	<!-- Segmented 3-stage progress bar (0..35% Step 1 | 35..70% Step 2 | 70..100% Step 3) -->
	<div
		class="mt-2 grid h-1.5 w-full grid-cols-[35fr_35fr_30fr] gap-1 overflow-hidden"
		role="progressbar"
		aria-valuemin={0}
		aria-valuemax={100}
		aria-valuenow={pct}
		aria-label="Application completion progress"
	>
		<div class="overflow-hidden rounded-full" style="background: var(--surface-2);">
			<div
				class="h-full transition-[width] duration-300 ease-out"
				style="width: {Math.min(100, Math.round((pct / 35) * 100))}%; background: {step1Passed
					? 'var(--success)'
					: 'var(--accent)'};"
			></div>
		</div>
		<div class="overflow-hidden rounded-full" style="background: var(--surface-2);">
			<div
				class="h-full transition-[width] duration-300 ease-out"
				style="width: {pct <= 35
					? 0
					: Math.min(100, Math.round(((pct - 35) / 35) * 100))}%; background: {step2Done
					? 'var(--success)'
					: 'var(--accent)'};"
			></div>
		</div>
		<div class="overflow-hidden rounded-full" style="background: var(--surface-2);">
			<div
				class="h-full transition-[width] duration-300 ease-out"
				style="width: {pct <= 70
					? 0
					: Math.min(100, Math.round(((pct - 70) / 30) * 100))}%; background: {step3Done
					? 'var(--success)'
					: 'var(--accent)'};"
			></div>
		</div>
	</div>

	<!-- Bottom micro-status row: dynamic next action + live auto-save stamp -->
	<div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
		<span style="color: {step3Done ? 'var(--success)' : 'var(--muted)'};">
			{nextHint}
		</span>

		<div class="flex items-center gap-2.5">
			{#if usedSecretCode}
				<span
					class="rounded border px-1.5 py-0.5 text-[10px] font-semibold"
					style="border-color: var(--success); color: var(--success);"
					title="HTML source code detected — highlighted for PAQI human reviewers"
				>
					★ WARONSMOG noted
				</span>
			{/if}
			{#if draftSavedLabel}
				<span style="color: var(--success);">● {draftSavedLabel}</span>
				{#if canClearDraft && onClearDraft}
					<button
						type="button"
						onclick={onClearDraft}
						class="cursor-pointer underline decoration-dotted underline-offset-4 opacity-75 hover:opacity-100"
						style="color: var(--dim);"
					>
						clear
					</button>
				{/if}
			{:else}
				<span style="color: var(--dim);">auto-saves as you type</span>
			{/if}
		</div>
	</div>
</div>
