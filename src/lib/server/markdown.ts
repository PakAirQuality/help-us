import { ADMIRED_ORGS, CRAFT_REFERENCES, PAQI_REFERENCES } from '$lib/links';
import type { HawanamaLiveSnapshot } from './hawanama';

export function renderPageMarkdown(hawanama: HawanamaLiveSnapshot, siteUrl: string): string {
	const cityRows = hawanama.cities
		.map(
			(c) =>
				`| ${c.label} | ${c.meanPm25 !== null ? `${c.meanPm25} µg/m³` : '—'} | ${c.peakPm25 !== null ? `${c.peakPm25} µg/m³` : '—'} | ${c.aqi ?? '—'} | ${c.stationCount} |`
		)
		.join('\n');

	const paqiRefs = PAQI_REFERENCES.map((r) => {
		const extra = r.secondaryUrl ? ` and [${r.secondaryLabel}](${r.secondaryUrl})` : '';
		return `- [${r.title}](${r.url})${extra} — ${r.note}`;
	}).join('\n');

	const craftRefs = CRAFT_REFERENCES.map((r) => {
		const prefix = r.author ? `${r.author} — ` : '';
		const extra = r.secondaryUrl ? ` and [${r.secondaryLabel}](${r.secondaryUrl})` : '';
		return `- ${prefix}[${r.title}](${r.url})${extra} — ${r.note}`;
	}).join('\n');

	const admiredRefs = ADMIRED_ORGS.map((r) => {
		const region = r.region ? ` (${r.region})` : '';
		return `- [${r.title}](${r.url})${region} — ${r.note}`;
	}).join('\n');

	return `# Help us trace Pakistan's air.

> Pakistan Air Quality Initiative (PAQI) / Hawanama
> HTML view: ${siteUrl}/ | Markdown view: ${siteUrl}/index.md | Source: https://github.com/PakAirQuality/help-us

An open technical brief and live call for builders at [PAQI](https://pakairquality.com) and [Hawanama](https://hawanama.org). Writing code got fast, so the real edge shifted to curiosity, physical rigour, and ownership: tracing a number on a map all the way back to a satellite pass or raw packet, fixing it, and telling the story clearly enough that a country acts.

## Live Hawanama Snapshot (${hawanama.live ? 'live API' : 'cached snapshot'} · ${hawanama.fetchedAt})

- Regional monitors active (24h): ${hawanama.activeStations24h ?? '—'}
- Satellite fire detections (24h): ${hawanama.fires24h ?? '—'}

| City | Mean PM2.5 | Peak Station PM2.5 | AQI | Active Stations |
| :--- | :--- | :--- | :--- | :--- |
${cityRows}

## 8-Slide Narrative Summary

1. **Evidence for cleaner air.** — Open air-quality science for Pakistan (2016 to 2026): measure the problem, trace the source.
2. **Solving air pollution solves everything.** — −4.4 years of life lost in Lahore (EPIC AQLI). Air is where every physical system meets: energy, transport, industry, agriculture, and Short-Lived Climate Pollutants (SLCPs), especially black carbon accelerating Hindu Kush-Himalaya glacier melt and methane (CH4).
3. **Measuring what nobody else would publish.** — Open CC BY 4.0 data and MIT code across hawanama.org, emissions.hawanama.org (PakEmis), reports.hawanama.org, and pakairquality.com. London, Los Angeles, and Beijing proved clean air (WHO <= 15 µg/m³) is achievable.
4. **Software is eating the world — exponentially.** — Two shifts at once: AI share approaching 100%, while total software output expands 20–50x past the human baseline.
5. **2-3 people doing the work of dozens.** — Ethan Mollick's observation inside big firms, where legacy politics slows teams down while PAQI ships directly into open public science.
6. **High-value AI means changing the workflow.** — Empirical evidence from Anthropic Research (6:1 agent-to-human hours, 2 in 3 buying AI capacity, non-technical staff jumping 2 to 90 coding-agent sessions/month): skip chatbots and static decks and re-engineer the workflow around sharp tools and deterministic checks.
7. **What real ownership looks like.** — Can someone on your team trace a number on a dashboard all the way back to the source, fix it, understand what the fix means, and update the eval?
8. **Help us trace.** — Talk is cheap. Build something useful. Trace sources & SLCPs from orbit, model the boundary layer, own every number with a receipt, and tell the human story clearly.

## What We Are Building Next

Our ground-monitoring ingestion is already operational. Across 240 million people where most districts sit far from a reference monitor, the next leap comes from remote sensing, SLCP tracking, atmospheric physics, sharp composable tools, and visual storytelling:

- **Multispectral and super-resolved satellite vision:** Mapping brick kilns, industrial boilers, port plumes, crop-residue fires, and informal burning across Pakistan from Sentinel-2, Sentinel-5P TROPOMI (NO2, SO2, CO, CH4), Landsat thermal, and VIIRS imagery.
- **Short-Lived Climate Pollutants (SLCPs):** Tracing black carbon plumes depositing onto Hindu Kush-Himalaya glaciers (accelerating snow and ice melt across the Indus Basin) alongside methane (CH4) emissions from agriculture, waste, and energy.
- **Near-real-time atmospheric and boundary-layer modelling:** Fast physics-informed and neural transport, winter inversion, and dispersion models over the Indo-Gangetic Plain.
- **Visual journalism, animation, and connecting the dots:** AI-native graphic designers, animators, interactive cartographers, and science-communication writers who make atmospheric evidence unmistakable.

## Changing the Workflow

- **High-value AI rewrites the process:** A few sharp, pipeable tools and deterministic checks beat monolithic wrappers and ad-hoc chat.
- **Trace every number to its source:** Every figure carries a replayable receipt ([PakEmis](https://emissions.hawanama.org)), missing days stay empty rather than clamped or zero-filled, and plain physics, SQL, or Python is always allowed to beat [stirring a linear-algebra pile](https://xkcd.com/1838/).
- **Zero unverified AI slop:** When doctors, journalists, researchers, and courts cite your output, plausible-looking work you cannot explain is net-negative.

## What You Get

- **National — and regional — resonance:** Work on a defining public-health, glacier-security, and climate challenge reaching across Pakistan and the South Asian airshed.
- **Frontier models and compute, unfiltered:** Direct access to frontier coding, reasoning, and visual models (Claude Code, Codex, Gemini, Google Antigravity) plus Earth Engine and cloud GPU compute.
- **Real ownership, open science, and flexible format:** Paid full-time roles, research fellowships, or scoped collaborations — remote-friendly across Pakistan and beyond (with roots in Lahore), publishing open datasets under CC BY 4.0 / MIT with zero corporate turf politics.

## How to Apply (All 3 Steps Directly at ${siteUrl}/#apply)

1. **Step 01 — What you read:** Submit 3 specific URLs and one plain sentence each on why (\`POST ${siteUrl}/api/step1\`).
2. **Step 02 — What you'd build (or something sharp you've built):** Open-ended prompt on an idea you would love to explore around air/environmental data — or a project that shows how you build and verify — followed by your primary craft lens (\`POST ${siteUrl}/api/step2\`).
3. **Step 03 — Human in the loop:** Completed directly on the page right after Step 02: your ~200-word note on why air pollution (230-word hard cap), name, GitHub/portfolio/work link, optional LinkedIn URL, email, and CV file (PDF, Markdown, HTML, TXT, DOCX, etc.) (\`POST ${siteUrl}/api/step3\`). A human at PAQI reads every completed dossier directly and can send a personal shortlist follow-up question link (\`/?ticket=<uuid>\`) answered on the same page.

## References & Reading

### PAQI platforms, research & open code
${paqiRefs}

### Workflow, agents & craft
${craftRefs}

## Organisations & Researchers We Admire
${admiredRefs}

---

**Thank you for being here — and for reading this far.**
Clean air for hundreds of millions of people is work worth giving your best craft to. Join us, help us trace what is in our sky, make a real impact — and leave a mark on this world that outlasts us.
`;
}
