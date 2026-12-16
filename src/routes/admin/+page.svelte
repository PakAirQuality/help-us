<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { authClient } from '$lib/auth-client';
	import type { PoolStage } from '$lib/server/db';
	import { safeExternalHttpUrl } from '$lib/url';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const POOL_STAGE_LABELS: Record<PoolStage, { label: string; color: string }> = {
		UNTRIAGED: { label: 'untriaged', color: 'var(--muted)' },
		SHORTLIST: { label: 'shortlist', color: 'var(--accent)' },
		INTERVIEW: { label: 'interviewing', color: 'var(--warn)' },
		FUTURE_POOL: { label: 'keep in pool', color: 'var(--success)' },
		HIRED: { label: 'hired', color: 'var(--success)' },
		ARCHIVED: { label: 'archived', color: 'var(--dim)' }
	};

	const LENS_LABELS: Record<string, string> = {
		'geospatial-ml': 'Geospatial & satellite ML',
		'atmospheric-modelling': 'Atmospheric & SLCP modelling',
		'agentic-systems': 'Agentic pipelines & tools',
		'visual-storytelling': 'Visual storytelling & comms'
	};

	let tokenInput = $state('');
	let loginError = $state<string | null>(null);
	let googleBusy = $state(false);
	let busyId = $state<string | null>(null);

	// Candidate pool filters, search, sort & view mode
	let filterStatus = $state<string>('ALL');
	let filterPoolStage = $state<string>('ALL');
	let filterLens = $state<string>('ALL');
	let sortBy = $state<'updated' | 'applied_desc' | 'applied_asc' | 'score'>('updated');
	let searchQuery = $state('');
	let viewMode = $state<'dossiers' | 'table'>('dossiers');

	// Per-candidate UI state
	let questionDrafts = $state<Record<string, string>>({});
	let noteDrafts = $state<Record<string, string>>({});
	let actionResults = $state<Record<string, string>>({});
	let copiedId = $state<string | null>(null);
	let inlinePdfOpen = $state<Record<string, boolean>>({});
	let expandedInTable = $state<Record<string, boolean>>({});

	// Visitor & funnel analytics panel state
	let showAnalytics = $state(true);

	const regionNames =
		typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
			? new Intl.DisplayNames(['en'], { type: 'region' })
			: null;

	function formatLocation(country: string, city: string | null): string {
		if (!country || country === 'UNPROXIED') {
			return city ? `${city} · local/unproxied` : 'local / unproxied';
		}
		let countryLabel = country;
		try {
			countryLabel = regionNames?.of(country) || country;
		} catch {
			countryLabel = country;
		}
		return city ? `${countryLabel} · ${city}` : `${countryLabel} (${country})`;
	}

	function fmtPct(part: number, whole: number): string {
		if (!whole || whole <= 0) return '—';
		const pct = (part / whole) * 100;
		if (pct > 0 && pct < 1) return '<1%';
		return `${Math.round(pct)}%`;
	}

	// Manual "+ add to pool" drawer state
	let showManualForm = $state(false);
	let manualBusy = $state(false);
	let manualError = $state<string | null>(null);
	let manualName = $state('');
	let manualEmail = $state('');
	let manualGithub = $state('');
	let manualLinkedin = $state('');
	let manualLens = $state('geospatial-ml');
	let manualStage = $state<PoolStage>('FUTURE_POOL');
	let manualProblem = $state('');
	let manualEssay = $state('');
	let manualNotes = $state('');
	let manualCvFile = $state<File | null>(null);

	const poolStats = $derived.by(() => {
		const all = data.candidates;
		return {
			total: all.length,
			needsReview: all.filter((c) => c.status === 'PENDING_HUMAN').length,
			withDossierOrCv: all.filter((c) => c.status === 'COMPLETED' || Boolean(c.cv_filename)).length,
			keptOrShortlisted: all.filter(
				(c) =>
					c.pool_stage === 'SHORTLIST' ||
					c.pool_stage === 'INTERVIEW' ||
					c.pool_stage === 'FUTURE_POOL' ||
					c.pool_stage === 'HIRED'
			).length
		};
	});

	const filtered = $derived.by(() => {
		const base =
			filterStatus === 'ALL'
				? data.candidates
				: filterStatus === 'IN_PROGRESS'
					? data.inProgress
					: data.candidates.filter((c) => c.status === filterStatus);

		const q = searchQuery.trim().toLowerCase();

		const matched = base.filter((c) => {
			if (filterPoolStage !== 'ALL' && (c.pool_stage || 'UNTRIAGED') !== filterPoolStage) {
				return false;
			}
			if (filterLens !== 'ALL' && (c.lens || '') !== filterLens) {
				return false;
			}
			if (!q) return true;

			const haystack = [
				c.name,
				c.email,
				c.github_url,
				c.linkedin_url,
				c.lens,
				c.pool_stage,
				c.problem,
				c.solution,
				c.repo_ref,
				c.human_question,
				c.human_answer,
				c.why_air_pollution,
				c.reviewer_notes,
				c.cv_original_name,
				c.used_secret_code ? 'waronsmog' : '',
				...c.links.map((l) => `${l.title || ''} ${l.url || ''} ${l.why || ''}`)
			]
				.filter(Boolean)
				.join(' ')
				.toLowerCase();

			return haystack.includes(q);
		});

		return [...matched].sort((a, b) => {
			if (sortBy === 'applied_desc') {
				return b.created_at.localeCompare(a.created_at);
			}
			if (sortBy === 'applied_asc') {
				return a.created_at.localeCompare(b.created_at);
			}
			if (sortBy === 'score') {
				const sa = (a.step2_score ?? a.step1_score) * 10 + a.step1_score;
				const sb = (b.step2_score ?? b.step1_score) * 10 + b.step1_score;
				return sb - sa || b.updated_at.localeCompare(a.updated_at);
			}
			return b.updated_at.localeCompare(a.updated_at);
		});
	});

	function fmtDate(iso: string | null | undefined): string {
		if (!iso) return '—';
		try {
			return new Date(iso).toLocaleDateString('en-GB', {
				day: '2-digit',
				month: 'short',
				year: 'numeric'
			});
		} catch {
			return iso.slice(0, 10);
		}
	}

	function fmtDateTime(iso: string | null | undefined): string {
		if (!iso) return '—';
		try {
			return new Date(iso).toLocaleString('en-GB', {
				day: '2-digit',
				month: 'short',
				year: 'numeric',
				hour: '2-digit',
				minute: '2-digit'
			});
		} catch {
			return iso;
		}
	}

	async function signInWithGoogle() {
		loginError = null;
		googleBusy = true;
		try {
			const res = await authClient.signIn.social({
				provider: 'google',
				callbackURL: '/admin'
			});
			if (res?.error) {
				loginError = res.error.message || 'Could not start Google sign-in.';
				googleBusy = false;
				return;
			}
			const redirectUrl = (res?.data as { url?: string } | null | undefined)?.url;
			if (redirectUrl) {
				window.location.href = redirectUrl;
			}
		} catch {
			loginError = 'Network error starting Google sign-in.';
			googleBusy = false;
		}
	}

	async function login(e: SubmitEvent) {
		e.preventDefault();
		loginError = null;
		const res = await fetch('/api/admin/action', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ action: 'login', token: tokenInput })
		});
		if (!res.ok) {
			const out = await res.json().catch(() => ({}));
			loginError = out.error || 'Invalid ADMIN_TOKEN.';
			return;
		}
		tokenInput = '';
		await invalidateAll();
	}

	async function logout() {
		await Promise.allSettled([
			authClient.signOut(),
			fetch('/api/admin/action', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ action: 'logout' })
			})
		]);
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

	async function savePoolMeta(id: string, poolStage: PoolStage, existingNotes: string | null) {
		busyId = id;
		const notes = noteDrafts[id] ?? existingNotes ?? '';
		try {
			const res = await fetch('/api/admin/action', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					action: 'update_pool',
					id,
					pool_stage: poolStage,
					reviewer_notes: notes
				})
			});
			if (res.ok) {
				actionResults[id] = `Saved pool status (${POOL_STAGE_LABELS[poolStage]?.label || poolStage})`;
				await invalidateAll();
			}
		} finally {
			busyId = null;
		}
	}

	async function uploadCandidateCv(id: string, file: File | null) {
		if (!file) return;
		busyId = id;
		try {
			const fd = new FormData();
			fd.set('cv_file', file);
			const res = await fetch(`/api/admin/cv/${id}`, {
				method: 'POST',
				body: fd
			});
			const out = await res.json();
			if (res.ok) {
				actionResults[id] = `Attached CV (${out.cv_original_name})`;
				await invalidateAll();
			} else {
				actionResults[id] = `CV upload error: ${out.error || 'failed'}`;
			}
		} finally {
			busyId = null;
		}
	}

	async function submitManualCandidate(e: SubmitEvent) {
		e.preventDefault();
		manualError = null;
		manualBusy = true;
		try {
			const res = await fetch('/api/admin/action', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					action: 'add_manual',
					name: manualName,
					email: manualEmail,
					github_url: manualGithub,
					linkedin_url: manualLinkedin,
					lens: manualLens,
					pool_stage: manualStage,
					problem: manualProblem,
					why_air_pollution: manualEssay,
					reviewer_notes: manualNotes
				})
			});
			const out = await res.json();
			if (!res.ok) {
				manualError = out.error || 'Could not add candidate.';
				return;
			}
			if (manualCvFile && out.id) {
				const fd = new FormData();
				fd.set('cv_file', manualCvFile);
				await fetch(`/api/admin/cv/${out.id}`, { method: 'POST', body: fd });
			}
			manualName = '';
			manualEmail = '';
			manualGithub = '';
			manualLinkedin = '';
			manualProblem = '';
			manualEssay = '';
			manualNotes = '';
			manualCvFile = null;
			showManualForm = false;
			await invalidateAll();
		} catch {
			manualError = 'Network error adding candidate to pool.';
		} finally {
			manualBusy = false;
		}
	}

	function cvExt(row: { cv_original_name: string | null; cv_filename: string | null }): string {
		const raw = (row.cv_original_name || row.cv_filename || '').trim().toLowerCase();
		const m = raw.match(/(\.[a-z0-9]{1,10})$/);
		return m ? m[1] : '';
	}

	function cvBadge(row: { cv_original_name: string | null; cv_filename: string | null }): string {
		const ext = cvExt(row);
		return ext ? ext.slice(1).toUpperCase().slice(0, 6) : 'CV';
	}

	const INLINE_PREVIEW_EXTS = new Set([
		'.pdf',
		'.md',
		'.markdown',
		'.txt',
		'.html',
		'.htm',
		'.tex',
		'.json',
		'.yaml',
		'.yml',
		'.csv',
		'.xml',
		'.png',
		'.jpg',
		'.jpeg',
		'.webp'
	]);

	function canInlinePreview(row: {
		cv_original_name: string | null;
		cv_filename: string | null;
	}): boolean {
		return INLINE_PREVIEW_EXTS.has(cvExt(row));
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
	<title>candidate pool · admin | PAQI help-us</title>
</svelte:head>

<div class="mx-auto min-h-screen max-w-5xl px-4 py-8">
	<header
		class="mb-6 flex flex-wrap items-center justify-between gap-3 border-b pb-4"
		style="border-color: var(--border);"
	>
		<div>
			<a href="/" class="brand-link mono text-sm font-semibold">
				← pakairquality/<span class="brand-accent">help-us</span>
			</a>
			<span class="mono ml-2 text-xs" style="color: var(--muted);">
				/admin · candidate pool &amp; dossiers
			</span>
		</div>

		{#if data.authenticated}
			<div class="flex flex-wrap items-center gap-2 text-xs">
				{#if data.adminUser}
					<span
						class="mono rounded border px-2 py-1 text-[11px]"
						style="border-color: var(--border); color: var(--muted);"
						title="Signed in via Better Auth Google SSO"
					>
						{data.adminUser.email}
					</span>
				{/if}
				<button
					type="button"
					onclick={() => (showManualForm = !showManualForm)}
					class="terminal-btn"
				>
					{showManualForm ? 'close form' : '+ add to pool'}
				</button>
				<a
					href="/api/admin/export?format=csv"
					class="mono rounded border px-2.5 py-1.5 transition-colors hover:border-[var(--accent)]"
					style="border-color: var(--border); color: var(--text); text-decoration: none;"
				>
					export CSV ↓
				</a>
				<a
					href="/api/admin/export?format=json"
					class="mono rounded border px-2.5 py-1.5 transition-colors hover:border-[var(--accent)]"
					style="border-color: var(--border); color: var(--muted); text-decoration: none;"
				>
					JSON ↓
				</a>
				<button
					type="button"
					onclick={logout}
					class="mono cursor-pointer rounded border px-2.5 py-1.5"
					style="border-color: var(--border); color: var(--dim);"
				>
					sign out
				</button>
			</div>
		{/if}
	</header>

	{#if !data.authenticated}
		<div class="ascii-callout mx-auto max-w-md space-y-4">
			<div class="mono text-xs font-semibold" style="color: var(--accent);">
				┌─ PAQI reviewer sign-in
			</div>

			{#if data.deniedEmail}
				<div
					class="space-y-2 rounded border p-3 text-xs"
					style="border-color: var(--danger); background: var(--bg); color: var(--danger);"
				>
					<div>
						✗ Signed in as <strong>{data.deniedEmail}</strong> — this Google account is not on the
						PAQI reviewer allowlist.
					</div>
					<button
						type="button"
						onclick={logout}
						class="mono cursor-pointer underline"
						style="color: var(--text);"
					>
						sign out &amp; switch account →
					</button>
				</div>
			{/if}

			{#if data.googleConfigured}
				<p class="text-xs" style="color: var(--muted);">
					Sign in with an authorised PAQI Google account to open the candidate pool, telemetry,
					answers, and resume archive.
				</p>
				<button
					type="button"
					disabled={googleBusy}
					onclick={signInWithGoogle}
					class="terminal-btn w-full justify-center"
				>
					{googleBusy ? 'redirecting to Google...' : 'continue with Google (PAQI team) →'}
				</button>

				{#if loginError}
					<div class="mono text-xs" style="color: var(--danger);">✗ {loginError}</div>
				{/if}

				<details class="border-t pt-3" style="border-color: var(--border);">
					<summary class="mono cursor-pointer text-[11px]" style="color: var(--dim);">
						or sign in with ADMIN_TOKEN
					</summary>
					<form onsubmit={login} class="mt-3 space-y-2.5">
						<input
							type="password"
							required
							bind:value={tokenInput}
							placeholder="ADMIN_TOKEN"
							class="terminal-input mono text-xs"
						/>
						<button type="submit" class="terminal-btn">unlock with token →</button>
					</form>
				</details>
			{:else}
				<div class="rounded border p-3 text-xs space-y-1.5" style="border-color: var(--border); background: var(--bg);">
					<div class="mono flex items-center justify-between font-semibold" style="color: var(--heading);">
						<span>Google SSO (PAQI team)</span>
						<span class="text-[11px]" style="color: var(--warn);">awaiting OAuth secrets</span>
					</div>
					<p class="leading-relaxed" style="color: var(--muted);">
						Pending non-empty <code>GOOGLE_CLIENT_ID</code> &amp; <code>GOOGLE_CLIENT_SECRET</code> secrets on Worker <code>help-us</code>. Authorized redirect URI:
						<code>https://help-us.hawanama.org/api/auth/callback/google</code>
					</p>
				</div>

				<form onsubmit={login} class="space-y-3 border-t pt-3" style="border-color: var(--border);">
					<p class="text-xs" style="color: var(--muted);">
						Or sign in immediately with <code>ADMIN_TOKEN</code> to open the candidate pool, answers,
						and CV archive.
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
					<button type="submit" class="terminal-btn">unlock candidate pool →</button>
				</form>
			{/if}
		</div>
	{:else}
		<!-- Summary metrics strip -->
		<div class="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
			<div class="ascii-callout py-2.5">
				<div class="text-[11px]" style="color: var(--dim);">total in pool</div>
				<div class="mt-0.5 text-xl font-bold" style="color: var(--heading);">
					{poolStats.total}
				</div>
			</div>
			<div class="ascii-callout py-2.5">
				<div class="text-[11px]" style="color: var(--warn);">awaiting step 02 review</div>
				<div class="mt-0.5 text-xl font-bold" style="color: var(--warn);">
					{poolStats.needsReview}
				</div>
			</div>
			<div class="ascii-callout py-2.5">
				<div class="text-[11px]" style="color: var(--success);">final answers &amp; resumes</div>
				<div class="mt-0.5 text-xl font-bold" style="color: var(--success);">
					{poolStats.withDossierOrCv}
				</div>
			</div>
			<div class="ascii-callout py-2.5">
				<div class="text-[11px]" style="color: var(--accent);">shortlisted / kept in pool</div>
				<div class="mt-0.5 text-xl font-bold" style="color: var(--accent);">
					{poolStats.keptOrShortlisted}
				</div>
			</div>
		</div>

		<!-- Built-in zero-dependency visitor & funnel telemetry -->
		{#if data.analytics}
			{@const a = data.analytics}
			{@const maxDailyViews = Math.max(1, ...a.daily14d.map((d) => d.views))}
			{@const maxSourceUniques = Math.max(1, ...a.topSources.map((s) => s.uniques))}
			{@const maxGeoUniques = Math.max(1, ...a.topLocations.map((g) => g.uniques))}
			<section class="ascii-callout mb-5 space-y-3.5 text-xs">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<div class="flex flex-wrap items-center gap-2">
						<span class="mono font-semibold" style="color: var(--accent);">
							┌─ visitor &amp; funnel telemetry
						</span>
						<span class="mono text-[11px]" style="color: var(--dim);">
							zero external scripts · daily salted hash · raw IPs never stored
						</span>
					</div>
					<div class="mono flex flex-wrap items-center gap-3 text-[11px]">
						<span style="color: var(--muted);">
							today <strong style="color: var(--heading);">{a.totals.todayUniques}</strong> uniq ({a.totals.todayViews}
							views) · 7d <strong style="color: var(--heading);">{a.totals.last7dUniques}</strong> ·
							all-time <strong style="color: var(--heading);">{a.totals.allTimeUniques}</strong>
							{#if a.totals.markdownAndAgentReads > 0}
								· .md <strong style="color: var(--accent);">{a.totals.markdownAndAgentReads}</strong>
							{/if}
						</span>
						<button
							type="button"
							onclick={() => (showAnalytics = !showAnalytics)}
							class="cursor-pointer underline"
							style="color: var(--accent);"
						>
							{showAnalytics ? 'collapse ↑' : 'expand ↓'}
						</button>
					</div>
				</div>

				{#if showAnalytics}
					<!-- End-to-end conversion funnel -->
					<div
						class="grid grid-cols-2 gap-2 border-t pt-3 sm:grid-cols-5"
						style="border-color: var(--border);"
					>
						<div class="rounded border px-2.5 py-2" style="border-color: var(--border); background: var(--bg);">
							<div class="mono text-[10px]" style="color: var(--dim);">00 · unique visitors</div>
							<div class="mono mt-0.5 text-base font-bold" style="color: var(--heading);">
								{a.funnel.uniqueVisitors}
							</div>
							<div class="mono text-[10px]" style="color: var(--muted);">
								{a.totals.allTimeViews} page views
							</div>
						</div>

						<div class="rounded border px-2.5 py-2" style="border-color: var(--border); background: var(--bg);">
							<div class="mono text-[10px]" style="color: var(--dim);">01 · started links</div>
							<div class="mono mt-0.5 text-base font-bold" style="color: var(--heading);">
								{a.funnel.step1Attempted}
							</div>
							<div class="mono text-[10px]" style="color: var(--muted);">
								{fmtPct(a.funnel.step1Attempted, a.funnel.uniqueVisitors)} of visitors
							</div>
						</div>

						<div class="rounded border px-2.5 py-2" style="border-color: var(--border); background: var(--bg);">
							<div class="mono text-[10px]" style="color: var(--dim);">01 · passed links</div>
							<div class="mono mt-0.5 text-base font-bold" style="color: var(--accent);">
								{a.funnel.step1Passed}
							</div>
							<div class="mono text-[10px]" style="color: var(--muted);">
								{fmtPct(a.funnel.step1Passed, a.funnel.step1Attempted)} of started
							</div>
						</div>

						<div class="rounded border px-2.5 py-2" style="border-color: var(--border); background: var(--bg);">
							<div class="mono text-[10px]" style="color: var(--dim);">02 · proposal saved</div>
							<div class="mono mt-0.5 text-base font-bold" style="color: var(--warn);">
								{a.funnel.step2Saved}
							</div>
							<div class="mono text-[10px]" style="color: var(--muted);">
								{fmtPct(a.funnel.step2Saved, a.funnel.step1Passed)} of step 01
							</div>
						</div>

						<div class="rounded border px-2.5 py-2" style="border-color: var(--border); background: var(--bg);">
							<div class="mono text-[10px]" style="color: var(--dim);">03 · completed + CV</div>
							<div class="mono mt-0.5 text-base font-bold" style="color: var(--success);">
								{a.funnel.completedWithCv}
							</div>
							<div class="mono text-[10px]" style="color: var(--muted);">
								{fmtPct(a.funnel.completedWithCv, a.funnel.uniqueVisitors)} end-to-end
							</div>
						</div>
					</div>

					<!-- 14-day daily traffic bar strip (UTC) -->
					<div
						class="rounded border px-3 py-2.5"
						style="border-color: var(--border); background: var(--bg);"
					>
						<div class="mono mb-2 flex items-center justify-between text-[11px]">
							<span style="color: var(--muted);">last 14 days (UTC · unique visitors vs total views)</span>
							<span style="color: var(--dim);">
								7d: {a.totals.last7dUniques} uniq / {a.totals.last7dViews} views
							</span>
						</div>
						<div
							class="grid items-end gap-1.5"
							style="height: 54px; grid-template-columns: repeat(14, minmax(0, 1fr));"
						>
							{#each a.daily14d as pt (pt.day)}
								{@const viewPct = pt.views > 0 ? Math.max(10, Math.round((pt.views / maxDailyViews) * 100)) : 4}
								{@const uniqPct = pt.uniques > 0 ? Math.max(10, Math.round((pt.uniques / maxDailyViews) * 100)) : 0}
								<div
									class="flex h-full flex-col items-center justify-end"
									title="{pt.day}: {pt.uniques} unique / {pt.views} views{pt.markdownViews ? ` (+${pt.markdownViews} .md)` : ''}"
								>
									<div
										class="relative w-full rounded-t"
										style="height: {viewPct}%; background: {pt.views > 0 ? 'var(--surface-2)' : 'var(--border)'};"
									>
										{#if uniqPct > 0}
											<div
												class="absolute inset-x-0 bottom-0 rounded-t"
												style="height: {Math.min(100, Math.round((uniqPct / viewPct) * 100))}%; background: var(--accent);"
											></div>
										{/if}
									</div>
								</div>
							{/each}
						</div>
						<div class="mono mt-1 flex justify-between text-[10px]" style="color: var(--dim);">
							<span>{a.daily14d[0]?.day.slice(5)}</span>
							<span>{a.daily14d[Math.floor(a.daily14d.length / 2)]?.day.slice(5)}</span>
							<span>{a.daily14d[a.daily14d.length - 1]?.day.slice(5)} (today)</span>
						</div>
					</div>

					<!-- Sources, Geography & Devices -->
					<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
						<!-- Where from -->
						<div
							class="rounded border p-2.5"
							style="border-color: var(--border); background: var(--bg);"
						>
							<div class="mono mb-2 text-[11px] font-semibold" style="color: var(--heading);">
								where from (referrers &amp; ?ref=)
							</div>
							{#if a.topSources.length === 0}
								<div class="mono text-[11px]" style="color: var(--dim);">no visits recorded yet</div>
							{:else}
								<ul class="space-y-1.5">
									{#each a.topSources as src (src.label)}
										<li class="mono text-[11px]">
											<div class="flex items-center justify-between gap-2">
												<span class="truncate" style="color: var(--text);">{src.label}</span>
												<span class="shrink-0" style="color: var(--muted);">
													<strong style="color: var(--heading);">{src.uniques}</strong>
													<span style="color: var(--dim);">({src.views})</span>
												</span>
											</div>
											<div class="mt-0.5 h-1 w-full rounded" style="background: var(--surface-2);">
												<div
													class="h-1 rounded"
													style="width: {Math.max(4, Math.round((src.uniques / maxSourceUniques) * 100))}%; background: var(--accent);"
												></div>
											</div>
										</li>
									{/each}
								</ul>
							{/if}
							<div class="mono mt-2.5 border-t pt-1.5 text-[10px]" style="border-color: var(--border); color: var(--dim);">
								tip: share <code>/?ref=x</code> or <code>/?ref=linkedin</code> to tag posts
							</div>
						</div>

						<!-- Locations -->
						<div
							class="rounded border p-2.5"
							style="border-color: var(--border); background: var(--bg);"
						>
							<div class="mono mb-2 text-[11px] font-semibold" style="color: var(--heading);">
								locations (country · city)
							</div>
							{#if a.topLocations.length === 0}
								<div class="mono text-[11px]" style="color: var(--dim);">no visits recorded yet</div>
							{:else}
								<ul class="space-y-1.5">
									{#each a.topLocations as loc (`${loc.country}:${loc.city || ''}`)}
										<li class="mono text-[11px]">
											<div class="flex items-center justify-between gap-2">
												<span class="truncate" style="color: var(--text);">
													{formatLocation(loc.country, loc.city)}
												</span>
												<span class="shrink-0" style="color: var(--muted);">
													<strong style="color: var(--heading);">{loc.uniques}</strong>
													<span style="color: var(--dim);">({loc.views})</span>
												</span>
											</div>
											<div class="mt-0.5 h-1 w-full rounded" style="background: var(--surface-2);">
												<div
													class="h-1 rounded"
													style="width: {Math.max(4, Math.round((loc.uniques / maxGeoUniques) * 100))}%; background: var(--success);"
												></div>
											</div>
										</li>
									{/each}
								</ul>
							{/if}
							<div class="mono mt-2.5 border-t pt-1.5 text-[10px]" style="border-color: var(--border); color: var(--dim);">
								reads <code>CF-IPCountry</code> / <code>CF-IPCity</code> automatically behind Cloudflare
							</div>
						</div>

						<!-- Devices & formats -->
						<div
							class="rounded border p-2.5"
							style="border-color: var(--border); background: var(--bg);"
						>
							<div class="mono mb-2 text-[11px] font-semibold" style="color: var(--heading);">
								devices &amp; formats
							</div>
							{#if a.devices.length === 0}
								<div class="mono text-[11px]" style="color: var(--dim);">no visits recorded yet</div>
							{:else}
								<ul class="space-y-1.5">
									{#each a.devices as dev (dev.label)}
										<li class="mono flex items-center justify-between gap-2 text-[11px]">
											<span style="color: var(--text);">{dev.label}</span>
											<span style="color: var(--muted);">
												<strong style="color: var(--heading);">{dev.uniques}</strong> uniq
												<span style="color: var(--dim);">({dev.views} hits)</span>
											</span>
										</li>
									{/each}
								</ul>
							{/if}
							<div class="mono mt-2.5 border-t pt-1.5 text-[10px]" style="border-color: var(--border); color: var(--dim);">
								separates browser visits from <code>/index.md</code> &amp; crawler traffic
							</div>
						</div>
					</div>
				{/if}
			</section>
		{/if}

		<!-- Manual "+ add candidate to pool" drawer -->
		{#if showManualForm}
			<form onsubmit={submitManualCandidate} class="ascii-callout mb-6 space-y-3 text-xs">
				<div class="flex items-center justify-between">
					<span class="font-semibold" style="color: var(--accent);">
						┌─ add candidate directly to PAQI pool (email / referral / workshop)
					</span>
				</div>

				<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
					<label class="block">
						<span class="mb-1 block text-[11px]" style="color: var(--muted);">name *</span>
						<input
							type="text"
							required
							bind:value={manualName}
							placeholder="Full name"
							class="terminal-input text-xs"
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-[11px]" style="color: var(--muted);">email</span>
						<input
							type="email"
							bind:value={manualEmail}
							placeholder="you@..."
							class="terminal-input text-xs"
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-[11px]" style="color: var(--muted);">
							github or portfolio url
						</span>
						<input
							type="url"
							bind:value={manualGithub}
							placeholder="https://..."
							class="terminal-input text-xs"
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-[11px]" style="color: var(--muted);">
							linkedin url (optional)
						</span>
						<input
							type="url"
							bind:value={manualLinkedin}
							placeholder="https://linkedin.com/in/..."
							class="terminal-input text-xs"
						/>
					</label>
				</div>

				<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
					<label class="block">
						<span class="mb-1 block text-[11px]" style="color: var(--muted);">craft lens</span>
						<select bind:value={manualLens} class="terminal-input text-xs">
							{#each Object.entries(LENS_LABELS) as [val, label]}
								<option value={val}>{label}</option>
							{/each}
						</select>
					</label>
					<label class="block">
						<span class="mb-1 block text-[11px]" style="color: var(--muted);">pool stage</span>
						<select bind:value={manualStage} class="terminal-input text-xs">
							{#each Object.entries(POOL_STAGE_LABELS) as [st, meta]}
								<option value={st}>{meta.label}</option>
							{/each}
						</select>
					</label>
					<label class="block">
						<span class="mb-1 block text-[11px]" style="color: var(--muted);">
							resume / CV (PDF, MD, HTML, TXT, DOCX — optional)
						</span>
						<input
							type="file"
							onchange={(e) => {
								manualCvFile = (e.currentTarget as HTMLInputElement).files?.[0] ?? null;
							}}
							class="terminal-input text-xs"
						/>
					</label>
				</div>

				<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<label class="block">
						<span class="mb-1 block text-[11px]" style="color: var(--muted);">
							topic / proposal / background summary
						</span>
						<textarea
							rows="2"
							bind:value={manualProblem}
							placeholder="What they build or proposed..."
							class="terminal-input text-xs"
						></textarea>
					</label>
					<label class="block">
						<span class="mb-1 block text-[11px]" style="color: var(--muted);">
							PAQI reviewer notes (dates, availability, follow-up)
						</span>
						<textarea
							rows="2"
							bind:value={manualNotes}
							placeholder="e.g. Finishes MSc in June — revisit for satellite SLCP work..."
							class="terminal-input text-xs"
						></textarea>
					</label>
				</div>

				{#if manualError}
					<div style="color: var(--danger);">✗ {manualError}</div>
				{/if}

				<button type="submit" disabled={manualBusy} class="terminal-btn">
					{manualBusy ? 'saving...' : 'save to candidate pool →'}
				</button>
			</form>
		{/if}

		<!-- Search, lens, pool stage, sort & view-mode bar -->
		<div class="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-[1.4fr_1fr_1fr_0.9fr_auto]">
			<input
				type="search"
				bind:value={searchQuery}
				placeholder="Search name, email, skill, answer, link, notes..."
				class="terminal-input text-xs"
			/>

			<select bind:value={filterLens} class="terminal-input text-xs" aria-label="Filter by craft lens">
				<option value="ALL">all craft lenses</option>
				{#each Object.entries(LENS_LABELS) as [val, label]}
					<option value={val}>{label}</option>
				{/each}
			</select>

			<select bind:value={filterPoolStage} class="terminal-input text-xs" aria-label="Filter by pool stage">
				<option value="ALL">all pool stages</option>
				{#each Object.entries(POOL_STAGE_LABELS) as [st, meta]}
					<option value={st}>pool: {meta.label}</option>
				{/each}
			</select>

			<select bind:value={sortBy} class="terminal-input text-xs" aria-label="Sort candidates">
				<option value="updated">sort: latest activity</option>
				<option value="applied_desc">sort: applied (newest)</option>
				<option value="applied_asc">sort: applied (oldest)</option>
				<option value="score">sort: highest score</option>
			</select>

			<div class="flex rounded border p-0.5 text-xs" style="border-color: var(--border);">
				<button
					type="button"
					onclick={() => (viewMode = 'dossiers')}
					class="cursor-pointer rounded px-2.5 py-1 transition-colors"
					style="background: {viewMode === 'dossiers' ? 'var(--surface-2)' : 'transparent'}; color: {viewMode === 'dossiers' ? 'var(--accent)' : 'var(--muted)'};"
				>
					dossiers
				</button>
				<button
					type="button"
					onclick={() => (viewMode = 'table')}
					class="cursor-pointer rounded px-2.5 py-1 transition-colors"
					style="background: {viewMode === 'table' ? 'var(--surface-2)' : 'transparent'}; color: {viewMode === 'table' ? 'var(--accent)' : 'var(--muted)'};"
				>
					pool table
				</button>
			</div>
		</div>

		<!-- Funnel status tabs -->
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
				No candidates match the current filter.
			</div>
		{:else if viewMode === 'table'}
			<!-- Compact Chronological Pool Directory Table -->
			<div class="overflow-x-auto rounded-lg border" style="border-color: var(--border); background: var(--surface);">
				<table class="w-full border-collapse text-left text-xs">
					<thead>
						<tr class="border-b text-[11px]" style="border-color: var(--border); background: var(--surface-2); color: var(--muted);">
							<th class="px-3 py-2.5">dates</th>
							<th class="px-3 py-2.5">candidate</th>
							<th class="px-3 py-2.5">lens</th>
							<th class="px-3 py-2.5">pool &amp; status</th>
							<th class="px-3 py-2.5">answers &amp; resume</th>
							<th class="px-3 py-2.5 text-right">dossier</th>
						</tr>
					</thead>
					<tbody class="divide-y" style="border-color: var(--border);">
						{#each filtered as c (c.id)}
							{@const stageInfo = POOL_STAGE_LABELS[c.pool_stage || 'UNTRIAGED']}
							<tr class="align-top">
								<td class="px-3 py-2.5 whitespace-nowrap" style="color: var(--muted);">
									<div style="color: var(--heading);">{fmtDate(c.created_at)}</div>
									{#if c.completed_at}
										<div class="text-[10px]" style="color: var(--success);">
											done {fmtDate(c.completed_at)}
										</div>
									{:else if c.step2_at}
										<div class="text-[10px]">S2 {fmtDate(c.step2_at)}</div>
									{/if}
								</td>
								<td class="px-3 py-2.5">
									<div class="flex flex-wrap items-center gap-1.5 font-semibold" style="color: var(--heading);">
										<span>{c.name || 'Unnamed draft'}</span>
										{#if c.used_secret_code}
											<span
												class="mono rounded border px-1.5 py-0.5 text-[10px]"
												style="border-color: var(--success); color: var(--success);"
												title="Included WARONSMOG code from HTML source"
											>
												★ WARONSMOG
											</span>
										{/if}
									</div>
									{#if c.email}
										<div class="text-[11px]" style="color: var(--muted);">{c.email}</div>
									{/if}
									{#if safeExternalHttpUrl(c.github_url)}
										<a
											href={safeExternalHttpUrl(c.github_url)}
											target="_blank"
											rel="noopener noreferrer"
											class="text-[11px] underline"
											style="color: var(--accent);"
										>
											{c.github_url!.replace(/^https?:\/\/(www\.)?/, '').slice(0, 38)} ↗
										</a>
									{:else if c.github_url}
										<span class="text-[11px]" style="color: var(--dim);">{c.github_url}</span>
									{/if}
									{#if safeExternalHttpUrl(c.linkedin_url)}
										<a
											href={safeExternalHttpUrl(c.linkedin_url)}
											target="_blank"
											rel="noopener noreferrer"
											class="ml-2 text-[11px] underline"
											style="color: var(--muted);"
										>
											LinkedIn ↗
										</a>
									{/if}
								</td>
								<td class="px-3 py-2.5 text-[11px]" style="color: var(--muted);">
									{LENS_LABELS[c.lens || ''] || c.lens || '—'}
								</td>
								<td class="px-3 py-2.5">
									<div class="font-semibold" style="color: {stageInfo?.color || 'var(--muted)'};">
										{stageInfo?.label || c.pool_stage}
									</div>
									<div class="text-[10px]" style="color: var(--dim);">
										{c.status} · S1 {c.step1_score}/10{#if c.step2_score !== null}
											{' '}· S2 {c.step2_score}/10
										{/if}
									</div>
								</td>
								<td class="px-3 py-2.5">
									<div class="flex flex-wrap items-center gap-1.5 text-[11px]">
										{#if c.cv_filename}
											{@const badge = cvBadge(c)}
											<a
												href="/api/admin/cv/{c.id}"
												target="_blank"
												rel="noopener"
												class="rounded border px-1.5 py-0.5 underline"
												style="border-color: var(--success); color: var(--success);"
												title={c.cv_original_name || 'Open CV'}
											>
												{badge} ↗
											</a>
											<a
												href="/api/admin/cv/{c.id}?download=1"
												class="rounded border px-1.5 py-0.5"
												style="border-color: var(--border); color: var(--muted); text-decoration: none;"
												title="Download CV file"
											>
												↓
											</a>
										{/if}
										{#if c.why_air_pollution}
											<span class="rounded border px-1.5 py-0.5" style="border-color: var(--border); color: var(--text);">
												{c.why_word_count ?? '✓'}w essay
											</span>
										{/if}
										{#if c.human_answer}
											<span class="rounded border px-1.5 py-0.5" style="border-color: var(--border); color: var(--accent);">
												Q&amp;A
											</span>
										{/if}
									</div>
									{#if c.reviewer_notes}
										<div class="mt-1 line-clamp-1 text-[11px]" style="color: var(--warn);">
											note: {c.reviewer_notes}
										</div>
									{/if}
								</td>
								<td class="px-3 py-2.5 text-right whitespace-nowrap">
									<button
										type="button"
										onclick={() => (expandedInTable[c.id] = !expandedInTable[c.id])}
										class="cursor-pointer underline"
										style="color: var(--accent);"
									>
										{expandedInTable[c.id] ? 'hide ↑' : 'inspect ↓'}
									</button>
								</td>
							</tr>

							{#if expandedInTable[c.id]}
								<tr>
									<td colspan="6" class="p-4" style="background: var(--bg);">
										<div class="space-y-3">
											{#if c.problem || c.solution}
												<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
													<div>
														<div class="text-[11px] font-semibold" style="color: var(--accent);">
															proposed problem
														</div>
														<p class="mt-1 whitespace-pre-wrap leading-relaxed">{c.problem || '—'}</p>
													</div>
													<div>
														<div class="text-[11px] font-semibold" style="color: var(--accent);">
															build &amp; verification plan
														</div>
														<p class="mt-1 whitespace-pre-wrap leading-relaxed">{c.solution || '—'}</p>
													</div>
												</div>
											{/if}

											{#if c.human_question || c.human_answer}
												<div class="border-t pt-2.5" style="border-color: var(--border);">
													<div class="text-[11px] font-semibold" style="color: var(--accent);">
														follow-up Q: {c.human_question || '(none)'}
													</div>
													<p class="mt-1 whitespace-pre-wrap leading-relaxed">
														{c.human_answer || '(awaiting candidate reply)'}
													</p>
												</div>
											{/if}

											{#if c.why_air_pollution}
												<div class="border-t pt-2.5" style="border-color: var(--border);">
													<div class="text-[11px] font-semibold" style="color: var(--success);">
														why air pollution ({c.why_word_count ?? 0} words)
													</div>
													<p class="mt-1 whitespace-pre-wrap leading-relaxed">
														{c.why_air_pollution}
													</p>
												</div>
											{/if}
										</div>
									</td>
								</tr>
							{/if}
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<!-- Full Candidate Dossier Cards -->
			<div class="space-y-4">
				{#each filtered as c (c.id)}
					{@const stageInfo = POOL_STAGE_LABELS[c.pool_stage || 'UNTRIAGED']}
					<article class="ascii-callout space-y-3.5 text-xs">
						<!-- Header: Identity, Links & Signal Badges -->
						<div
							class="flex flex-wrap items-start justify-between gap-2 border-b pb-3"
							style="border-color: var(--border);"
						>
							<div>
								<div class="flex flex-wrap items-center gap-2">
									<strong class="text-sm" style="color: var(--heading);">
										{c.name || 'Unnamed draft'}
									</strong>
									{#if c.email}
										<a
											href="mailto:{c.email}"
											class="mono hover:underline"
											style="color: var(--muted);"
										>
											{c.email}
										</a>
									{/if}
									{#if c.lens}
										<span
											class="mono rounded border px-1.5 py-0.5 text-[10px]"
											style="border-color: var(--border); color: var(--accent);"
										>
											{LENS_LABELS[c.lens] || c.lens}
										</span>
									{/if}
								</div>

								<div
									class="mono mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]"
									style="color: var(--muted);"
								>
									{#if safeExternalHttpUrl(c.github_url)}
										<a
											href={safeExternalHttpUrl(c.github_url)}
											target="_blank"
											rel="noopener noreferrer"
											class="underline"
											style="color: var(--accent);"
										>
											{c.github_url} ↗
										</a>
									{:else if c.github_url}
										<span style="color: var(--dim);">{c.github_url}</span>
									{/if}
									{#if safeExternalHttpUrl(c.linkedin_url)}
										<a
											href={safeExternalHttpUrl(c.linkedin_url)}
											target="_blank"
											rel="noopener noreferrer"
											class="underline"
											style="color: var(--accent);"
										>
											{c.linkedin_url} ↗
										</a>
									{:else if c.linkedin_url}
										<span style="color: var(--dim);">{c.linkedin_url}</span>
									{/if}
									{#if c.repo_ref}
										<span>· ref: {c.repo_ref}</span>
									{/if}
								</div>

								<!-- Full chronological date trail -->
								<div
									class="mono mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]"
									style="color: var(--dim);"
								>
									<span>applied: <strong style="color: var(--text);">{fmtDateTime(c.created_at)}</strong></span>
									{#if c.step2_at}
										<span>· step 02: {fmtDate(c.step2_at)}</span>
									{/if}
									{#if c.approved_at}
										<span>· invited S3: {fmtDate(c.approved_at)}</span>
									{/if}
									{#if c.completed_at}
										<span style="color: var(--success);">· completed: {fmtDateTime(c.completed_at)}</span>
									{/if}
								</div>
							</div>

							<div class="mono flex flex-wrap items-center gap-1.5 text-[11px]">
								<span
									class="rounded border px-2 py-0.5 font-semibold"
									style="border-color: {stageInfo?.color || 'var(--border)'}; color: {stageInfo?.color || 'var(--muted)'};"
								>
									pool: {stageInfo?.label || c.pool_stage}
								</span>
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
								{#if c.step1_score > 0}
									<span class="rounded border px-1.5 py-0.5" style="border-color: var(--border);">
										S1: {c.step1_score}/10
									</span>
								{/if}
								{#if c.step2_score !== null}
									<span class="rounded border px-1.5 py-0.5" style="border-color: var(--border);">
										S2: {c.step2_score}/10
									</span>
								{/if}
								{#if c.used_secret_code}
									<span
										class="rounded border px-1.5 py-0.5 font-semibold"
										style="border-color: var(--success); color: var(--success);"
										title="Found WARONSMOG in the HTML source and pasted it into their application"
									>
										[★ WARONSMOG]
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
								{#if c.found_deck_egg}
									<span
										class="rounded border px-1.5 py-0.5"
										style="border-color: var(--warn); color: var(--warn);"
									>
										[found deck trace]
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

						<!-- Step 1 Reading Picks -->
						{#if c.links.length > 0 && c.links.some((l) => l.url)}
							<div>
								<div class="mono mb-1.5 text-[11px]" style="color: var(--muted);">
									step 01 reading picks:
								</div>
								<ul class="space-y-1.5">
									{#each c.links as l}
										{#if l.url}
											{@const safeLinkHref = safeExternalHttpUrl(l.normalizedUrl || l.url)}
											{@const safeImgSrc = safeExternalHttpUrl(l.image, 1200)}
											<li class="flex items-start gap-2.5">
												{#if safeImgSrc}
													<img
														src={safeImgSrc}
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
													{#if safeLinkHref}
														<a
															href={safeLinkHref}
															target="_blank"
															rel="noopener noreferrer"
															class="underline"
														>
															{l.title || l.url}
														</a>
													{:else}
														<span style="color: var(--muted);">{l.title || l.url}</span>
													{/if}
													{#if l.why}
														<span style="color: var(--muted);"> — “{l.why}”</span>
													{/if}
												</div>
											</li>
										{/if}
									{/each}
								</ul>
							</div>
						{/if}

						<!-- Step 2 Problem & Solution -->
						{#if c.problem || c.solution}
							<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
								<div
									class="rounded border p-2.5"
									style="border-color: var(--border); background: var(--bg);"
								>
									<div class="mono mb-1 text-[11px]" style="color: var(--accent);">
										problem / topic proposed
									</div>
									<p class="whitespace-pre-wrap leading-relaxed">{c.problem || '—'}</p>
								</div>
								<div
									class="rounded border p-2.5"
									style="border-color: var(--border); background: var(--bg);"
								>
									<div class="mono mb-1 text-[11px]" style="color: var(--accent);">
										build &amp; verification plan
									</div>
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

						<!-- Candidate Answers, 200-Word Essay & Resume / CV Archive -->
						{#if c.human_question || c.human_answer || c.why_air_pollution || c.cv_filename || c.status === 'COMPLETED' || c.status === 'APPROVED_STEP3'}
							<div
								class="space-y-3 rounded border p-3"
								style="border-color: {c.status === 'COMPLETED'
									? 'var(--success)'
									: 'var(--border)'}; background: var(--bg);"
							>
								<div class="mono flex flex-wrap items-center justify-between gap-2">
									<span
										class="font-semibold"
										style="color: {c.status === 'COMPLETED' ? 'var(--success)' : 'var(--accent)'};"
									>
										{c.status === 'COMPLETED'
											? '✓ candidate answers & resume dossier'
											: '◌ step 03 answers & resume'}
									</span>

									<div class="flex flex-wrap items-center gap-2">
										{#if c.cv_filename}
											{@const badge = cvBadge(c)}
											{#if canInlinePreview(c)}
												<button
													type="button"
													onclick={() => (inlinePdfOpen[c.id] = !inlinePdfOpen[c.id])}
													class="terminal-btn"
												>
													{inlinePdfOpen[c.id]
														? `hide ${badge} preview`
														: `preview ${badge} inline`}
												</button>
											{/if}
											<a
												href="/api/admin/cv/{c.id}"
												target="_blank"
												rel="noopener"
												class="mono rounded border px-2.5 py-1.5 underline"
												style="border-color: var(--border);"
												title={c.cv_original_name || 'Open CV'}
											>
												open {badge} ({Math.max(1, Math.round((c.cv_size_bytes || 0) / 1024))} KB) ↗
											</a>
											<a
												href="/api/admin/cv/{c.id}?download=1"
												class="mono rounded border px-2.5 py-1.5"
												style="border-color: var(--border); color: var(--success); text-decoration: none;"
											>
												download ↓
											</a>
										{/if}

										<label
											class="mono cursor-pointer rounded border px-2 py-1 text-[11px] hover:border-[var(--accent)]"
											style="border-color: var(--border); color: var(--muted);"
										>
											{c.cv_filename ? 'replace CV' : '+ attach CV'}
											<input
												type="file"
												class="hidden"
												onchange={(e) => {
													const f = (e.currentTarget as HTMLInputElement).files?.[0] ?? null;
													uploadCandidateCv(c.id, f);
												}}
											/>
										</label>
									</div>
								</div>

								{#if inlinePdfOpen[c.id] && c.cv_filename}
									<div class="overflow-hidden rounded border" style="border-color: var(--border);">
										<iframe
											src="/api/admin/cv/{c.id}"
											title="CV preview for {c.name || c.id}"
											class="h-[520px] w-full bg-white"
										></iframe>
									</div>
								{/if}

								{#if c.human_question || c.human_answer}
									<div class="rounded border p-2.5" style="border-color: var(--border); background: var(--surface);">
										<div class="mono text-[11px]" style="color: var(--accent);">
											PAQI question: {c.human_question || '(no custom question set)'}
										</div>
										<p class="mt-1 whitespace-pre-wrap leading-relaxed" style="color: var(--text);">
											{c.human_answer || '(awaiting candidate answer)'}
										</p>
									</div>
								{/if}

								{#if c.why_air_pollution}
									<div>
										<div class="mono text-[11px]" style="color: var(--muted);">
											why air pollution ({c.why_word_count ?? 0} words):
										</div>
										<p class="mt-1 whitespace-pre-wrap leading-relaxed">{c.why_air_pollution}</p>
									</div>
								{/if}
							</div>
						{/if}

						<!-- Long-term Candidate Pool Stage & PAQI Reviewer Notes -->
						<div
							class="grid grid-cols-1 gap-2.5 border-t pt-3 sm:grid-cols-[11.5rem_1fr_auto]"
							style="border-color: var(--border);"
						>
							<select
								value={c.pool_stage || 'UNTRIAGED'}
								aria-label="Pool stage"
								onchange={(e) => {
									const next = (e.currentTarget as HTMLSelectElement).value as PoolStage;
									savePoolMeta(c.id, next, c.reviewer_notes);
								}}
								class="terminal-input text-xs"
							>
								{#each Object.entries(POOL_STAGE_LABELS) as [st, meta]}
									<option value={st}>pool: {meta.label}</option>
								{/each}
							</select>

							<input
								type="text"
								value={noteDrafts[c.id] ?? c.reviewer_notes ?? ''}
								oninput={(e) => {
									noteDrafts[c.id] = (e.currentTarget as HTMLInputElement).value;
								}}
								placeholder="Internal PAQI pool notes (strengths, dates, availability, follow-up)..."
								class="terminal-input text-xs"
							/>

							<button
								type="button"
								disabled={busyId === c.id}
								onclick={() =>
									savePoolMeta(c.id, (c.pool_stage || 'UNTRIAGED') as PoolStage, c.reviewer_notes)}
								class="mono cursor-pointer rounded border px-3 py-1.5 text-xs hover:border-[var(--accent)]"
								style="border-color: var(--border); color: var(--text);"
							>
								save note
							</button>
						</div>

						<!-- Human-in-the-Loop Follow-Up Question & Magic-Link Controls (works both pre- and post-completion) -->
						{#if c.status !== 'DRAFT' && c.status !== 'STEP1_FAILED'}
							<div class="space-y-2 border-t pt-2.5" style="border-color: var(--border);">
								<input
									type="text"
									value={questionDrafts[c.id] ?? c.human_question ?? ''}
									oninput={(e) => {
										questionDrafts[c.id] = (e.currentTarget as HTMLInputElement).value;
									}}
									placeholder="Human-in-the-loop follow-up question for shortlisted candidate (e.g. How would you validate this over cloud-covered winter days in Punjab?)"
									class="terminal-input text-xs"
								/>
								<div class="flex flex-wrap items-center gap-2">
									<button
										type="button"
										disabled={busyId === c.id}
										onclick={() => approve(c.id, c.human_question)}
										class="terminal-btn"
									>
										{c.status === 'COMPLETED'
											? c.ticket
												? 're-send follow-up question link'
												: 'send follow-up question link'
											: c.ticket
												? 're-send / update step 03 link'
												: 'approve & send step 03 link'}
									</button>
									{#if c.magicUrl}
										<button
											type="button"
											onclick={() => copyLink(c.id, c.magicUrl!)}
											class="mono cursor-pointer rounded border px-2.5 py-1.5 text-xs"
											style="border-color: var(--border);"
										>
											{copiedId === c.id ? '✓ copied link' : 'copy follow-up link'}
										</button>
									{/if}
									{#if c.status !== 'REJECTED'}
										<button
											type="button"
											disabled={busyId === c.id}
											onclick={() => reject(c.id)}
											class="mono ml-auto cursor-pointer rounded border px-2.5 py-1.5 text-xs"
											style="border-color: var(--border); color: var(--danger);"
										>
											archive / pass
										</button>
									{/if}
								</div>
							</div>
						{/if}

						{#if actionResults[c.id]}
							<div class="mono text-[11px]" style="color: var(--success);">
								✓ {actionResults[c.id]}
							</div>
						{/if}
					</article>
				{/each}
			</div>
		{/if}
	{/if}
</div>
