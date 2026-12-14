<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { Moon, Sun } from '@lucide/svelte';
	import { bandForPm25 } from '$lib/aqi';
	import ApplicationProgress from '$lib/components/ApplicationProgress.svelte';
	import Confetti from '$lib/components/Confetti.svelte';
	import LinkPreviewCard, { type SocialPreview } from '$lib/components/LinkPreviewCard.svelte';
	import SlideDeck from '$lib/components/SlideDeck.svelte';
	import XkcdPopover from '$lib/components/XkcdPopover.svelte';
	import { ADMIRED_ORGS, CRAFT_REFERENCES, PAQI_REFERENCES } from '$lib/links';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let isDark = $state(true);
	let selectedCityIdx = $state(0);
	let skyCleared = $state(false);
	let confettiBurst = $state(0);
	let skyToast = $state<string | null>(null);

	// Optional curiosity side-quest signals (persisted across reloads)
	let everClearedSky = $state(false);
	let openedNotes = $state(false);
	let foundDeckEgg = $state(false);
	let inspectedDevtools = $state(false);

	// Auto-save status stamp
	let draftSavedLabel = $state<string | null>(null);
	let serverDraftTimer: ReturnType<typeof setTimeout> | null = null;

	// Step 1 state + automatic social card previews
	let links = $state([
		{ url: '', why: '' },
		{ url: '', why: '' },
		{ url: '', why: '' }
	]);
	let linkPreviews = $state<Array<SocialPreview | null>>([null, null, null]);
	let linkPreviewLoading = $state<boolean[]>([false, false, false]);
	const previewTimers: Array<ReturnType<typeof setTimeout> | null> = [null, null, null];
	const previewSeq = [0, 0, 0];

	let step1Busy = $state(false);
	let step1ElapsedMs = $state(0);
	let step1Feedback = $state<string | null>(null);
	let step1Error = $state<string | null>(null);
	let step1Passed = $state(false);
	let editingStep1 = $state(false);
	let sessionToken = $state<string | null>(null);

	// Step 2 state
	let step2SectionEl = $state<HTMLDivElement | null>(null);
	let name = $state('');
	let email = $state('');
	let githubUrl = $state('');
	let lens = $state('geospatial-ml');
	let problem = $state('');
	let solution = $state('');
	let repoRef = $state('');
	let step2Busy = $state(false);
	let step2ElapsedMs = $state(0);
	let step2Error = $state<string | null>(null);
	let step2Done = $state(false);
	let step2DoneMsg = $state('');

	// Step 3 state (human in the loop, unlocked via /?ticket=...)
	let humanAnswer = $state('');
	let whyAirPollution = $state('');
	let cvFile = $state<File | null>(null);
	let step3Busy = $state(false);
	let step3ElapsedMs = $state(0);
	let step3Error = $state<string | null>(null);
	let step3Done = $state(false);

	let activeStopwatch: ReturnType<typeof setInterval> | null = null;

	function startStopwatch(setter: (ms: number) => void) {
		if (activeStopwatch) clearInterval(activeStopwatch);
		const started = performance.now();
		setter(0);
		activeStopwatch = setInterval(() => {
			setter(performance.now() - started);
		}, 100);
	}

	function stopStopwatch() {
		if (activeStopwatch) {
			clearInterval(activeStopwatch);
			activeStopwatch = null;
		}
	}

	function formatElapsed(ms: number): string {
		return `${(ms / 1000).toFixed(1)}s`;
	}

	function progressFillPct(ms: number, scaleSec: number): number {
		return Math.min(96, Math.round(100 * (1 - Math.exp(-ms / 1000 / scaleSec))));
	}

	const step1WaitMessage = $derived.by(() => {
		const sec = step1ElapsedMs / 1000;
		if (sec < 2.2) return 'Checking live URLs & social metadata — usually takes 3–10s, please wait...';
		if (sec < 11) return 'Evaluating your 3 reading picks — usually takes 3–10s, please wait...';
		return 'Still verifying (a slow host or model pass is finishing) — please stay on this tab...';
	});

	const step2WaitMessage = $derived.by(() => {
		const sec = step2ElapsedMs / 1000;
		if (sec < 1.8) return 'Saving your proposal — usually takes 3–8s, please wait...';
		return 'Running technical triage for PAQI review — usually takes 3–8s, please wait...';
	});

	$effect(() => {
		if (data.initialSignals?.inspectedDevtools) inspectedDevtools = true;
		if (data.initialSignals?.clearedSky) everClearedSky = true;
		if (data.initialSignals?.foundDeckEgg) foundDeckEgg = true;
		if (data.step1Unlocked) step1Passed = true;
		if (data.step2Submitted) step2Done = true;
		if (data.ticketContext?.completed) step3Done = true;
	});

	const activeCity = $derived(data.hawanama.cities[selectedCityIdx] ?? data.hawanama.cities[0]);
	const headerPm25 = $derived(skyCleared ? 11.4 : (activeCity?.meanPm25 ?? null));
	const headerAqi = $derived(skyCleared ? 12 : (activeCity?.aqi ?? null));
	const headerBand = $derived(bandForPm25(headerPm25));

	function countWords(text: string): number {
		const t = text.trim();
		return t ? t.split(/\s+/).length : 0;
	}

	function looksFetchableUrl(raw: string): boolean {
		const trimmed = raw.trim();
		if (!trimmed || trimmed.length < 10) return false;
		try {
			const u = new URL(trimmed);
			return (
				(u.protocol === 'https:' || u.protocol === 'http:') &&
				u.hostname.includes('.') &&
				!u.hostname.endsWith('.')
			);
		} catch {
			return false;
		}
	}

	function normalizeCompareUrl(raw: string): string {
		return raw.trim().toLowerCase().replace(/\/+$/, '');
	}

	const problemWords = $derived(countWords(problem));
	const solutionWords = $derived(countWords(solution));
	const essayWords = $derived(countWords(whyAirPollution));
	const validEmail = $derived(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()));
	const validWorkUrl = $derived(looksFetchableUrl(githubUrl));

	// Detect generic AI throat-clearing preamble in Step 3 so candidates edit it into something real
	const hasGenericPreamble = $derived(
		/^\s*(air pollution is one of the most|in today['’]s rapidly|throughout human history|climate change and air pollution are among the most pressing|as a passionate)/i.test(
			whyAirPollution
		)
	);

	// Per-link instant pre-flight feedback
	interface LinkCheck {
		state: 'empty' | 'bad_url' | 'duplicate' | 'unreachable' | 'bare_home' | 'need_why' | 'ready';
		label: string;
		color: string;
		urlOk: boolean;
		whyOk: boolean;
	}

	const linkChecks = $derived.by<LinkCheck[]>(() => {
		const seen = new Map<string, number>();
		links.forEach((l, i) => {
			const norm = normalizeCompareUrl(l.url);
			if (norm && !seen.has(norm)) seen.set(norm, i);
		});

		return links.map((l, idx) => {
			const rawUrl = l.url.trim();
			const whyWords = countWords(l.why);
			const preview = linkPreviews[idx];

			if (!rawUrl && whyWords === 0) {
				return {
					state: 'empty',
					label: `○ pick 0${idx + 1}`,
					color: 'var(--dim)',
					urlOk: false,
					whyOk: false
				};
			}
			if (!looksFetchableUrl(rawUrl)) {
				return {
					state: 'bad_url',
					label: '◐ enter full https://... link',
					color: 'var(--muted)',
					urlOk: false,
					whyOk: whyWords >= 4
				};
			}
			const firstIdx = seen.get(normalizeCompareUrl(rawUrl));
			if (firstIdx !== undefined && firstIdx !== idx) {
				return {
					state: 'duplicate',
					label: `⚠ duplicate of link 0${firstIdx + 1}`,
					color: 'var(--warn)',
					urlOk: false,
					whyOk: whyWords >= 4
				};
			}
			if (preview && preview.url === rawUrl && !preview.reachable) {
				return {
					state: 'unreachable',
					label: '✗ host unreachable',
					color: 'var(--danger)',
					urlOk: false,
					whyOk: whyWords >= 4
				};
			}
			if (preview && preview.url === rawUrl && preview.isBareHomepage) {
				return {
					state: 'bare_home',
					label: '⚠ bare homepage — link a specific piece',
					color: 'var(--warn)',
					urlOk: false,
					whyOk: whyWords >= 4
				};
			}
			if (whyWords < 4) {
				return {
					state: 'need_why',
					label: whyWords === 0 ? '◐ add 1-sentence why' : '◐ add a few more words on why',
					color: 'var(--accent)',
					urlOk: true,
					whyOk: false
				};
			}
			return {
				state: 'ready',
				label: `✓ pick 0${idx + 1} ready`,
				color: 'var(--success)',
				urlOk: true,
				whyOk: true
			};
		});
	});

	const readyPicksCount = $derived(linkChecks.filter((c) => c.state === 'ready').length);

	// Live overall application progress percentage (0% -> 100%) & dynamic next-action prompt
	const step3Unlocked = $derived(Boolean(data.ticketContext?.valid));

	const activeStage = $derived<1 | 2 | 3>(
		step3Unlocked ? 3 : step1Passed ? 2 : 1
	);

	const applicationPct = $derived.by(() => {
		if (step3Done) return 100;

		if (step3Unlocked) {
			let p = 78;
			const needsReply = Boolean(data.ticketContext?.humanQuestion);
			if (!needsReply || countWords(humanAnswer) >= 5) p += 7;
			if (essayWords >= 50 && essayWords <= 230) {
				p += essayWords >= 120 ? 8 : 5;
			} else if (essayWords > 10 && essayWords < 50) {
				p += 3;
			}
			if (cvFile) p += 5;
			return Math.min(98, p);
		}

		if (step2Done) return 75;

		if (step1Passed) {
			let p = 40;
			if (problemWords >= 12 && problemWords <= 150) p += 10;
			else if (problemWords > 0) p += 4;

			if (solutionWords >= 15 && solutionWords <= 200) p += 10;
			else if (solutionWords > 0) p += 4;

			if (name.trim().length >= 2) p += 3;
			if (validWorkUrl) p += 4;
			if (validEmail) p += 3;
			return Math.min(70, p);
		}

		// Stage 1: up to 30% across the 3 URLs + 3 whys before clicking Verify
		let s1 = 0;
		for (const chk of linkChecks) {
			if (chk.urlOk) s1 += 5;
			if (chk.whyOk) s1 += 5;
		}
		return Math.min(30, s1);
	});

	const nextActionHint = $derived.by(() => {
		if (step3Done) {
			return '✓ Application complete (100%) — Abid & the PAQI team will follow up directly by email.';
		}
		if (step3Unlocked) {
			if (data.ticketContext?.humanQuestion && countWords(humanAnswer) < 4) {
				return 'Next: reply to PAQI’s follow-up question below.';
			}
			if (essayWords < 50) {
				return `Next: write your ~200-word note (${essayWords}/200 words).`;
			}
			if (essayWords > 230) {
				return `Trim ${essayWords - 230} words to stay within the 230-word hard cap.`;
			}
			if (!cvFile) {
				return 'Final piece: attach your CV or portfolio summary as a PDF.';
			}
			return '✓ All Step 03 fields ready — submit your final application.';
		}
		if (step2Done) {
			return '✓ Step 02 queued — awaiting PAQI human review & your Step 03 magic link by email.';
		}
		if (step1Passed) {
			if (problemWords < 12) return 'Step 02 unlocked — describe one concrete problem PAQI should tackle.';
			if (problemWords > 150) return `Trim problem statement by ${problemWords - 150} words.`;
			if (solutionWords < 15) return 'Next: outline how you would build and verify it.';
			if (solutionWords > 200) return `Trim approach by ${solutionWords - 200} words.`;
			if (!name.trim() || !validWorkUrl || !validEmail) {
				return 'Almost there — add your name, GitHub/portfolio URL, and email.';
			}
			return '✓ Step 02 ready — send your proposal to PAQI for human review.';
		}
		if (readyPicksCount === 0) {
			return 'Step 01: paste 3 high-signal links + one plain sentence each on why.';
		}
		if (readyPicksCount < 3) {
			return `${readyPicksCount} of 3 reading picks ready — add ${3 - readyPicksCount} more to run the taste check.`;
		}
		return '✓ All 3 picks ready — click verify to unlock Step 02.';
	});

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

	// Easter Egg #1: Clicking the live AQI badge or previewing WHO <= 15 launches confetti
	function triggerClearSky() {
		if (skyCleared) {
			skyCleared = false;
			skyToast = null;
			return;
		}
		skyCleared = true;
		everClearedSky = true;
		confettiBurst += 1;
		skyToast = 'AQI 12 unlocked — clean air over Pakistan. Now help us build toward it.';
		fetch('/api/sky', { method: 'POST' }).catch(() => {});
		persistDraft();
		setTimeout(() => {
			if (skyToast) skyToast = null;
		}, 5500);
	}

	function formatClockNow(): string {
		try {
			return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
		} catch {
			return 'just now';
		}
	}

	function buildDraftPayload() {
		if (data.ticketContext?.valid && data.ticketContext.ticket) {
			return {
				ticket: data.ticketContext.ticket,
				human_answer: humanAnswer,
				why_air_pollution: whyAirPollution
			};
		}
		return {
			session_token: sessionToken,
			links: links.map((l, i) => ({
				url: l.url,
				why: l.why,
				title: linkPreviews[i]?.title ?? null,
				image: linkPreviews[i]?.image ?? null
			})),
			name,
			email,
			github_url: githubUrl,
			lens,
			problem,
			solution,
			repo_ref: repoRef,
			openedNotes
		};
	}

	function syncDraftToServer(immediate = false) {
		if (serverDraftTimer) {
			clearTimeout(serverDraftTimer);
			serverDraftTimer = null;
		}
		const send = () => {
			const payload = JSON.stringify(buildDraftPayload());
			fetch('/api/draft', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: payload,
				keepalive: immediate
			}).catch(() => {});
		};
		if (immediate) {
			send();
		} else {
			serverDraftTimer = setTimeout(send, 1100);
		}
	}

	function clearLocalDraft() {
		links = [
			{ url: '', why: '' },
			{ url: '', why: '' },
			{ url: '', why: '' }
		];
		linkPreviews = [null, null, null];
		step1Feedback = null;
		step1Error = null;
		editingStep1 = false;
		if (!data.step1Unlocked) {
			step1Passed = false;
			sessionToken = null;
		}
		name = '';
		email = '';
		githubUrl = '';
		lens = 'geospatial-ml';
		problem = '';
		solution = '';
		repoRef = '';
		humanAnswer = '';
		whyAirPollution = '';
		draftSavedLabel = null;
		try {
			if (data.ticketContext?.valid && data.ticketContext.ticket) {
				localStorage.removeItem(`paqi_help_step3_${data.ticketContext.ticket}`);
			} else {
				localStorage.removeItem('paqi_help_draft_v2');
				localStorage.removeItem('paqi_help_draft_v1');
			}
		} catch {
			// Ignore
		}
	}

	function persistDraft() {
		if (!step1Passed && links.every((l) => !l.url.trim() && !l.why.trim())) {
			step1Feedback = null;
		}
		try {
			if (data.ticketContext?.valid && data.ticketContext.ticket) {
				localStorage.setItem(
					`paqi_help_step3_${data.ticketContext.ticket}`,
					JSON.stringify({
						humanAnswer,
						whyAirPollution,
						savedAt: Date.now()
					})
				);
			} else {
				localStorage.setItem(
					'paqi_help_draft_v2',
					JSON.stringify({
						links,
						linkPreviews,
						sessionToken,
						step1Passed,
						step1Feedback,
						name,
						email,
						githubUrl,
						lens,
						problem,
						solution,
						repoRef,
						everClearedSky,
						openedNotes,
						foundDeckEgg,
						inspectedDevtools,
						savedAt: Date.now()
					})
				);
			}
			const hasAnyInput =
				links.some((l) => l.url.trim() || l.why.trim()) ||
				Boolean(
					name.trim() ||
						email.trim() ||
						problem.trim() ||
						solution.trim() ||
						humanAnswer.trim() ||
						whyAirPollution.trim()
				);
			if (hasAnyInput) {
				draftSavedLabel = `saved ${formatClockNow()}`;
			}
		} catch {
			// Ignore localStorage quota errors
		}
		syncDraftToServer(false);
	}

	async function fetchLinkPreview(idx: number) {
		const raw = links[idx]?.url?.trim() || '';
		if (!looksFetchableUrl(raw)) {
			if (!raw) {
				linkPreviews[idx] = null;
				linkPreviewLoading[idx] = false;
			}
			return;
		}
		if (linkPreviews[idx]?.url === raw && linkPreviews[idx]?.reachable) {
			return;
		}

		const seq = ++previewSeq[idx];
		linkPreviewLoading[idx] = true;
		try {
			const res = await fetch('/api/preview', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ url: raw })
			});
			if (seq !== previewSeq[idx]) return;
			if (!res.ok) {
				linkPreviewLoading[idx] = false;
				return;
			}
			const out = (await res.json()) as SocialPreview;
			if (seq !== previewSeq[idx]) return;
			linkPreviews[idx] = out;
			persistDraft();
		} catch {
			// Ignore transient preview errors while typing
		} finally {
			if (seq === previewSeq[idx]) {
				linkPreviewLoading[idx] = false;
			}
		}
	}

	function onUrlInput(idx: number) {
		step1Error = null;
		persistDraft();
		if (previewTimers[idx]) clearTimeout(previewTimers[idx]!);
		const raw = links[idx]?.url?.trim() || '';
		if (!raw) {
			linkPreviews[idx] = null;
			linkPreviewLoading[idx] = false;
			return;
		}
		previewTimers[idx] = setTimeout(() => {
			fetchLinkPreview(idx);
		}, 450);
	}

	function onUrlPaste(idx: number) {
		step1Error = null;
		if (previewTimers[idx]) clearTimeout(previewTimers[idx]!);
		setTimeout(() => {
			persistDraft();
			fetchLinkPreview(idx);
		}, 25);
	}

	onMount(() => {
		try {
			const savedTheme = localStorage.getItem('paqi_help_theme');
			if (savedTheme === 'light') applyTheme(false);
			else applyTheme(true);

			if (data.ticketContext?.valid && data.ticketContext.ticket) {
				humanAnswer = data.ticketContext.draftHumanAnswer || '';
				whyAirPollution = data.ticketContext.draftWhyAirPollution || '';
				const rawStep3 = localStorage.getItem(`paqi_help_step3_${data.ticketContext.ticket}`);
				if (rawStep3) {
					const s3 = JSON.parse(rawStep3);
					if (typeof s3.humanAnswer === 'string' && s3.humanAnswer.trim()) {
						humanAnswer = s3.humanAnswer;
					}
					if (typeof s3.whyAirPollution === 'string' && s3.whyAirPollution.trim()) {
						whyAirPollution = s3.whyAirPollution;
					}
					if (humanAnswer.trim() || whyAirPollution.trim()) {
						draftSavedLabel = 'draft restored';
					}
				}
			} else {
				const rawDraft =
					localStorage.getItem('paqi_help_draft_v2') || localStorage.getItem('paqi_help_draft_v1');
				if (rawDraft) {
					const d = JSON.parse(rawDraft);
					if (Array.isArray(d.links) && d.links.length === 3) links = d.links;
					if (Array.isArray(d.linkPreviews) && d.linkPreviews.length === 3) {
						linkPreviews = d.linkPreviews;
					}
					if (typeof d.sessionToken === 'string') sessionToken = d.sessionToken;
					if (d.step1Passed) step1Passed = true;
					const hasAnyLinks = links.some((l) => l.url.trim() || l.why.trim());
					if (typeof d.step1Feedback === 'string' && (hasAnyLinks || d.step1Passed)) {
						step1Feedback = d.step1Feedback;
					}
					if (typeof d.name === 'string') name = d.name;
					if (typeof d.email === 'string') email = d.email;
					if (typeof d.githubUrl === 'string') githubUrl = d.githubUrl;
					if (typeof d.lens === 'string') lens = d.lens;
					if (typeof d.problem === 'string') problem = d.problem;
					if (typeof d.solution === 'string') solution = d.solution;
					if (typeof d.repoRef === 'string') repoRef = d.repoRef;

					if (d.everClearedSky) everClearedSky = true;
					if (d.openedNotes) openedNotes = true;
					if (d.foundDeckEgg) foundDeckEgg = true;
					if (d.inspectedDevtools) inspectedDevtools = true;

					const hasAny =
						hasAnyLinks || Boolean(name || email || problem || solution);
					if (hasAny) draftSavedLabel = 'draft restored';

					for (let i = 0; i < 3; i++) {
						if (looksFetchableUrl(links[i].url) && !linkPreviews[i]) {
							fetchLinkPreview(i);
						}
					}
				}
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
				inspectedDevtools = true;
				persistDraft();
				console.log(
					'%c┌─ PAQI / Hawanama live telemetry & stack receipt ─────────────────',
					'color:#61afef;font-family:monospace;font-weight:bold;'
				);
				if (payload?.telemetry?.cities) {
					console.table(payload.telemetry.cities);
				}
				console.log('%cRepo:', 'color:#98c379;font-family:monospace;', payload.repository);
				console.log('%cMarkdown:', 'color:#98c379;font-family:monospace;', '/index.md');
				console.log('%cRule:', 'color:#e5c07b;font-family:monospace;', payload.philosophy);
				return payload;
			}
		};

		console.info(
			'%c[PAQI / Hawanama]%c Curious how this works? Run %cawait hawanama.inspect()%c or fetch %c/index.md',
			'color:#61afef;font-weight:bold;',
			'color:inherit;',
			'color:#98c379;font-family:monospace;',
			'color:inherit;',
			'color:#e5c07b;font-family:monospace;'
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

		function onVisibilityChange() {
			if (document.visibilityState === 'hidden' && draftSavedLabel) {
				syncDraftToServer(true);
			}
		}

		window.addEventListener('keydown', onKey);
		document.addEventListener('visibilitychange', onVisibilityChange);
		return () => {
			stopStopwatch();
			if (serverDraftTimer) clearTimeout(serverDraftTimer);
			for (const t of previewTimers) {
				if (t) clearTimeout(t);
			}
			window.removeEventListener('keydown', onKey);
			document.removeEventListener('visibilitychange', onVisibilityChange);
		};
	});

	async function submitStep1(e: SubmitEvent) {
		e.preventDefault();
		step1Error = null;
		step1Feedback = null;
		step1Busy = true;
		persistDraft();
		startStopwatch((ms) => {
			step1ElapsedMs = ms;
		});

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
			if (Array.isArray(out.linkStatuses) && out.linkStatuses.length === 3) {
				linkPreviews = out.linkStatuses.map(
					(st: Partial<SocialPreview>, idx: number): SocialPreview => ({
						url: links[idx].url,
						normalizedUrl: st.url || links[idx].url,
						hostname: linkPreviews[idx]?.hostname || '',
						siteName: st.siteName || linkPreviews[idx]?.siteName || '',
						reachable: Boolean(st.reachable),
						botProtected: Boolean(linkPreviews[idx]?.botProtected),
						isBareHomepage: Boolean(linkPreviews[idx]?.isBareHomepage),
						title: st.title ?? linkPreviews[idx]?.title ?? null,
						description: st.description ?? linkPreviews[idx]?.description ?? null,
						image: st.image ?? linkPreviews[idx]?.image ?? null,
						error: st.error ?? null
					})
				);
			}
			step1Feedback = out.feedback_for_candidate;
			if (out.pass) {
				const firstUnlock = !step1Passed;
				step1Passed = true;
				editingStep1 = false;
				if (out.session_token) sessionToken = out.session_token;
				persistDraft();
				if (firstUnlock) {
					await tick();
					step2SectionEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
				}
			} else {
				persistDraft();
			}
		} catch {
			step1Error =
				'Network error while verifying links. Your entries are saved — check your connection and retry.';
		} finally {
			stopStopwatch();
			step1Busy = false;
		}
	}

	async function submitStep2(e: SubmitEvent) {
		e.preventDefault();
		step2Error = null;
		step2Busy = true;
		persistDraft();
		startStopwatch((ms) => {
			step2ElapsedMs = ms;
		});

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
			step2Error = 'Network error submitting Step 2. Your draft is saved — please retry.';
		} finally {
			stopStopwatch();
			step2Busy = false;
		}
	}

	async function submitStep3(e: SubmitEvent) {
		e.preventDefault();
		if (!data.ticketContext?.ticket) return;
		step3Error = null;
		persistDraft();

		if (essayWords < 50 || essayWords > 230) {
			step3Error = `Keep your note between 50 and 230 words (target ~200 words; currently ${essayWords}).`;
			return;
		}
		if (!cvFile) {
			step3Error = 'Attach your CV or portfolio summary as a PDF (max 5 MB).';
			return;
		}

		step3Busy = true;
		startStopwatch((ms) => {
			step3ElapsedMs = ms;
		});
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
			confettiBurst += 1;
		} catch {
			step3Error =
				'Network error uploading your Step 3 response. Your written draft is saved — please try again.';
		} finally {
			stopStopwatch();
			step3Busy = false;
		}
	}
</script>

<svelte:head>
	<title>Help us trace Pakistan's air | PAQI · Hawanama</title>
	<link rel="alternate" type="text/markdown" href="/index.md" title="Markdown version" />
	<meta
		name="description"
		content="Open data, geospatial AI, multispectral satellite remote sensing, SLCP tracking, atmospheric modelling, and visual science storytelling for cleaner air in Pakistan."
	/>
	<meta property="og:title" content="Help us trace Pakistan's air | PAQI · Hawanama" />
	<meta
		property="og:description"
		content="Open technical brief and 3-step call for builders across geospatial AI, satellite remote sensing, SLCPs, atmospheric modelling, and visual science storytelling."
	/>
	<meta property="og:type" content="website" />
	<meta name="twitter:card" content="summary" />
</svelte:head>

<Confetti trigger={confettiBurst} />

<div class="flex min-h-screen flex-col">
	<!-- Exact khalido.dev max-w-4xl header bar -->
	<header class="border-b px-4 py-4" style="border-color: var(--border);">
		<nav class="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 text-sm">
			<div class="flex flex-wrap items-center gap-3">
				<a href="/" class="brand-link text-base font-medium transition-opacity hover:opacity-80">
					pakairquality<span style="color: var(--dim);">/</span><span class="brand-accent"
						>help-us</span
					>
				</a>

				<button
					type="button"
					onclick={triggerClearSky}
					title="Live PM2.5 reading from Hawanama — click to preview WHO clean-air horizon"
					class="flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] transition-colors hover:opacity-90"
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

			<div class="flex flex-wrap items-center gap-3 text-xs" style="color: var(--dim);">
				<a
					href="https://hawanama.org"
					target="_blank"
					rel="noopener"
					class="transition-colors hover:text-[var(--text)]"
				>
					hawanama
				</a>
				<span class="opacity-45">|</span>
				<a
					href="https://emissions.hawanama.org"
					target="_blank"
					rel="noopener"
					class="transition-colors hover:text-[var(--text)]"
				>
					emissions
				</a>
				<span class="opacity-45">|</span>
				<a
					href="https://github.com/PakAirQuality/help-us"
					target="_blank"
					rel="noopener"
					class="transition-colors hover:text-[var(--text)]"
				>
					github
				</a>
				<span class="opacity-45">|</span>
				<a
					href="/index.md"
					title="View raw Markdown version (or curl /llms.txt)"
					class="transition-colors hover:text-[var(--text)]"
				>
					.md
				</a>
				<span class="opacity-45">|</span>
				<button
					type="button"
					onclick={toggleTheme}
					title="Switch light / dark theme (T)"
					class="inline-flex cursor-pointer items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] transition-colors hover:opacity-85"
					style="border-color: var(--border); color: var(--text);"
				>
					{#if isDark}
						<Sun size={12} strokeWidth={2} />
						<span>light</span>
					{:else}
						<Moon size={12} strokeWidth={2} />
						<span>dark</span>
					{/if}
				</button>
			</div>
		</nav>
	</header>

	{#if skyToast}
		<div class="mx-auto mt-3 w-full max-w-4xl px-4">
			<div
				class="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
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

	<!-- Exact khalido.dev max-w-4xl article container with .terminal-prose.blog-prose -->
	<main class="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
		<article class="max-w-none">
			<h1 class="mb-2 text-2xl font-semibold tracking-tight sm:text-3xl">
				Help us trace Pakistan's air.
			</h1>
			<div class="mb-6 flex flex-wrap items-center gap-y-1 text-xs" style="color: var(--dim);">
				<span>Pakistan Air Quality Initiative (PAQI)</span>
				<span class="mx-2 opacity-50">|</span>
				<span>geospatial ai, slcps, atmospheric physics, agents, visual storytelling</span>
			</div>

			<div class="terminal-prose blog-prose">
				<p>
					An open technical brief and live call for builders at
					<a href="https://pakairquality.com" target="_blank" rel="noopener">PAQI</a>
					and
					<a href="https://hawanama.org" target="_blank" rel="noopener">Hawanama</a>. Writing code
					got fast, so the real edge shifted to curiosity, physical rigour, and ownership: tracing a
					number on a map all the way back to a satellite pass or raw packet, fixing it, and telling
					the story clearly enough that a country acts.
				</p>

				<!-- Wide 8-slide khalido.dev presentation deck -->
				<SlideDeck
					hawanama={data.hawanama}
					bind:selectedCityIdx
					{skyCleared}
					{isDark}
					initialFoundDeckEgg={foundDeckEgg}
					onToggleTheme={toggleTheme}
					onToggleSky={triggerClearSky}
					onNotesOpened={() => {
						openedNotes = true;
						persistDraft();
					}}
					onDeckEggFound={() => {
						foundDeckEgg = true;
						fetch('/api/deck-egg', { method: 'POST' }).catch(() => {});
						persistDraft();
					}}
				/>

				<h2>what we are building next</h2>
				<p>
					Our ground-monitoring ingestion is already operational. Across 240 million people where
					most districts sit far from a reference monitor, the next leap comes from remote sensing,
					SLCP tracking, atmospheric boundary-layer physics, sharp composable tools, and visual
					storytelling:
				</p>

				<div class="my-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
					<div class="ascii-callout">
						<div class="text-xs font-semibold" style="color: var(--warn);">
							→ multispectral &amp; super-resolved satellite vision
						</div>
						<p class="mt-1.5 text-xs leading-relaxed" style="color: var(--muted);">
							Mapping brick kilns, industrial boilers, port plumes, crop-residue fires, and informal
							burning across Pakistan from Sentinel-2, Sentinel-5P TROPOMI (<code>NO₂</code>,
							<code>SO₂</code>, <code>CO</code>, <code>CH₄</code>), Landsat thermal, and VIIRS.
						</p>
					</div>

					<div class="ascii-callout">
						<div class="text-xs font-semibold" style="color: var(--warn);">
							→ SLCPs: black carbon &amp; methane
						</div>
						<p class="mt-1.5 text-xs leading-relaxed" style="color: var(--muted);">
							Tracing Short-Lived Climate Pollutants — especially <strong>black carbon</strong>
							depositing onto Hindu Kush-Himalaya glaciers (accelerating Indus Basin melt) and
							<strong>methane</strong> (<code>CH₄</code>) across agriculture, waste, and energy.
						</p>
					</div>

					<div class="ascii-callout">
						<div class="text-xs font-semibold" style="color: var(--warn);">
							→ near-real-time atmospheric &amp; boundary-layer models
						</div>
						<p class="mt-1.5 text-xs leading-relaxed" style="color: var(--muted);">
							Running fast physics-informed and neural transport, winter inversion, and dispersion
							models over the Indo-Gangetic Plain, fused with ERA5 / ECMWF reanalysis into sharper
							<code>1 km</code> to street-scale forecasts.
						</p>
					</div>

					<div class="ascii-callout">
						<div class="text-xs font-semibold" style="color: var(--warn);">
							→ visual journalism, animation &amp; connecting the dots
						</div>
						<p class="mt-1.5 text-xs leading-relaxed" style="color: var(--muted);">
							Evidence only moves policy when people can see and feel it. We equally welcome
							AI-native graphic designers, animators, interactive cartographers, and
							science-communication writers.
						</p>
					</div>
				</div>

				<h2>changing the workflow &amp; what you get</h2>
				<div class="my-4 grid grid-cols-1 gap-6 sm:grid-cols-2">
					<div>
						<h3 style="margin-top: 0;">changing the workflow</h3>
						<ul>
							<li>
								<strong>High-value AI rewrites the process.</strong> A few sharp, pipeable tools and
								deterministic checks beat monolithic wrappers and ad-hoc chat.
							</li>
							<li>
								<strong>Trace every number to its source.</strong> Every figure carries a replayable
								receipt (<a href="https://emissions.hawanama.org" target="_blank" rel="noopener"
									>PakEmis</a
								>), missing days stay empty rather than clamped or zero-filled, and plain physics,
								SQL, or Python is always allowed to beat
								<XkcdPopover />.
							</li>
							<li>
								<strong>Zero unverified AI slop.</strong> When doctors, journalists, researchers,
								and courts cite your output, plausible-looking work you cannot explain is
								net-negative.
							</li>
						</ul>
					</div>

					<div>
						<h3 style="margin-top: 0;">what you get</h3>
						<ul>
							<li>
								<strong>National — and regional — resonance.</strong> Work on a defining
								public-health, glacier-security, and climate problem whose outputs reach across
								Pakistan and the South Asian airshed.
							</li>
							<li>
								<strong>Frontier models and compute, unfiltered.</strong> Direct access to frontier
								coding, reasoning, and visual models (Claude Code, Codex, Gemini, Google
								Antigravity) plus Earth Engine and cloud GPU compute.
							</li>
							<li>
								<strong>Real ownership and open science.</strong> Ship live public systems, publish
								open datasets under CC BY 4.0 / MIT, and co-author research with zero corporate turf
								politics.
							</li>
						</ul>
					</div>
				</div>

				<!-- Progressive 3-Step Funnel -->
				<section id="apply" class="mt-10 border-t pt-6" style="border-color: var(--border);">
					<div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
						<h2 style="margin: 0;">help us — talk is cheap, build something useful</h2>
						<a
							href="https://github.com/PakAirQuality/help-us"
							target="_blank"
							rel="noopener"
							class="text-xs"
						>
							source &amp; rubric: PakAirQuality/help-us ↗
						</a>
					</div>

					<p class="mt-0 mb-4 text-xs leading-relaxed" style="color: var(--muted);">
						No cover letter or CV upfront. Share three specific things worth reading, propose one
						real problem on our stack, and if there is a fit a human at PAQI emails you a personal
						follow-up question and your Step 03 link.
					</p>

					<!-- Sticky Candidate Progress & Curiosity HUD -->
					<ApplicationProgress
						pct={applicationPct}
						{activeStage}
						{step1Passed}
						{step2Done}
						{step3Unlocked}
						{step3Done}
						nextHint={nextActionHint}
						{draftSavedLabel}
						canClearDraft={!step2Done && !step3Done}
						onClearDraft={clearLocalDraft}
						signals={{
							clearedSky: everClearedSky,
							openedNotes,
							foundDeckEgg,
							inspectedDevtools
						}}
					/>

					{#if data.ticketContext}
						{#if !data.ticketContext.valid}
							<div
								class="rounded-lg border p-4 text-xs"
								style="border-color: var(--danger); background: var(--surface); color: var(--danger);"
							>
								This Step 3 magic link is invalid or not yet approved. Check the URL from your email
								or start from <a href="/" class="underline">Step 1</a>.
							</div>
						{:else}
							<div class="space-y-5">
								<div class="ascii-callout space-y-2 text-xs">
									<div class="flex items-center justify-between">
										<span style="color: var(--success);">✓ steps 01 &amp; 02 reviewed by PAQI</span>
										<span style="color: var(--muted);">{data.ticketContext.email}</span>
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
										<p
											class="border-t pt-2 leading-relaxed"
											style="border-color: var(--border); color: var(--muted);"
										>
											<span style="color: var(--accent);">your proposal:</span>
											{data.ticketContext.problem}
										</p>
									{/if}
								</div>

								{#if step3Done}
									<div
										class="rounded-lg border p-4 text-xs leading-relaxed"
										style="border-color: var(--success); background: var(--surface); color: var(--success);"
									>
										✓ Step 3 (human in the loop) complete — 100%. Your reply, note, and PDF are in
										our candidate pool, and Abid and the team will follow up directly by email.
									</div>
								{:else}
									<form onsubmit={submitStep3} class="ascii-callout space-y-4">
										<div class="flex flex-wrap items-center justify-between gap-2">
											<div class="text-xs font-semibold" style="color: var(--warn);">
												[03 / 03] human in the loop
											</div>
											<span class="text-[11px]" style="color: var(--dim);">
												final step · ~200 words + PDF
											</span>
										</div>

										{#if data.ticketContext.humanQuestion}
											<div
												class="rounded border p-3 text-xs leading-relaxed"
												style="border-color: var(--accent); background: var(--bg);"
											>
												<div class="mb-1 font-semibold" style="color: var(--accent);">
													┌─ question from PAQI
												</div>
												<p style="color: var(--text);">{data.ticketContext.humanQuestion}</p>
												<label class="mt-3 block">
													<span class="mb-1 flex items-center justify-between text-[11px]" style="color: var(--muted);">
														<span>your reply</span>
														{#if countWords(humanAnswer) >= 5}
															<span style="color: var(--success);">✓ reply ready</span>
														{/if}
													</span>
													<textarea
														bind:value={humanAnswer}
														oninput={persistDraft}
														rows="3"
														required
														placeholder="Direct, concrete answer..."
														class="terminal-input"
													></textarea>
												</label>
											</div>
										{/if}

										<div>
											<label class="block" for="why-air">
												<span class="mb-1 flex items-center justify-between text-xs">
													<span>why air pollution, and why you? (~200 words)</span>
													<span
														class="tabular-nums"
														style="color: {essayWords > 230
															? 'var(--danger)'
															: essayWords >= 140
																? 'var(--success)'
																: essayWords >= 50
																	? 'var(--accent)'
																	: 'var(--muted)'};"
													>
														{essayWords} / 200 words (230 cap)
													</span>
												</span>
												<textarea
													id="why-air"
													bind:value={whyAirPollution}
													oninput={persistDraft}
													rows="7"
													required
													placeholder="Skip generic preamble ('Air pollution is one of the most pressing challenges...'). Tell us plainly why this problem matters to you and one concrete thing you have built or created end-to-end."
													class="terminal-input"
												></textarea>
											</label>

											<!-- Word-budget gauge -->
											<div class="mt-1.5 h-1 w-full overflow-hidden rounded" style="background: var(--surface-2);">
												<div
													class="h-full transition-[width] duration-200"
													style="width: {Math.min(100, Math.round((essayWords / 200) * 100))}%; background: {essayWords > 230
														? 'var(--danger)'
														: essayWords >= 140
															? 'var(--success)'
															: 'var(--accent)'};"
												></div>
											</div>

											{#if hasGenericPreamble}
												<div class="mt-1.5 text-[11px]" style="color: var(--warn);">
													→ tip: skip generic AI preamble — start directly with a real place, moment, or system you built.
												</div>
											{/if}
										</div>

										<label class="block">
											<span class="mb-1 flex items-center justify-between text-xs">
												<span>cv or portfolio summary (PDF, max 5 MB)</span>
												{#if cvFile}
													<span style="color: var(--success);">
														✓ {cvFile.name} ({Math.max(1, Math.round(cvFile.size / 1024))} KB)
													</span>
												{/if}
											</span>
											<input
												type="file"
												accept="application/pdf,.pdf"
												required
												onchange={(e) => {
													const target = e.currentTarget as HTMLInputElement;
													cvFile = target.files?.[0] ?? null;
												}}
												class="terminal-input text-xs"
											/>
										</label>

										{#if step3Error}
											<div class="text-xs" style="color: var(--danger);">✗ {step3Error}</div>
										{/if}

										{#if step3Busy}
											<div
												class="space-y-2 rounded border p-3 text-xs"
												style="border-color: var(--accent); background: var(--bg);"
											>
												<div class="flex items-center justify-between gap-2">
													<span style="color: var(--text);">
														Verifying PDF &amp; saving final application — please wait...
													</span>
													<span class="tabular-nums font-semibold" style="color: var(--accent);">
														⏱ {formatElapsed(step3ElapsedMs)}
													</span>
												</div>
												<div
													class="h-1 w-full overflow-hidden rounded"
													style="background: var(--surface-2);"
												>
													<div
														class="h-full transition-[width] duration-150"
														style="width: {progressFillPct(step3ElapsedMs, 3)}%; background: var(--accent);"
													></div>
												</div>
											</div>
										{/if}

										<button
											type="submit"
											disabled={step3Busy || essayWords > 230}
											class="terminal-btn"
										>
											{step3Busy
												? `uploading (${formatElapsed(step3ElapsedMs)})...`
												: 'submit final application →'}
										</button>
									</form>
								{/if}
							</div>
						{/if}
					{:else}
						<div class="space-y-4">
							<!-- STEP 1: Collapses into a clean verified receipt once passed (with [edit picks] toggle) -->
							{#if step1Passed && !editingStep1}
								<div
									class="ascii-callout space-y-2.5 text-xs"
									style="border-color: var(--success);"
								>
									<div class="flex flex-wrap items-center justify-between gap-2">
										<span class="font-semibold" style="color: var(--success);">
											✓ [01 / 03] taste check passed · 3 reading picks verified
										</span>
										{#if !step2Done}
											<button
												type="button"
												onclick={() => (editingStep1 = true)}
												class="cursor-pointer underline decoration-dotted underline-offset-4"
												style="color: var(--accent);"
											>
												edit picks
											</button>
										{/if}
									</div>

									{#if links.some((l) => l.url)}
										<div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
											{#each links as l, i}
												{#if l.url}
													<a
														href={l.url}
														target="_blank"
														rel="noopener"
														class="flex items-center gap-2 rounded border px-2.5 py-1.5 no-underline transition-colors hover:border-[var(--accent)]"
														style="border-color: var(--border); background: var(--bg); text-decoration: none;"
													>
														{#if linkPreviews[i]?.image}
															<img
																src={linkPreviews[i]?.image}
																alt=""
																loading="lazy"
																referrerpolicy="no-referrer"
																class="h-6 w-10 shrink-0 rounded object-cover"
															/>
														{:else}
															<span style="color: var(--success);">✓</span>
														{/if}
														<span class="truncate text-[11px]" style="color: var(--heading);">
															{linkPreviews[i]?.title || l.url}
														</span>
													</a>
												{/if}
											{/each}
										</div>
									{/if}

									{#if step1Feedback}
										<div class="text-[11px]" style="color: var(--muted);">
											{step1Feedback}
										</div>
									{/if}
								</div>
							{:else}
								<div class="ascii-callout space-y-4">
									<div class="flex flex-wrap items-center justify-between gap-2">
										<div class="text-xs font-semibold" style="color: var(--warn);">
											[01 / 03] three things worth reading
										</div>
										<div class="flex items-center gap-2.5 text-xs">
											<span
												class="tabular-nums font-medium"
												style="color: {readyPicksCount === 3 ? 'var(--success)' : 'var(--muted)'};"
											>
												{readyPicksCount === 3 ? '✓ ' : ''}{readyPicksCount} / 3 picks ready
											</span>
											{#if step1Passed}
												<button
													type="button"
													onclick={() => (editingStep1 = false)}
													class="cursor-pointer underline"
													style="color: var(--accent);"
												>
													collapse ↑
												</button>
											{/if}
										</div>
									</div>

									<p class="text-xs leading-relaxed" style="color: var(--muted); margin: 0;">
										Paste 3 specific papers, essays, repositories, tools, or visual stories our team
										should read (geospatial or satellite ML, SLCPs and atmospheric physics, agentic
										engineering and evals, visual data journalism, or Pakistan) plus one plain
										sentence each on why.
									</p>

									<form onsubmit={submitStep1} class="space-y-3">
										{#each links as item, idx}
											{@const chk = linkChecks[idx]}
											<div
												class="rounded border p-2.5 transition-colors"
												style="border-color: {chk.state === 'ready'
													? 'color-mix(in srgb, var(--success) 55%, var(--border))'
													: chk.state === 'duplicate' || chk.state === 'bare_home'
														? 'var(--warn)'
														: chk.state === 'unreachable'
															? 'var(--danger)'
															: 'var(--border)'}; background: var(--bg);"
											>
												<div class="mb-1.5 flex items-center justify-between gap-2 text-[10px]">
													<label for="url-{idx}" style="color: var(--dim);">
														link 0{idx + 1} (https://...) &amp; 1-sentence why
													</label>
													<div class="flex items-center gap-2">
														{#if item.why.length > 0}
															<span class="tabular-nums" style="color: var(--dim);">
																{item.why.length}/200
															</span>
														{/if}
														<span class="font-medium" style="color: {chk.color};">{chk.label}</span>
													</div>
												</div>

												<div class="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.2fr]">
													<div>
														<input
															id="url-{idx}"
															type="url"
															required
															bind:value={item.url}
															oninput={() => onUrlInput(idx)}
															onpaste={() => onUrlPaste(idx)}
															onblur={() => fetchLinkPreview(idx)}
															placeholder="https://..."
															class="terminal-input text-xs"
														/>
													</div>
													<div>
														<input
															id="why-{idx}"
															type="text"
															required
															maxlength="200"
															aria-label="1-sentence why for link 0{idx + 1}"
															bind:value={item.why}
															oninput={persistDraft}
															placeholder="1-sentence why it stood out to you..."
															class="terminal-input text-xs"
														/>
													</div>
												</div>

												<LinkPreviewCard
													preview={linkPreviews[idx]}
													loading={linkPreviewLoading[idx]}
												/>
											</div>
										{/each}

										{#if step1Error}
											<div class="text-xs" style="color: var(--danger);">✗ {step1Error}</div>
										{/if}

										{#if step1Feedback}
											<div
												class="rounded border px-3 py-2 text-xs leading-relaxed"
												style="border-color: {step1Passed
													? 'var(--success)'
													: 'var(--warn)'}; color: {step1Passed
													? 'var(--success)'
													: 'var(--warn)'}; background: var(--bg);"
											>
												{step1Passed ? '✓' : '→'} {step1Feedback}
											</div>
										{/if}

										{#if step1Busy}
											<div
												class="space-y-2 rounded border p-3 text-xs"
												style="border-color: var(--accent); background: var(--bg);"
												role="status"
												aria-live="polite"
											>
												<div class="flex flex-wrap items-center justify-between gap-2">
													<span style="color: var(--text);">{step1WaitMessage}</span>
													<span class="tabular-nums font-semibold" style="color: var(--accent);">
														⏱ {formatElapsed(step1ElapsedMs)}
													</span>
												</div>
												<div
													class="h-1 w-full overflow-hidden rounded"
													style="background: var(--surface-2);"
												>
													<div
														class="h-full transition-[width] duration-150"
														style="width: {progressFillPct(step1ElapsedMs, 5.5)}%; background: var(--accent);"
													></div>
												</div>
											</div>
										{/if}

										<button type="submit" disabled={step1Busy} class="terminal-btn">
											{step1Busy
												? `verifying (${formatElapsed(step1ElapsedMs)})...`
												: step1Passed
													? 're-check picks'
													: 'verify & unlock step 02 →'}
										</button>
									</form>
								</div>
							{/if}

							<!-- STEP 2 -->
							{#if step1Passed}
								<div id="step-02" bind:this={step2SectionEl} class="ascii-callout space-y-4">
									<div class="flex flex-wrap items-center justify-between gap-2">
										<div class="text-xs font-semibold" style="color: var(--warn);">
											[02 / 03] one concrete problem + how you would ship &amp; verify it
										</div>
										{#if step2Done}
											<span class="text-xs" style="color: var(--success);"
												>✓ queued for human review (75%)</span
											>
										{:else}
											<span class="text-[11px]" style="color: var(--accent);"
												>unlocked · stage 02</span
											>
										{/if}
									</div>

									{#if step2Done}
										<div
											class="space-y-2 rounded border p-3.5 text-xs leading-relaxed"
											style="border-color: var(--success); background: var(--bg);"
										>
											<div class="font-semibold" style="color: var(--success);">
												✓ {step2DoneMsg ||
													'Proposal saved. Someone on the PAQI team reads every Step 2 entry directly.'}
											</div>
											{#if email}
												<div style="color: var(--muted);">
													Next: watch <strong style="color: var(--text);">{email}</strong> for a
													personal follow-up question from PAQI and your private Step 03 link.
												</div>
											{/if}
										</div>
									{:else}
										<p class="text-xs leading-relaxed" style="color: var(--muted); margin: 0;">
											Explore
											<a href="https://hawanama.org" target="_blank" rel="noopener">hawanama.org</a
											>,
											<a href="https://emissions.hawanama.org" target="_blank" rel="noopener"
												>emissions.hawanama.org</a
											>,
											<a href="https://reports.hawanama.org" target="_blank" rel="noopener"
												>reports.hawanama.org</a
											>, or
											<a href="https://pakairquality.com" target="_blank" rel="noopener"
												>pakairquality.com</a
											>. Propose one specific capability, satellite or SLCP model, tool, or visual
											story we should build next.
										</p>

										<form onsubmit={submitStep2} class="space-y-3.5">
											<div>
												<label for="lens" class="mb-1 block text-xs" style="color: var(--muted);">
													primary craft lens
												</label>
												<select
													id="lens"
													bind:value={lens}
													onchange={persistDraft}
													class="terminal-input text-xs"
												>
													<option value="geospatial-ml">
														Geospatial AI, satellite &amp; multispectral ML
													</option>
													<option value="atmospheric-modelling">
														Near-real-time atmospheric, SLCP &amp; dispersion modelling
													</option>
													<option value="agentic-systems">
														Agentic scientific pipelines, composable tools &amp; evals
													</option>
													<option value="visual-storytelling">
														Visual storytelling, animation, cartography &amp; science communication
													</option>
												</select>
											</div>

											<div>
												<div
													class="mb-1 flex justify-between text-xs"
													style="color: var(--muted);"
												>
													<label for="problem">the problem or opportunity</label>
													<span
														class="tabular-nums"
														style="color: {problemWords > 150
															? 'var(--danger)'
															: problemWords >= 12
																? 'var(--success)'
																: 'var(--dim)'};"
													>
														{problemWords >= 12 && problemWords <= 150 ? '✓ ' : ''}{problemWords} / 150 words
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
												<div class="mt-1 h-1 w-full overflow-hidden rounded" style="background: var(--surface-2);">
													<div
														class="h-full transition-[width] duration-200"
														style="width: {Math.min(100, Math.round((problemWords / 150) * 100))}%; background: {problemWords > 150
															? 'var(--danger)'
															: problemWords >= 12
																? 'var(--success)'
																: 'var(--accent)'};"
													></div>
												</div>
											</div>

											<div>
												<div
													class="mb-1 flex justify-between text-xs"
													style="color: var(--muted);"
												>
													<label for="solution">how you would build &amp; verify it</label>
													<span
														class="tabular-nums"
														style="color: {solutionWords > 200
															? 'var(--danger)'
															: solutionWords >= 15
																? 'var(--success)'
																: 'var(--dim)'};"
													>
														{solutionWords >= 15 && solutionWords <= 200 ? '✓ ' : ''}{solutionWords} / 200 words
													</span>
												</div>
												<textarea
													id="solution"
													bind:value={solution}
													oninput={persistDraft}
													rows="5"
													required
													placeholder="Imagery, reanalysis, or tools you would use, how changing the workflow with agents speeds it up, and how you would verify the numbers or narrative."
													class="terminal-input text-xs"
												></textarea>
												<div class="mt-1 h-1 w-full overflow-hidden rounded" style="background: var(--surface-2);">
													<div
														class="h-full transition-[width] duration-200"
														style="width: {Math.min(100, Math.round((solutionWords / 200) * 100))}%; background: {solutionWords > 200
															? 'var(--danger)'
															: solutionWords >= 15
																? 'var(--success)'
																: 'var(--accent)'};"
													></div>
												</div>
											</div>

											<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
												<div>
													<label
														for="cand-name"
														class="mb-1 flex justify-between text-xs"
														style="color: var(--muted);"
													>
														<span>your name</span>
														{#if name.trim().length >= 2}
															<span style="color: var(--success);">✓</span>
														{/if}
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
													<label
														for="cand-work"
														class="mb-1 flex justify-between text-xs"
														style="color: var(--muted);"
													>
														<span>github or portfolio url</span>
														{#if validWorkUrl}
															<span style="color: var(--success);">✓</span>
														{/if}
													</label>
													<input
														id="cand-work"
														type="url"
														required
														bind:value={githubUrl}
														oninput={persistDraft}
														placeholder="https://github.com/..."
														class="terminal-input text-xs"
													/>
												</div>
												<div>
													<label
														for="cand-email"
														class="mb-1 flex justify-between text-xs"
														style="color: var(--muted);"
													>
														<span>email (for step 03 link)</span>
														{#if validEmail}
															<span style="color: var(--success);">✓</span>
														{/if}
													</label>
													<input
														id="cand-email"
														type="email"
														required
														bind:value={email}
														oninput={persistDraft}
														placeholder="you@..."
														class="terminal-input text-xs"
													/>
												</div>
											</div>

											<div>
												<label
													for="repo-ref"
													class="mb-1 block text-[11px]"
													style="color: var(--dim);"
												>
													optional: link to a prototype, notebook, visual sketch, or issue/PR on
													@PakAirQuality
												</label>
												<input
													id="repo-ref"
													type="text"
													bind:value={repoRef}
													oninput={persistDraft}
													placeholder="Optional..."
													class="terminal-input text-xs"
												/>
											</div>

											{#if step2Error}
												<div class="text-xs" style="color: var(--danger);">✗ {step2Error}</div>
											{/if}

											{#if step2Busy}
												<div
													class="space-y-2 rounded border p-3 text-xs"
													style="border-color: var(--accent); background: var(--bg);"
													role="status"
													aria-live="polite"
												>
													<div class="flex flex-wrap items-center justify-between gap-2">
														<span style="color: var(--text);">{step2WaitMessage}</span>
														<span class="tabular-nums font-semibold" style="color: var(--accent);">
															⏱ {formatElapsed(step2ElapsedMs)}
														</span>
													</div>
													<div
														class="h-1 w-full overflow-hidden rounded"
														style="background: var(--surface-2);"
													>
														<div
															class="h-full transition-[width] duration-150"
															style="width: {progressFillPct(step2ElapsedMs, 5)}%; background: var(--accent);"
														></div>
													</div>
												</div>
											{/if}

											<button
												type="submit"
												disabled={step2Busy || problemWords > 165 || solutionWords > 220}
												class="terminal-btn"
											>
												{step2Busy
													? `submitting (${formatElapsed(step2ElapsedMs)})...`
													: 'send to PAQI for review →'}
											</button>
										</form>
									{/if}
								</div>
							{:else}
								<div
									class="rounded-lg border border-dashed px-4 py-3 text-xs"
									style="border-color: var(--border); color: var(--dim);"
								>
									[02 / 03] locked — pass Step 01 above to unlock the problem &amp; proposal prompt.
								</div>
							{/if}

							<!-- STEP 3: Human in the loop -->
							<div
								class="rounded-lg border border-dashed px-4 py-3 text-xs"
								style="border-color: {step2Done ? 'var(--accent)' : 'var(--border)'}; color: {step2Done
									? 'var(--muted)'
									: 'var(--dim)'};"
							>
								[03 / 03] human in the loop — {step2Done
									? 'your proposal is in PAQI’s review queue; once approved, your email magic link unlocks this final step.'
									: 'after reading your Step 02 proposal, a human at PAQI emails a signed magic link with a personal follow-up question, a strict 200-word note, and CV upload.'}
							</div>
						</div>
					{/if}
				</section>

				<!-- References & Reading -->
				<section class="mt-10 border-t pt-6" style="border-color: var(--border);">
					<h2 style="margin-top: 0;">references &amp; reading</h2>

					<div class="grid grid-cols-1 gap-6 sm:grid-cols-2">
						<div>
							<h3 style="margin-top: 0;">PAQI platforms, research &amp; open code</h3>
							<ul>
								{#each PAQI_REFERENCES as item}
									<li class="text-xs leading-relaxed">
										<a href={item.url} target="_blank" rel="noopener">{item.title}</a>{#if item.secondaryUrl}
											{' '}and
											<a href={item.secondaryUrl} target="_blank" rel="noopener"
												>{item.secondaryLabel}</a
											>
										{/if}
										<span style="color: var(--muted);"> — {item.note}</span>
									</li>
								{/each}
							</ul>
						</div>

						<div>
							<h3 style="margin-top: 0;">workflow, agents &amp; craft</h3>
							<ul>
								{#each CRAFT_REFERENCES as item}
									<li class="text-xs leading-relaxed">
										{#if item.author}
											<span style="color: var(--muted);">{item.author} — </span>
										{/if}
										<a href={item.url} target="_blank" rel="noopener">{item.title}</a>{#if item.secondaryUrl}
											{' '}and
											<a href={item.secondaryUrl} target="_blank" rel="noopener"
												>{item.secondaryLabel}</a
											>
										{/if}
										<span style="color: var(--muted);"> — {item.note}</span>
									</li>
								{/each}
							</ul>
						</div>
					</div>
				</section>

				<!-- Dedicated separate section: Organisations & researchers we admire -->
				<section class="mt-8 border-t pt-6" style="border-color: var(--border);">
					<h2 style="margin-top: 0;">organisations &amp; researchers we admire</h2>
					<p class="text-xs leading-relaxed" style="color: var(--muted);">
						Teams and analysts building honest environmental data, remote-sensing accountability,
						and public science across the world:
					</p>

					<ul class="columns-1 gap-x-10 sm:columns-2">
						{#each ADMIRED_ORGS as org}
							<li class="break-inside-avoid text-xs leading-relaxed">
								<a href={org.url} target="_blank" rel="noopener">{org.title}</a>{#if org.region}
									{' '}<span style="color: var(--dim);">({org.region})</span>
								{/if}
								<span style="color: var(--muted);"> — {org.note}</span>
							</li>
						{/each}
					</ul>
				</section>
			</div>
		</article>
	</main>

	<footer class="border-t px-4 py-3.5" style="border-color: var(--border);">
		<div
			class="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 text-xs"
			style="color: var(--dim);"
		>
			<span>Pakistan Air Quality Initiative (PAQI) · data CC BY 4.0 · code MIT</span>
			<div class="flex items-center gap-3">
				<a href="/index.md" class="hover:text-[var(--text)]">index.md</a>
				<span class="opacity-40">|</span>
				<a
					href="https://github.com/PakAirQuality/help-us"
					target="_blank"
					rel="noopener"
					class="hover:text-[var(--text)]"
				>
					github.com/PakAirQuality/help-us
				</a>
			</div>
		</div>
	</footer>
</div>
