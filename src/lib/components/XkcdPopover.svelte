<script lang="ts">
	import { onMount } from 'svelte';

	let {
		label = 'stirring a linear-algebra pile',
		comicId = 1838,
		comicTitle = 'Machine Learning',
		imageUrl = 'https://imgs.xkcd.com/comics/machine_learning.png',
		altText = "“The pile gets soaked with data and starts to get mushy over time, so it's technically recurrent.”"
	}: {
		label?: string;
		comicId?: number;
		comicTitle?: string;
		imageUrl?: string;
		altText?: string;
	} = $props();

	let open = $state(false);
	let imgFailed = $state(false);
	let wrapperEl = $state<HTMLSpanElement | null>(null);
	let closeTimer: ReturnType<typeof setTimeout> | null = null;

	function scheduleOpen() {
		if (closeTimer) {
			clearTimeout(closeTimer);
			closeTimer = null;
		}
		open = true;
	}

	function scheduleClose() {
		if (closeTimer) clearTimeout(closeTimer);
		closeTimer = setTimeout(() => {
			open = false;
		}, 160);
	}

	function toggleClick(e: MouseEvent) {
		// Allow Cmd/Ctrl-click to open xkcd.com in a new tab naturally
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
		e.preventDefault();
		open = !open;
	}

	onMount(() => {
		function onDocPointerDown(e: PointerEvent) {
			if (!open || !wrapperEl) return;
			if (!wrapperEl.contains(e.target as Node)) {
				open = false;
			}
		}
		function onDocKeydown(e: KeyboardEvent) {
			if (open && e.key === 'Escape') {
				open = false;
			}
		}
		document.addEventListener('pointerdown', onDocPointerDown);
		window.addEventListener('keydown', onDocKeydown);
		return () => {
			if (closeTimer) clearTimeout(closeTimer);
			document.removeEventListener('pointerdown', onDocPointerDown);
			window.removeEventListener('keydown', onDocKeydown);
		};
	});
</script>

<span
	bind:this={wrapperEl}
	class="relative inline-block"
	role="group"
	onmouseenter={scheduleOpen}
	onmouseleave={scheduleClose}
>
	<a
		href="https://xkcd.com/{comicId}/"
		target="_blank"
		rel="noopener"
		aria-expanded={open}
		onclick={toggleClick}
		onfocus={scheduleOpen}
		onblur={scheduleClose}
		class="cursor-pointer underline decoration-dotted underline-offset-4"
		style="color: var(--accent);"
	>
		{label} <span class="text-[11px] opacity-80">[xkcd #{comicId}]</span>
	</a>

	{#if open}
		<span
			role="dialog"
			aria-label="xkcd #{comicId}: {comicTitle}"
			class="deck-win absolute bottom-full left-1/2 z-40 mb-2.5 block w-[min(340px,calc(100vw-2rem))] -translate-x-1/2 text-left shadow-xl sm:left-0 sm:translate-x-0"
		>
			<span class="deck-win-bar">
				<span style="color: var(--heading);">xkcd #{comicId} · {comicTitle}</span>
				<a
					href="https://xkcd.com/{comicId}/"
					target="_blank"
					rel="noopener"
					class="underline"
					style="color: var(--accent);"
				>
					xkcd.com/{comicId} ↗
				</a>
			</span>

			{#if !imgFailed}
				<span class="block bg-white p-3">
					<img
						src={imageUrl}
						alt="xkcd {comicId}: {comicTitle}"
						loading="lazy"
						referrerpolicy="no-referrer"
						onerror={() => {
							imgFailed = true;
						}}
						class="mx-auto block max-h-64 w-auto object-contain"
					/>
				</span>
			{/if}

			<span
				class="block border-t px-3 py-2 text-[11px] leading-snug"
				style="border-color: var(--border); background: var(--bg); color: var(--muted);"
			>
				{altText}
			</span>
		</span>
	{/if}
</span>
