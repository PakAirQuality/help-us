<script lang="ts">
	import { onMount } from 'svelte';
	import { bandForPm25 } from '$lib/aqi';
	import Confetti from '$lib/components/Confetti.svelte';
	import SlideDeck from '$lib/components/SlideDeck.svelte';
	import { CRAFT_READING_LIST, PAQI_PLATFORMS } from '$lib/links';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let isDark = $state(true);
	let selectedCityIdx = $state(0);
	let skyCleared = $state(false);
	let confettiBurst = $state(0);
	let skyToast = $state<string | null>(null);
	let openedNotes = $state(false);

	// Step 1 state
	let links = $state([
		{ url: '', why: '' },
		{ url: '', why: '' },
		{ url: '', why: '' }
	]);
	let step1Busy = $state(false);
	let step1Feedback = $state<string | null>(null);
	let step1Error = $state<string | null>(null);
	let step1Passed = $state(false);
	let sessionToken = $state<string | null>(null);

	// Step 2 state
	let name = $state('');
	let email = $state('');
	let githubUrl = $state('');
	let lens = $state('geospatial-ml');
	let problem = $state('');
	let solution = $state('');
	let repoRef = $state('');
	let step2Busy = $state(false);
	let step2Error = $state<string | null>(null);
	let step2Done = $state(false);
	let step2DoneMsg = $state('');

	// Step 3 state (unlocked via /?ticket=...)
	let humanAnswer = $state('');
	let whyAirPollution = $state('');
	let cvFile = $state<File | null>(null);
	let step3Busy = $state(false);
	let step3Error = $state<string | null>(null);
	let step3Done = $state(false);

	$effect(() => {
		if (data.step1Unlocked) step1Passed = true;
		if (data.step2Submitted) step2Done = true;
		if (data.ticketContext?.completed) step3Done = true;
	});

	const activeCity = $derived(data.hawanama.cities[selectedCityIdx] ?? data.hawanama.cities[0]);
	const headerPm25 = $derived(skyCleared ? 5.0 : (activeCity?.meanPm25 ?? null));
	const headerAqi = $derived(skyCleared ? 12 : (activeCity?.aqi ?? null));
	const headerBand = $derived(bandForPm25(headerPm25));

	function countWords(text: string): number {
		const t = text.trim();
		return t ? t.split(/\s+/).length : 0;
	}

	const problemWords = $derived(countWords(problem));
	const solutionWords = $derived(countWords(solution));
	const essayWords = $derived(countWords(whyAirPollution));

	function applyTheme(dark: boolean) {
		isDark = dark;
		document.documentElement.classList.toggle('dark', dark);
		const meta = document.querySelector('meta[name="theme-color"]');
		if (meta) meta.setAttribute('content', dark ? '#1b1f27' : '#fafaf7');
		try {
			localStorage.setItem('paqi_help_theme', dark ? 'dark' : 'light');
		} catch {
			// Ignore storage restrictions
		}
	}

	function toggleTheme() {
		applyTheme(!isDark);
	}

	// Easter Egg #1: Clicking the live AQI pill or ASCII haze clears the sky + launches clean-air confetti
	function triggerClearSky() {
		if (skyCleared) {
			skyCleared = false;
			skyToast = null;
			return;
		}
		skyCleared = true;
		confettiBurst += 1;
		skyToast = 'AQI 12 unlocked — clean air over Pakistan. Now help us make it real.';
		fetch('/api/sky', { method: 'POST' }).catch(() => {});
		setTimeout(() => {
			if (skyToast) skyToast = null;
		}, 5500);
	}

	function persistDraft() {
		try {
			localStorage.setItem(
				'paqi_help_draft_v1',
				JSON.stringify({
					links,
					sessionToken,
					step1Passed,
					name,
					email,
					githubUrl,
					lens,
					problem,
					solution,
					repoRef
				})
			);
		} catch {
			// Ignore
		}
	}

	onMount(() => {
		// Restore theme & saved draft
		try {
			const savedTheme = localStorage.getItem('paqi_help_theme');
			if (savedTheme === 'light') applyTheme(false);
			else applyTheme(true);

			const rawDraft = localStorage.getItem('paqi_help_draft_v1');
			if (rawDraft) {
				const d = JSON.parse(rawDraft);
				if (Array.isArray(d.links) && d.links.length === 3) links = d.links;
				if (typeof d.sessionToken === 'string') sessionToken = d.sessionToken;
				if (d.step1Passed) step1Passed = true;
				if (typeof d.name === 'string') name = d.name;
				if (typeof d.email === 'string') email = d.email;
				if (typeof d.githubUrl === 'string') githubUrl = d.githubUrl;
				if (typeof d.lens === 'string') lens = d.lens;
				if (typeof d.problem === 'string') problem = d.problem;
				if (typeof d.solution === 'string') solution = d.solution;
				if (typeof d.repoRef === 'string') repoRef = d.repoRef;
			}
		} catch {
			// Ignore malformed local state
		}

		// Easter Egg #2: DevTools helper window.hawanama.inspect()
		window.hawanama = {
			repo: 'https://github.com/PakAirQuality/help-us',
			clearSky: () => triggerClearSky(),
			inspect: async () => {
				const res = await fetch('/api/inspect', { method: 'POST' });
				const payload = await res.json();
				console.log(
					'%c┌─ PAQI / Hawanama live telemetry & stack receipt ─────────────────',
					'color:#61afef;font-family:monospace;font-weight:bold;'
				);
				if (payload?.telemetry?.cities) {
					console.table(payload.telemetry.cities);
				}
				console.log('%cRepo:', 'color:#98c379;font-family:monospace;', payload.repository);
				console.log('%cRule:', 'color:#e5c07b;font-family:monospace;', payload.philosophy);
				return payload;
			}
		};

		console.info(
			'%c[PAQI / Hawanama]%c Curious how this works? Run %cawait hawanama.inspect()%c or read the source at https://github.com/PakAirQuality/help-us',
			'color:#61afef;font-weight:bold;',
			'color:inherit;',
			'color:#98c379;font-family:monospace;',
			'color:inherit;'
		);

		function onKey(e: KeyboardEvent) {
			const tag = (e.target as HTMLElement | null)?.tagName;
			if (
				tag === 'INPUT' ||
				tag === 'TEXTAREA' ||
				tag === 'SELECT' ||
				(e.target as HTMLElement | null)?.isContentEditable
			) {
				return;
			}
			if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 't' || e.key === 'T')) {
				e.preventDefault();
				toggleTheme();
			}
		}
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	});

	async function submitStep1(e: SubmitEvent) {
		e.preventDefault();
		step1Error = null;
		step1Feedback = null;
		step1Busy = true;
		persistDraft();

		try {
			const res = await fetch('/api/step1', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ links, openedNotes })
			});
			const out = await res.json();
			if (!res.ok) {
				step1Error = out.error || 'Could not evaluate links right now.';
				return;
			}
			step1Feedback = out.feedback_for_candidate;
			if (out.pass) {
				step1Passed = true;
				if (out.session_token) sessionToken = out.session_token;
				persistDraft();
			}
		} catch {
			step1Error = 'Network error while verifying links. Check your connection and retry.';
		} finally {
			step1Busy = false;
		}
	}

	async function submitStep2(e: SubmitEvent) {
		e.preventDefault();
		step2Error = null;
		step2Busy = true;
		persistDraft();

		try {
			const res = await fetch('/api/step2', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					session_token: sessionToken,
					name,
					email,
					github_url: githubUrl,
					lens,
					problem,
					solution,
					repo_ref: repoRef,
					openedNotes
				})
			});
			const out = await res.json();
			if (!res.ok) {
				step2Error = out.error || 'Submission failed.';
				return;
			}
			step2Done = true;
			step2DoneMsg = out.message;
		} catch {
			step2Error = 'Network error submitting Step 2. Your draft is saved locally — please retry.';
		} finally {
			step2Busy = false;
		}
	}

	async function submitStep3(e: SubmitEvent) {
		e.preventDefault();
		if (!data.ticketContext?.ticket) return;
		step3Error = null;

		if (essayWords < 50 || essayWords > 230) {
			step3Error = `Keep your note between 50 and 230 words (target ~200 words; currently ${essayWords}).`;
			return;
		}
		if (!cvFile) {
			step3Error = 'Attach your CV or portfolio summary as a PDF (max 5 MB).';
			return;
		}

		step3Busy = true;
		try {
			const fd = new FormData();
			fd.set('ticket', data.ticketContext.ticket);
			fd.set('human_answer', humanAnswer);
			fd.set('why_air_pollution', whyAirPollution);
			fd.set('cv_file', cvFile);

			const res = await fetch('/api/step3', {
				method: 'POST',
				body: fd
			});
			const out = await res.json();
			if (!res.ok) {
				step3Error = out.error || 'Could not complete Step 3.';
				return;
			}
			step3Done = true;
		} catch {
			step3Error = 'Network error uploading your Step 3 response. Please try again.';
		} finally {
			step3Busy = false;
		}
	}
</script>

<svelte:head>
	<title>help-us | Pakistan Air Quality Initiative (PAQI) · Hawanama</title>
	<meta
		name="description"
		content="Open data, geospatial AI, multispectral satellite remote sensing, atmospheric modelling, and visual science storytelling for cleaner air in Pakistan."
	/>
</svelte:head>

<Confetti trigger={confettiBurst} />

<div class="flex min-h-screen flex-col">
	<!-- Top terminal bar -->
	<header class="border-b px-4 py-3.5" style="border-color: var(--border);">
		<nav class="mx-auto flex max-w-[720px] flex-wrap items-center justify-between gap-3 text-sm">
			<div class="flex flex-wrap items-center gap-2.5">
				<a href="/" class="mono text-sm font-semibold tracking-tight hover:opacity-80">
					pakairquality<span style="color: var(--muted);">/</span><span style="color: var(--accent);">help-us</span>
				</a>

				<button
					type="button"
					onclick={triggerClearSky}
					title="Live PM2.5 reading from Hawanama — click to clear the sky"
					class="mono flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] transition-colors hover:opacity-90"
					style="border-color: var(--border); background: var(--surface);"
				>
					<span
						class="inline-block h-2 w-2 rounded-full {skyCleared ? '' : 'animate-pulse'}"
						style="background-color: {headerBand.color};"
					></span>
					<span>{activeCity?.label ?? 'Lahore'}</span>
					{#if headerAqi !== null}
						<span style="color: {headerBand.textColor};">AQI {headerAqi}</span>
					{/if}
				</button>
			</div>

			<div class="mono flex flex-wrap items-center gap-2.5 text-xs" style="color: var(--muted);">
				<a
					href="https://hawanama.org"
					target="_blank"
					rel="noopener"
					class="transition-colors hover:underline"
				>
					hawanama
				</a>
				<span class="opacity-40">|</span>
				<a
					href="https://emissions.hawanama.org"
					target="_blank"
					rel="noopener"
					class="transition-colors hover:underline"
				>
					emissions
				</a>
				<span class="opacity-40">|</span>
				<a
					href="https://reports.hawanama.org"
					target="_blank"
					rel="noopener"
					class="transition-colors hover:underline"
				>
					reports
				</a>
				<span class="opacity-40">|</span>
				<a
					href="https://github.com/PakAirQuality/help-us"
					target="_blank"
					rel="noopener"
					class="transition-colors hover:underline"
				>
					github
				</a>
				<span class="opacity-40">|</span>
				<button
					type="button"
					onclick={toggleTheme}
					title="Toggle dark/paper mode (T)"
					class="mono cursor-pointer rounded border px-1.5 py-0.5 text-[11px] transition-colors hover:opacity-80"
					style="border-color: var(--border); color: var(--text);"
				>
					{isDark ? 'paper [T]' : 'dark [T]'}
				</button>
			</div>
		</nav>
	</header>

	{#if skyToast}
		<div class="mx-auto mt-3 w-full max-w-[720px] px-4">
			<div
				class="mono flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
				style="border-color: var(--success); background: var(--surface); color: var(--success);"
			>
				<span>● {skyToast}</span>
				<button
					type="button"
					onclick={() => (skyToast = null)}
					class="cursor-pointer opacity-70 hover:opacity-100"
				>
					✕
				</button>
			</div>
		</div>
	{/if}

	<main class="mx-auto w-full max-w-[720px] flex-1 px-4 py-8">
		<!-- Quiet editorial lead -->
		<section class="space-y-3">
			<h1 class="text-2xl font-semibold tracking-tight sm:text-3xl">
				Evidence, models, and stories for cleaner air in Pakistan.
			</h1>
			<p class="text-[15px] leading-relaxed" style="color: var(--muted);">
				Since 2016, the <a href="https://pakairquality.com" target="_blank" rel="noopener" class="underline">Pakistan Air Quality Initiative (PAQI)</a>
				has measured, modelled, and published open data on the air Pakistan breathes. We are looking
				for AI-native engineers, geospatial ML researchers, and visual science storytellers who care
				about craft, verification, and work that resonates across an entire country.
			</p>
		</section>

		<!-- 4-slide khalido.dev-style deck (pure PAQI, Abid, Hawanama & aspiration) -->
		<SlideDeck
			hawanama={data.hawanama}
			bind:selectedCityIdx
			{skyCleared}
			onToggleSky={triggerClearSky}
			onNotesOpened={() => {
				openedNotes = true;
			}}
		/>

		<!-- Frontier section: Geospatial AI, satellite remote sensing, atmospheric modelling & visual storytelling -->
		<section class="mt-10 space-y-4">
			<h2 class="mono text-base font-semibold" style="color: var(--accent);">
				## what we are building next
			</h2>
			<p class="text-sm leading-relaxed" style="color: var(--muted);">
				Our ground-monitoring ingestion is already running. In a country and regional airshed where
				most districts sit far from any physical reference monitor, the real frontier is
				<strong style="color: var(--text);">observing and modelling the ground from orbit, atmospheric physics, and clear visual narrative</strong>:
			</p>

			<div class="space-y-2.5 text-sm">
				<div class="ascii-callout">
					<div class="mono text-xs font-semibold" style="color: var(--accent);">
						→ multispectral &amp; super-resolved satellite vision
					</div>
					<p class="mt-1 text-xs leading-relaxed" style="color: var(--muted);">
						Detecting and attributing brick kilns, industrial boilers, port plumes, crop-residue fires,
						and informal burning across Pakistan using Sentinel-2, Sentinel-5P TROPOMI
						(<code>NO₂</code>, <code>SO₂</code>, <code>CO</code>, <code>CH₄</code>), Landsat thermal,
						and VIIRS imagery.
					</p>
				</div>

				<div class="ascii-callout">
					<div class="mono text-xs font-semibold" style="color: var(--accent);">
						→ near-real-time atmospheric &amp; dispersion modelling
					</div>
					<p class="mt-1 text-xs leading-relaxed" style="color: var(--muted);">
						Running fast physics-informed and neural atmospheric transport, dispersion, and
						boundary-layer inversion models over the Indo-Gangetic Plain—turning source attribution
						from a multi-year offline study into an operational system.
					</p>
				</div>

				<div class="ascii-callout">
					<div class="mono text-xs font-semibold" style="color: var(--accent);">
						→ spatiotemporal ML &amp; receipt-backed scientific agents
					</div>
					<p class="mt-1 text-xs leading-relaxed" style="color: var(--muted);">
						Fusing satellite retrievals, reanalysis meteorology (ERA5 / ECMWF IFS / CAMS), and
						geospatial foundation embeddings into sharper <code>1 km</code>→street-scale exposure maps
						and 72-hour forecasts, paired with auditable interfaces like
						<a href="https://emissions.hawanama.org" target="_blank" rel="noopener" class="underline">PakEmis</a>.
					</p>
				</div>

				<div class="ascii-callout">
					<div class="mono text-xs font-semibold" style="color: var(--accent);">
						→ visual journalism, animation &amp; connecting the dots
					</div>
					<p class="mt-1 text-xs leading-relaxed" style="color: var(--muted);">
						Data alone rarely changes policy unless people can feel and understand it. We also look
						for AI-native designers, interactive cartographers, animators, and science-communication
						writers who turn atmospheric data into unmistakable visual stories.
					</p>
				</div>
			</div>
		</section>

		<!-- How we work & What you get -->
		<section class="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2">
			<div class="space-y-3">
				<h2 class="mono text-base font-semibold" style="color: var(--accent);">
					## how we work
				</h2>
				<ul class="space-y-2.5 text-xs leading-relaxed" style="color: var(--muted);">
					<li>
						<strong style="color: var(--text);">Every number carries a receipt.</strong> Missing days
						stay empty—never clamped or zero-filled. On PakEmis, the frontend computes nothing and
						every figure replays against a SHA-256 receipt.
					</li>
					<li>
						<strong style="color: var(--text);">High-agency agentic workflows.</strong> Writing boilerplate
						got cheap; taste, domain curiosity, and end-to-end verification became the bottleneck.
					</li>
					<li>
						<strong style="color: var(--text);">Zero unverified AI slop.</strong> When doctors,
						journalists, researchers, and courts cite your output, plausible-looking code or prose
						you cannot explain is net-negative.
					</li>
				</ul>
			</div>

			<div class="space-y-3">
				<h2 class="mono text-base font-semibold" style="color: var(--accent);">
					## what you get
				</h2>
				<ul class="space-y-2.5 text-xs leading-relaxed" style="color: var(--muted);">
					<li>
						<strong style="color: var(--text);">National—and regional—resonance.</strong> Work on a
						defining public-health and climate challenge whose outputs reach across Pakistan and the
						South Asian airshed.
					</li>
					<li>
						<strong style="color: var(--text);">Frontier models &amp; compute.</strong> Unfiltered
						access to frontier reasoning, coding, and visual models (Claude Code, Codex, Gemini,
						Google Antigravity) plus Earth Engine and cloud GPU runs.
					</li>
					<li>
						<strong style="color: var(--text);">Direct ownership &amp; open science.</strong> Ship
						live public systems, publish open datasets under CC BY 4.0 / MIT, and co-author
						peer-reviewed research.
					</li>
				</ul>
			</div>
		</section>

		<!-- Progressive 3-Step Funnel (or Step 3 Magic-Link Ticket View) -->
		<section id="apply" class="mt-12 space-y-5 border-t pt-8" style="border-color: var(--border);">
			<div class="flex flex-wrap items-baseline justify-between gap-2">
				<h2 class="mono text-base font-semibold" style="color: var(--accent);">
					## help us
				</h2>
				<a
					href="https://github.com/PakAirQuality/help-us"
					target="_blank"
					rel="noopener"
					class="mono text-[11px] hover:underline"
					style="color: var(--muted);"
				>
					source &amp; rubric: PakAirQuality/help-us ↗
				</a>
			</div>

			{#if data.ticketContext}
				{#if !data.ticketContext.valid}
					<div
						class="mono rounded-lg border p-4 text-xs"
						style="border-color: var(--danger); background: var(--surface); color: var(--danger);"
					>
						This Step 3 magic link is invalid or not yet approved. Check the URL from your email or
						start from <a href="/" class="underline">Step 1</a>.
					</div>
				{:else}
					<!-- Unlocked Step 3 Magic-Link View -->
					<div class="space-y-5">
						<div class="ascii-callout space-y-2 text-xs">
							<div class="mono flex items-center justify-between">
								<span style="color: var(--success);">✓ steps 01 &amp; 02 reviewed by PAQI</span>
								<span class="mono" style="color: var(--muted);">{data.ticketContext.email}</span>
							</div>
							<div style="color: var(--muted);">
								<strong style="color: var(--text);">{data.ticketContext.name}</strong> ·
								<a
									href={data.ticketContext.githubUrl ?? '#'}
									target="_blank"
									rel="noopener"
									class="underline">{data.ticketContext.githubUrl}</a
								>
							</div>
							{#if data.ticketContext.problem}
								<p class="border-t pt-2 leading-relaxed" style="border-color: var(--border); color: var(--muted);">
									<span class="mono" style="color: var(--accent);">your proposal:</span>
									{data.ticketContext.problem}
								</p>
							{/if}
						</div>

						{#if step3Done}
							<div
								class="mono rounded-lg border p-4 text-xs leading-relaxed"
								style="border-color: var(--success); background: var(--surface); color: var(--success);"
							>
								✓ Step 3 complete. Your reply, note, and PDF are in our review queue — Abid and the
								team will follow up directly by email.
							</div>
						{:else}
							<form onsubmit={submitStep3} class="ascii-callout space-y-4">
								<div class="mono text-xs font-semibold" style="color: var(--accent);">
									[03 / 03] follow-up &amp; final note
								</div>

								{#if data.ticketContext.humanQuestion}
									<div
										class="rounded border p-3 text-xs leading-relaxed"
										style="border-color: var(--accent); background: var(--bg);"
									>
										<div class="mono mb-1 font-semibold" style="color: var(--accent);">
											┌─ question from PAQI
										</div>
										<p style="color: var(--text);">{data.ticketContext.humanQuestion}</p>
										<label class="mt-3 block">
											<span class="mono mb-1 block text-[11px]" style="color: var(--muted);">
												your reply
											</span>
											<textarea
												bind:value={humanAnswer}
												rows="3"
												required
												placeholder="Direct, concrete answer..."
												class="terminal-input"
											></textarea>
										</label>
									</div>
								{/if}

								<label class="block">
									<div class="mono mb-1 flex items-center justify-between text-xs">
										<span>why air pollution — and why you? (~200 words)</span>
										<span
											style="color: {essayWords > 230
												? 'var(--danger)'
												: essayWords > 200
													? 'var(--warn)'
													: 'var(--muted)'};"
										>
											{essayWords} / 200 words (230 hard cap)
										</span>
									</div>
									<textarea
										bind:value={whyAirPollution}
										rows="7"
										required
										placeholder="Skip generic preamble ('Air pollution is one of the most pressing challenges...'). Tell us plainly why this problem matters to you and one concrete thing you have built or created end-to-end."
										class="terminal-input"
									></textarea>
								</label>

								<label class="block">
									<span class="mono mb-1 block text-xs">
										cv or portfolio summary (PDF, max 5 MB)
									</span>
									<input
										type="file"
										accept="application/pdf,.pdf"
										required
										onchange={(e) => {
											const target = e.currentTarget as HTMLInputElement;
											cvFile = target.files?.[0] ?? null;
										}}
										class="terminal-input mono text-xs"
									/>
								</label>

								{#if step3Error}
									<div class="mono text-xs" style="color: var(--danger);">✗ {step3Error}</div>
								{/if}

								<button
									type="submit"
									disabled={step3Busy || essayWords > 230}
									class="terminal-btn"
								>
									{step3Busy ? 'uploading & saving...' : 'submit final application →'}
								</button>
							</form>
						{/if}
					</div>
				{/if}
			{:else}
				<p class="text-sm leading-relaxed" style="color: var(--muted);">
					No cover letter or CV first. Show us what you read, pick one real problem on our stack,
					and if there is a fit we will email you a personal follow-up question and the final CV
					link.
				</p>

				<!-- STEP 1 -->
				<div class="ascii-callout space-y-4">
					<div class="flex flex-wrap items-center justify-between gap-2">
						<div class="mono text-xs font-semibold" style="color: var(--accent);">
							[01 / 03] three things worth reading
						</div>
						{#if step1Passed}
							<span class="mono text-xs" style="color: var(--success);">✓ unlocked step 02</span>
						{/if}
					</div>

					<p class="text-xs leading-relaxed" style="color: var(--muted);">
						Share 3 specific papers, essays, repositories, maps, or visual stories our team should
						read—on geospatial/satellite ML, atmospheric science, agentic engineering &amp; evals,
						data journalism, or Pakistan—plus one plain sentence each on why.
					</p>

					<form onsubmit={submitStep1} class="space-y-3">
						{#each links as item, idx}
							<div
								class="grid grid-cols-1 gap-2 rounded border p-2.5 sm:grid-cols-[1fr_1.2fr]"
								style="border-color: var(--border); background: var(--bg);"
							>
								<div>
									<label class="mono mb-1 block text-[10px]" style="color: var(--dim);" for="url-{idx}">
										link 0{idx + 1} (https://...)
									</label>
									<input
										id="url-{idx}"
										type="url"
										required
										bind:value={item.url}
										oninput={persistDraft}
										placeholder="https://..."
										class="terminal-input mono text-xs"
									/>
								</div>
								<div>
									<div class="mono mb-1 flex justify-between text-[10px]" style="color: var(--dim);">
										<label for="why-{idx}">1-sentence why</label>
										<span>{item.why.length}/200</span>
									</div>
									<input
										id="why-{idx}"
										type="text"
										required
										maxlength="200"
										bind:value={item.why}
										oninput={persistDraft}
										placeholder="Why it stood out to you..."
										class="terminal-input text-xs"
									/>
								</div>
							</div>
						{/each}

						{#if step1Error}
							<div class="mono text-xs" style="color: var(--danger);">✗ {step1Error}</div>
						{/if}

						{#if step1Feedback}
							<div
								class="mono rounded border px-3 py-2 text-xs leading-relaxed"
								style="border-color: {step1Passed ? 'var(--success)' : 'var(--warn)'}; color: {step1Passed
									? 'var(--success)'
									: 'var(--warn)'}; background: var(--bg);"
							>
								{step1Passed ? '✓' : '→'} {step1Feedback}
							</div>
						{/if}

						<button type="submit" disabled={step1Busy} class="terminal-btn">
							{step1Busy
								? 'verifying links & evaluating...'
								: step1Passed
									? 're-check links'
									: 'verify & unlock step 02 →'}
						</button>
					</form>
				</div>

				<!-- STEP 2 -->
				{#if step1Passed}
					<div class="ascii-callout space-y-4">
						<div class="flex flex-wrap items-center justify-between gap-2">
							<div class="mono text-xs font-semibold" style="color: var(--accent);">
								[02 / 03] one concrete problem + how you would ship it
							</div>
							{#if step2Done}
								<span class="mono text-xs" style="color: var(--success);">✓ queued for human review</span>
							{/if}
						</div>

						{#if step2Done}
							<div
								class="mono rounded border p-3 text-xs leading-relaxed"
								style="border-color: var(--success); background: var(--bg); color: var(--success);"
							>
								✓ {step2DoneMsg ||
									'Proposal saved. Someone at PAQI reads every Step 2 entry — watch your email for our follow-up question and Step 3 link.'}
							</div>
						{:else}
							<p class="text-xs leading-relaxed" style="color: var(--muted);">
								Explore <a href="https://hawanama.org" target="_blank" rel="noopener" class="underline">hawanama.org</a>,
								<a href="https://emissions.hawanama.org" target="_blank" rel="noopener" class="underline">emissions.hawanama.org</a>,
								<a href="https://reports.hawanama.org" target="_blank" rel="noopener" class="underline">reports.hawanama.org</a>, or
								<a href="https://pakairquality.com" target="_blank" rel="noopener" class="underline">pakairquality.com</a>.
								Propose one specific capability, model, or visual story we should build or sharpen next.
							</p>

							<form onsubmit={submitStep2} class="space-y-3.5">
								<div>
									<label for="lens" class="mono mb-1 block text-xs" style="color: var(--muted);">
										primary craft lens
									</label>
									<select
										id="lens"
										bind:value={lens}
										onchange={persistDraft}
										class="terminal-input mono text-xs"
									>
										<option value="geospatial-ml">
											Geospatial AI, satellite &amp; multispectral ML
										</option>
										<option value="atmospheric-modelling">
											Near-real-time atmospheric &amp; dispersion modelling
										</option>
										<option value="agentic-systems">
											Agentic scientific pipelines, data systems &amp; evals
										</option>
										<option value="visual-storytelling">
											Visual storytelling, animation, cartography &amp; science communication
										</option>
									</select>
								</div>

								<div>
									<div class="mono mb-1 flex justify-between text-xs" style="color: var(--muted);">
										<label for="problem">the problem or opportunity</label>
										<span style="color: {problemWords > 150 ? 'var(--danger)' : 'var(--dim)'};">
											{problemWords} / 150 words
										</span>
									</div>
									<textarea
										id="problem"
										bind:value={problem}
										oninput={persistDraft}
										rows="4"
										required
										placeholder="Be concrete: what specific question, blind spot, model gap, or visual story on Hawanama / PakEmis / PAQI should we tackle?"
										class="terminal-input text-xs"
									></textarea>
								</div>

								<div>
									<div class="mono mb-1 flex justify-between text-xs" style="color: var(--muted);">
										<label for="solution">how you would build &amp; verify it</label>
										<span style="color: {solutionWords > 200 ? 'var(--danger)' : 'var(--dim)'};">
											{solutionWords} / 200 words
										</span>
									</div>
									<textarea
										id="solution"
										bind:value={solution}
										oninput={persistDraft}
										rows="5"
										required
										placeholder="Data/imagery/models/tools you would use, how agents speed up the build, and how you would verify the output is actually right."
										class="terminal-input text-xs"
									></textarea>
								</div>

								<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
									<div>
										<label for="cand-name" class="mono mb-1 block text-xs" style="color: var(--muted);">
											your name
										</label>
										<input
											id="cand-name"
											type="text"
											required
											bind:value={name}
											oninput={persistDraft}
											placeholder="Name"
											class="terminal-input text-xs"
										/>
									</div>
									<div>
										<label for="cand-work" class="mono mb-1 block text-xs" style="color: var(--muted);">
											github or portfolio url
										</label>
										<input
											id="cand-work"
											type="url"
											required
											bind:value={githubUrl}
											oninput={persistDraft}
											placeholder="https://github.com/..."
											class="terminal-input mono text-xs"
										/>
									</div>
									<div>
										<label for="cand-email" class="mono mb-1 block text-xs" style="color: var(--muted);">
											email (for step 03 link)
										</label>
										<input
											id="cand-email"
											type="email"
											required
											bind:value={email}
											oninput={persistDraft}
											placeholder="you@..."
											class="terminal-input mono text-xs"
										/>
									</div>
								</div>

								<div>
									<label for="repo-ref" class="mono mb-1 block text-[11px]" style="color: var(--dim);">
										optional: link to an issue, PR, dataset, or prototype you built while exploring @PakAirQuality
									</label>
									<input
										id="repo-ref"
										type="text"
										bind:value={repoRef}
										oninput={persistDraft}
										placeholder="Optional..."
										class="terminal-input mono text-xs"
									/>
								</div>

								{#if step2Error}
									<div class="mono text-xs" style="color: var(--danger);">✗ {step2Error}</div>
								{/if}

								<button type="submit" disabled={step2Busy} class="terminal-btn">
									{step2Busy ? 'submitting proposal...' : 'send to PAQI for review →'}
								</button>
							</form>
						{/if}
					</div>
				{:else}
					<div
						class="mono rounded-lg border border-dashed px-4 py-3 text-xs"
						style="border-color: var(--border); color: var(--dim);"
					>
						[02 / 03] locked — pass Step 01 above to unlock the problem &amp; proposal prompt.
					</div>
				{/if}

				<!-- STEP 3 preview -->
				<div
					class="mono rounded-lg border border-dashed px-4 py-3 text-xs"
					style="border-color: var(--border); color: var(--dim);"
				>
					[03 / 03] human gate — after reading your Step 02 proposal, we email a signed magic link
					with a personal follow-up question from us, a strict 200-word note, and CV upload.
				</div>
			{/if}
		</section>

		<!-- Verified References & Reading List -->
		<section class="mt-12 space-y-5 border-t pt-8" style="border-color: var(--border);">
			<h2 class="mono text-base font-semibold" style="color: var(--accent);">
				## references &amp; how we think
			</h2>

			<div class="grid grid-cols-1 gap-6 sm:grid-cols-2">
				<div class="space-y-2">
					<h3 class="mono text-xs uppercase" style="color: var(--muted);">
						PAQI platforms &amp; open research
					</h3>
					<ul class="space-y-2 text-xs leading-relaxed">
						{#each PAQI_PLATFORMS as item}
							<li>
								<span class="mono" style="color: var(--accent);">→</span>
								<a
									href={item.url}
									target="_blank"
									rel="noopener"
									class="font-medium underline decoration-dotted underline-offset-4"
								>
									{item.title}
								</a>
								<span style="color: var(--muted);"> — {item.note}</span>
							</li>
						{/each}
					</ul>
				</div>

				<div class="space-y-2">
					<h3 class="mono text-xs uppercase" style="color: var(--muted);">
						agentic craft, verification &amp; taste
					</h3>
					<ul class="space-y-2 text-xs leading-relaxed">
						{#each CRAFT_READING_LIST as item}
							<li>
								<span class="mono" style="color: var(--accent);">→</span>
								{#if item.author}
									<span style="color: var(--muted);">{item.author} — </span>
								{/if}
								<a
									href={item.url}
									target="_blank"
									rel="noopener"
									class="font-medium underline decoration-dotted underline-offset-4"
								>
									{item.title}
								</a>
								<span style="color: var(--muted);"> — {item.note}</span>
							</li>
						{/each}
					</ul>
				</div>
			</div>
		</section>
	</main>

	<footer class="border-t px-4 py-4" style="border-color: var(--border);">
		<div
			class="mono mx-auto flex max-w-[720px] flex-wrap items-center justify-between gap-2 text-xs"
			style="color: var(--dim);"
		>
			<span>Pakistan Air Quality Initiative (PAQI) · data CC BY 4.0 · code MIT</span>
			<a
				href="https://github.com/PakAirQuality/help-us"
				target="_blank"
				rel="noopener"
				class="hover:underline"
			>
				github.com/PakAirQuality/help-us
			</a>
		</div>
	</footer>
</div>
