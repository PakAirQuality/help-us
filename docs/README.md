# docs — what `help-us` knows

This folder records the domain context, architecture, security model, and deployment setup for **`PakAirQuality/help-us`** (`~/code/paqi/help-us`). Agents read `AGENTS.md` and `docs/` at the start of every session.

## Purpose

`help-us` is PAQI and Hawanama's open technical brief, 8-slide interactive presentation, and 3-step recruitment + long-term candidate pool web application.

Rather than hiding behind corporate HR forms, the site and its codebase are public on purpose:

- **Editorial brief & 8-slide deck:** Explains why solving air pollution in Pakistan forces real modernisation across energy, transport, industry, agriculture, urban design, and regional water security — including Short-Lived Climate Pollutants (SLCPs: black carbon accelerating Hindu Kush-Himalaya glacier melt and methane).
- **Focus areas:** Our ground-monitoring ingestion is already operational. We are looking for builders across geospatial AI, multispectral and super-resolved satellite remote sensing (Sentinel-2, TROPOMI, VIIRS, Landsat), SLCP tracking, near-real-time atmospheric and winter boundary-layer modelling, receipt-verified scientific agents, and AI-native visual storytelling / animation / science communication.
- **On-page 3-step funnel + human-in-the-loop candidate pool:** Candidates complete all three steps directly on `/` (`01 what you read` → `02 what you'd build` → `03 human in the loop`), and every completed dossier + PDF resume lands in `/admin` for direct human review and long-term talent pooling.

## PAQI Ecosystem Anchors

- **PAQI Research & Books:** `https://pakairquality.com`
- **Landscape Report:** *Unveiling Pakistan's Air Pollution* (`https://doi.org/10.5281/zenodo.17629179`)
- **Hawanama Live Map & Forecast Platform:** `https://hawanama.org` (live API: `HAWANAMA_API_BASE`)
- **PakEmis 10-Sector Inventory Explorer:** `https://emissions.hawanama.org` (every figure carries a replayable SHA-256 receipt)
- **Automated City & Event Reports:** `https://reports.hawanama.org`
- **Public GitHub Organisation:** `https://github.com/PakAirQuality`

## Index

- [`architecture.md`](./architecture.md) — Data flow, SQLite tables (`candidates` & `visits`), zero-dependency analytics, and attention/curiosity signals (`WARONSMOG`).
- [`security.md`](./security.md) — SSRF/DNS-rebinding defenses, URL scheme validation, proxy IP trust, CSP, and `/admin` protection.
- [`deployment.md`](./deployment.md) — Where and how to host in production (Cloudflare options, persistent `/data` storage, Zero Trust Access, backups).
