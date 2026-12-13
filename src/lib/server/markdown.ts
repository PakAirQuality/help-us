import { AIR_QUALITY_REFERENCES, CRAFT_REFERENCES } from '$lib/links';
import type { HawanamaLiveSnapshot } from './hawanama';

export function renderPageMarkdown(hawanama: HawanamaLiveSnapshot, siteUrl: string): string {
	const cityRows = hawanama.cities
		.map(
			(c) =>
				`| ${c.label} | ${c.meanPm25 !== null ? `${c.meanPm25} µg/m³` : '—'} | ${c.peakPm25 !== null ? `${c.peakPm25} µg/m³` : '—'} | ${c.aqi ?? '—'} | ${c.stationCount} |`
		)
		.join('\n');

	const aqRefs = AIR_QUALITY_REFERENCES.map((r) => {
		const extra = r.secondaryUrl ? ` (also [${r.secondaryLabel}](${r.secondaryUrl}))` : '';
		return `- [${r.title}](${r.url})${extra} — ${r.note}`;
	}).join('\n');

	const craftRefs = CRAFT_REFERENCES.map((r) => {
		const prefix = r.author ? `${r.author} — ` : '';
		return `- ${prefix}[${r.title}](${r.url}) — ${r.note}`;
	}).join('\n');

	return `# Help us trace Pakistan's air.

> Pakistan Air Quality Initiative (PAQI) / Hawanama
> HTML view: ${siteUrl}/ | Markdown view: ${siteUrl}/index.md | Source: https://github.com/PakAirQuality/help-us

An open technical brief and live call for builders at [PAQI](https://pakairquality.com) and [Hawanama](https://hawanama.org). Writing code got fast, so the real edge flipped to curiosity, physical rigour, and ownership: tracing a number on a map all the way back to a satellite pass or raw packet, fixing it, and telling the story clearly enough that a country acts.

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
6. **High-value AI means changing the workflow.** — Empirical evidence from Anthropic Research (6:1 agent-to-human hours, 2 in 3 buying AI capacity, non-technical staff jumping 2 to 90 coding-agent sessions/month), paired with Khalid Omar's You can build this yourself and kotools (sharp CLI tools + receipts).
7. **What real ownership looks like.** — Can someone on your team trace a number on a dashboard all the way back to the source, fix it, understand what the fix means, and update the eval?
8. **Help us trace.** — Talk is cheap. Build something useful. Trace sources & SLCPs from orbit, model the boundary layer, own every number with a receipt, and tell the human story clearly.

## What We Are Building Next

Our ground-monitoring ingestion is already operational. The next leap comes from remote sensing, atmospheric physics, SLCP tracking, sharp composable tools, and visual storytelling:

- **Multispectral and super-resolved satellite vision:** Mapping brick kilns, industrial boilers, port plumes, crop-residue fires, and informal burning across Pakistan from Sentinel-2, Sentinel-5P TROPOMI (NO2, SO2, CO, CH4), Landsat thermal, and VIIRS imagery.
- **Short-Lived Climate Pollutants (SLCPs):** Tracing black carbon plumes depositing onto Hindu Kush-Himalaya glaciers (accelerating snow and ice melt across the Indus Basin) alongside methane (CH4) emissions from agriculture, waste, and energy.
- **Near-real-time atmospheric and boundary-layer modelling:** Fast physics-informed and neural transport, dispersion, and winter inversion models over the Indo-Gangetic Plain.
- **Visual journalism, animation, and connecting the dots:** AI-native graphic designers, animators, interactive cartographers, and science-communication writers who make atmospheric evidence unmistakable.

## Changing the Workflow (You can build this yourself + kotools)

- **Re-engineer the workflow around real problems:** Following Khalid Omar's [You can build this yourself](https://khalido.dev/blog/you-can-build-this-yourself), chatbots and static dashboards do not move the needle — we wire frontier agents directly into live satellite imagery, telemetry, and automated checks.
- **A few sharp tools with receipts beat one vast platform:** Following [kotools](https://kotools.khalido.dev/), we build small, composable CLI tools and pipelines where deterministic code handles the numbers and every figure carries a replayable receipt (PakEmis).
- **Own every line, and let plain code win:** Start with one clean loop (tools, docs, checks), trace every reading back to its source, and keep permission not to use AI whenever plain physics, SQL, or Python wins. Missing days stay empty, never clamped or zero-filled.

## What You Get

- **National and regional resonance:** Work on a defining public-health, climate, and glacier-security challenge reaching across Pakistan and South Asia.
- **Frontier models and compute, unfiltered:** Direct access to frontier coding, reasoning, and visual models (Claude Code, Codex, Gemini, Google Antigravity) plus Earth Engine and cloud GPU compute.
- **Real ownership and open science:** Ship live public systems, publish open datasets under CC BY 4.0 / MIT, and co-author research with zero corporate turf politics.

## How to Apply (3 Steps at ${siteUrl}/#apply)

1. **Step 01 — Three things worth reading:** Submit 3 specific URLs and one plain sentence each on why (\`POST ${siteUrl}/api/step1\`).
2. **Step 02 — One concrete problem + build and verification plan:** Pick a real gap on Hawanama, PakEmis, or PAQI with your name, email, and GitHub or portfolio URL (\`POST ${siteUrl}/api/step2\`).
3. **Step 03 — Human in the loop:** After a human at PAQI reads your Step 2 proposal, we email a signed magic link (\`/?ticket=<uuid>\`) with a personal follow-up question from us, a strict ~200-word note (230-word hard cap), and PDF CV upload.

## References

### Air quality, data & organisations we admire
${aqRefs}

### Workflow, agents & craft
${craftRefs}
`;
}
