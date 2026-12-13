<script lang="ts">
	export interface SocialPreview {
		url: string;
		normalizedUrl: string;
		hostname: string;
		siteName: string;
		reachable: boolean;
		botProtected: boolean;
		isBareHomepage: boolean;
		title: string | null;
		description: string | null;
		image: string | null;
		error: string | null;
	}

	let {
		preview = null,
		loading = false
	}: {
		preview: SocialPreview | null;
		loading?: boolean;
	} = $props();

	let failedImageUrl = $state<string | null>(null);
	const showImage = $derived(
		Boolean(preview?.image && preview.image !== failedImageUrl)
	);

	const domainInitial = $derived.by(() => {
		const src = preview?.siteName || preview?.hostname || '?';
		const clean = src.replace(/^www\./i, '').trim();
		return (clean[0] || '?').toUpperCase();
	});
</script>

{#if loading}
	<div
		class="mt-2 flex items-center gap-2 rounded border px-3 py-2 text-[11px]"
		style="border-color: var(--border); background: var(--surface); color: var(--dim);"
	>
		<span class="inline-block h-2 w-2 animate-pulse rounded-full" style="background: var(--accent);"></span>
		<span>fetching social card preview...</span>
	</div>
{:else if preview}
	{#if !preview.reachable}
		<div
			class="mt-2 rounded border px-3 py-2 text-[11px]"
			style="border-color: var(--danger); background: var(--surface); color: var(--danger);"
		>
			✗ Could not reach {preview.hostname || preview.url} ({preview.error || 'unreachable'}) — check for typos.
		</div>
	{:else if showImage}
		<a
			href={preview.normalizedUrl}
			target="_blank"
			rel="noopener"
			class="mt-2.5 grid grid-cols-1 overflow-hidden rounded-md border no-underline transition-colors hover:border-[var(--accent)] sm:grid-cols-[11.5rem_1fr]"
			style="border-color: var(--border); background: var(--surface); text-decoration: none;"
		>
			<div
				class="aspect-[1.91/1] w-full overflow-hidden border-b sm:aspect-auto sm:h-full sm:min-h-[96px] sm:border-r sm:border-b-0"
				style="border-color: var(--border); background: var(--surface-2);"
			>
				<img
					src={preview.image}
					alt={preview.title || preview.siteName || preview.hostname}
					loading="lazy"
					referrerpolicy="no-referrer"
					onerror={() => {
						failedImageUrl = preview?.image ?? null;
					}}
					class="h-full w-full object-cover"
				/>
			</div>

			<div class="flex min-w-0 flex-col justify-center px-3 py-2.5">
				<div class="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-wider">
					<span class="truncate font-semibold" style="color: var(--accent);">
						{preview.siteName || preview.hostname}
					</span>
					{#if preview.isBareHomepage}
						<span style="color: var(--warn);">· bare homepage (link to a specific piece)</span>
					{/if}
				</div>
				<div
					class="mt-0.5 line-clamp-2 text-xs font-semibold leading-snug"
					style="color: var(--heading);"
				>
					{preview.title || preview.normalizedUrl}
				</div>
				{#if preview.description}
					<div
						class="mt-1 line-clamp-2 text-[11px] leading-snug"
						style="color: var(--muted);"
					>
						{preview.description}
					</div>
				{/if}
			</div>
		</a>
	{:else}
		<a
			href={preview.normalizedUrl}
			target="_blank"
			rel="noopener"
			class="mt-2 flex items-center gap-2.5 rounded-md border px-3 py-2 no-underline transition-colors hover:border-[var(--accent)]"
			style="border-color: var(--border); background: var(--surface); text-decoration: none;"
		>
			<span
				class="flex h-7 w-7 shrink-0 items-center justify-center rounded border text-xs font-bold"
				style="border-color: var(--border); background: var(--surface-2); color: var(--accent);"
			>
				{domainInitial}
			</span>
			<div class="min-w-0 flex-1">
				<div class="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-wider">
					<span class="truncate font-semibold" style="color: var(--accent);">
						{preview.siteName || preview.hostname}
					</span>
					{#if preview.isBareHomepage}
						<span style="color: var(--warn);">· bare homepage (link to a specific piece)</span>
					{:else if preview.botProtected}
						<span style="color: var(--dim);">· live host verified</span>
					{/if}
				</div>
				<div class="truncate text-xs font-medium" style="color: var(--heading);">
					{preview.title || preview.normalizedUrl}
				</div>
			</div>
		</a>
	{/if}
{/if}
