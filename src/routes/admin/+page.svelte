<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let tokenInput = $state('');
	let loginError = $state<string | null>(null);
	let busyId = $state<string | null>(null);
	let filterStatus = $state<string>('ALL');
	let questionDrafts = $state<Record<string, string>>({});
	let actionResults = $state<Record<string, string>>({});
	let copiedId = $state<string | null>(null);

	const filtered = $derived(
		filterStatus === 'ALL'
			? data.candidates
			: filterStatus === 'IN_PROGRESS'
				? data.inProgress
				: data.candidates.filter((c) => c.status === filterStatus)
	);

	async function login(e: SubmitEvent) {
		e.preventDefault();
		loginError = null;
		const res = await fetch('/api/admin/action', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ action: 'login', token: tokenInput })
		});
		if (!res.ok) {
			loginError = 'Invalid ADMIN_TOKEN.';
			return;
		}
		tokenInput = '';
		await invalidateAll();
	}

	async function logout() {
		await fetch('/api/admin/action', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ action: 'logout' })
		});
		await invalidateAll();
	}

	async function approve(id: string, existingQuestion: string | null) {
		busyId = id;
		const q = questionDrafts[id] ?? existingQuestion ?? '';
		try {
			const res = await fetch('/api/admin/action', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ action: 'approve', id, human_question: q })
			});
			const out = await res.json();
			if (res.ok) {
				actionResults[id] = `Approved (${out.mailTransport}): ${out.magicUrl}`;
				await invalidateAll();
			} else {
				actionResults[id] = `Error: ${out.error || 'failed'}`;
			}
		} finally {
			busyId = null;
		}
	}

	async function reject(id: string) {
		busyId = id;
		try {
			await fetch('/api/admin/action', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ action: 'reject', id })
			});
			await invalidateAll();
		} finally {
			busyId = null;
		}
	}

	async function copyLink(id: string, url: string) {
		await navigator.clipboard.writeText(url).catch(() => {});
		copiedId = id;
		setTimeout(() => {
			if (copiedId === id) copiedId = null;
		}, 2000);
	}
</script>

<svelte:head>
	<title>admin · help-us | PAQI</title>
</svelte:head>

<div class="mx-auto min-h-screen max-w-4xl px-4 py-8">
	<header
		class="mb-6 flex flex-wrap items-center justify-between gap-3 border-b pb-4"
		style="border-color: var(--border);"
	>
		<div>
			<a href="/" class="mono text-sm font-semibold">
				← pakairquality/<span style="color: var(--accent);">help-us</span>
			</a>
			<span class="mono ml-2 text-xs" style="color: var(--muted);">/admin queue</span>
		</div>

		{#if data.authenticated}
			<button type="button" onclick={logout} class="terminal-btn">sign out</button>
		{/if}
	</header>

	{#if !data.authenticated}
		<form onsubmit={login} class="ascii-callout mx-auto max-w-md space-y-3">
			<div class="mono text-xs font-semibold" style="color: var(--accent);">
				┌─ PAQI reviewer sign-in
			</div>
			<p class="text-xs" style="color: var(--muted);">
				Enter <code>ADMIN_TOKEN</code> from your server environment.
			</p>
			<input
				type="password"
				required
				bind:value={tokenInput}
				placeholder="ADMIN_TOKEN"
				class="terminal-input mono text-xs"
			/>
			{#if loginError}
				<div class="mono text-xs" style="color: var(--danger);">✗ {loginError}</div>
			{/if}
			<button type="submit" class="terminal-btn">unlock queue →</button>
		</form>
	{:else}
		<div class="mb-5 flex flex-wrap items-center gap-2">
			{#each ['ALL', 'PENDING_HUMAN', 'COMPLETED', 'APPROVED_STEP3', 'REJECTED', 'IN_PROGRESS'] as st}
				<button
					type="button"
					onclick={() => (filterStatus = st)}
					class="mono cursor-pointer rounded border px-2.5 py-1 text-xs"
					style="border-color: {filterStatus === st
						? 'var(--accent)'
						: 'var(--border)'}; background: {filterStatus === st
						? 'var(--surface-2)'
						: 'transparent'};"
				>
					{st}
					({st === 'ALL'
						? data.candidates.length
						: st === 'IN_PROGRESS'
							? data.inProgress.length
							: data.candidates.filter((c) => c.status === st).length})
				</button>
			{/each}
		</div>

		{#if filtered.length === 0}
			<div class="ascii-callout mono text-xs" style="color: var(--muted);">
				No candidates in this view yet.
			</div>
		{:else}
			<div class="space-y-4">
				{#each filtered as c (c.id)}
					<article class="ascii-callout space-y-3 text-xs">
						<div class="flex flex-wrap items-start justify-between gap-2 border-b pb-2.5" style="border-color: var(--border);">
							<div>
								<div class="flex flex-wrap items-center gap-2">
									<strong class="text-sm">{c.name || 'Unnamed'}</strong>
									<span class="mono" style="color: var(--muted);">{c.email}</span>
									{#if c.lens}
										<span
											class="mono rounded border px-1.5 py-0.5 text-[10px]"
											style="border-color: var(--border); color: var(--accent);"
										>
											{c.lens}
										</span>
									{/if}
								</div>
								<div class="mono mt-1 flex flex-wrap items-center gap-2 text-[11px]" style="color: var(--muted);">
									{#if c.github_url}
										<a href={c.github_url} target="_blank" rel="noopener" class="underline" style="color: var(--accent);">
											{c.github_url} ↗
										</a>
									{/if}
									{#if c.repo_ref}
										<span>· ref: {c.repo_ref}</span>
									{/if}
									<span>· {new Date(c.updated_at).toLocaleString()}</span>
								</div>
							</div>

							<div class="mono flex flex-wrap items-center gap-1.5 text-[11px]">
								<span
									class="rounded px-2 py-0.5 font-semibold"
									style="background: var(--surface-2); color: {c.status === 'COMPLETED'
										? 'var(--success)'
										: c.status === 'PENDING_HUMAN'
											? 'var(--warn)'
											: c.status === 'REJECTED'
												? 'var(--danger)'
												: 'var(--accent)'};"
								>
									{c.status}
								</span>
								<span class="rounded border px-1.5 py-0.5" style="border-color: var(--border);">
									S1: {c.step1_score}/10
								</span>
								{#if c.step2_score !== null}
									<span class="rounded border px-1.5 py-0.5" style="border-color: var(--border);">
										S2: {c.step2_score}/10
									</span>
								{/if}
								{#if c.inspected_devtools}
									<span
										class="rounded border px-1.5 py-0.5"
										style="border-color: var(--success); color: var(--success);"
									>
										[peeked under the hood]
									</span>
								{/if}
								{#if c.cleared_sky}
									<span
										class="rounded border px-1.5 py-0.5"
										style="border-color: var(--accent); color: var(--accent);"
									>
										[cleared the sky]
									</span>
								{/if}
								{#if c.found_deck_egg}
									<span
										class="rounded border px-1.5 py-0.5"
										style="border-color: var(--warn); color: var(--warn);"
									>
										[found deck trace]
									</span>
								{/if}
								{#if c.opened_notes}
									<span
										class="rounded border px-1.5 py-0.5"
										style="border-color: var(--border); color: var(--muted);"
									>
										[notes (N)]
									</span>
								{/if}
							</div>
						</div>

						<!-- Step 1 Links -->
						<div>
							<div class="mono mb-1.5 text-[11px]" style="color: var(--muted);">step 01 reading picks:</div>
							<ul class="space-y-1.5">
								{#each c.links as l}
									<li class="flex items-start gap-2.5">
										{#if l.image}
											<img
												src={l.image}
												alt=""
												loading="lazy"
												referrerpolicy="no-referrer"
												class="mt-0.5 h-8 w-14 shrink-0 rounded border object-cover"
												style="border-color: var(--border);"
											/>
										{:else}
											<span class="mono mt-0.5 shrink-0" style="color: var(--accent);">→</span>
										{/if}
										<div class="min-w-0">
											<a href={l.normalizedUrl || l.url} target="_blank" rel="noopener" class="underline">
												{l.title || l.url}
											</a>
											{#if l.why}
												<span style="color: var(--muted);"> — “{l.why}”</span>
											{/if}
										</div>
									</li>
								{/each}
							</ul>
						</div>

						<!-- Step 2 Problem & Solution -->
						{#if c.problem || c.solution}
							<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
								<div class="rounded border p-2.5" style="border-color: var(--border); background: var(--bg);">
									<div class="mono mb-1 text-[11px]" style="color: var(--accent);">problem proposed</div>
									<p class="whitespace-pre-wrap leading-relaxed">{c.problem || '—'}</p>
								</div>
								<div class="rounded border p-2.5" style="border-color: var(--border); background: var(--bg);">
									<div class="mono mb-1 text-[11px]" style="color: var(--accent);">build &amp; verification plan</div>
									<p class="whitespace-pre-wrap leading-relaxed">{c.solution || '—'}</p>
								</div>
							</div>
						{/if}

						<!-- Agent Triage Critique -->
						{#if c.step2_internal_notes}
							<div
								class="mono rounded border p-2.5 text-[11px] whitespace-pre-wrap leading-relaxed"
								style="border-color: var(--border); background: var(--surface-2); color: var(--muted);"
							>
								<strong style="color: var(--text);">agent triage:</strong> {c.step2_internal_notes}
							</div>
						{/if}

						<!-- Step 3 Final Output (if completed) -->
						{#if c.status === 'COMPLETED'}
							<div
								class="space-y-2 rounded border p-3"
								style="border-color: var(--success); background: var(--bg);"
							>
								<div class="mono flex flex-wrap items-center justify-between gap-2">
									<span style="color: var(--success);">✓ final step 03 dossier</span>
									{#if c.cv_filename}
										<a
											href="/api/admin/cv/{c.id}"
											target="_blank"
											rel="noopener"
											class="terminal-btn"
										>
											open CV PDF ({Math.round((c.cv_size_bytes || 0) / 1024)} KB) ↗
										</a>
									{/if}
								</div>
								{#if c.human_question}
									<div>
										<div class="mono text-[11px]" style="color: var(--accent);">
											Q: {c.human_question}
										</div>
										<p class="mt-0.5 whitespace-pre-wrap" style="color: var(--text);">
											A: {c.human_answer}
										</p>
									</div>
								{/if}
								<div>
									<div class="mono text-[11px]" style="color: var(--muted);">
										why air pollution ({c.why_word_count} words):
									</div>
									<p class="mt-1 whitespace-pre-wrap leading-relaxed">{c.why_air_pollution}</p>
								</div>
							</div>
						{/if}

						<!-- Human Triage Controls -->
						{#if c.status !== 'COMPLETED' && c.status !== 'DRAFT' && c.status !== 'STEP1_FAILED'}
							<div class="space-y-2 border-t pt-2.5" style="border-color: var(--border);">
								<input
									type="text"
									value={questionDrafts[c.id] ?? c.human_question ?? ''}
									oninput={(e) => {
										questionDrafts[c.id] = (e.currentTarget as HTMLInputElement).value;
									}}
									placeholder="Optional personal follow-up question for Step 3 (e.g. How would you validate this over cloud-covered winter days in Punjab?)"
									class="terminal-input text-xs"
								/>
								<div class="flex flex-wrap items-center gap-2">
									<button
										type="button"
										disabled={busyId === c.id}
										onclick={() => approve(c.id, c.human_question)}
										class="terminal-btn"
									>
										{c.ticket ? 're-send / update step 03 link' : 'approve & send step 03 link'}
									</button>
									{#if c.magicUrl}
										<button
											type="button"
											onclick={() => copyLink(c.id, c.magicUrl!)}
											class="mono cursor-pointer rounded border px-2.5 py-1.5 text-xs"
											style="border-color: var(--border);"
										>
											{copiedId === c.id ? '✓ copied magic link' : 'copy magic link'}
										</button>
									{/if}
									<button
										type="button"
										disabled={busyId === c.id}
										onclick={() => reject(c.id)}
										class="mono ml-auto cursor-pointer rounded border px-2.5 py-1.5 text-xs"
										style="border-color: var(--border); color: var(--danger);"
									>
										reject
									</button>
								</div>
								{#if actionResults[c.id]}
									<div class="mono text-[11px]" style="color: var(--success);">
										{actionResults[c.id]}
									</div>
								{/if}
							</div>
						{/if}
					</article>
				{/each}
			</div>
		{/if}
	{/if}
</div>
