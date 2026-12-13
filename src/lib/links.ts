export interface ReadingLink {
	title: string;
	author?: string;
	region?: string;
	url: string;
	note: string;
	secondaryUrl?: string;
	secondaryLabel?: string;
}

// 1. PAQI platforms, flagship research & verified public repositories (Landscape Report at #2)
export const PAQI_REFERENCES: ReadingLink[] = [
	{
		title: 'Hawanama',
		url: 'https://hawanama.org',
		secondaryUrl: 'https://emissions.hawanama.org',
		secondaryLabel: 'PakEmis',
		note: 'Live regional air-quality map, daily 1 km satellite PM2.5, forecasts, and ten-sector national emissions inventory.'
	},
	{
		title: "Unveiling Pakistan's Air Pollution",
		url: 'https://doi.org/10.5281/zenodo.17629179',
		note: "PAQI's twenty-chapter national landscape report covering sources, SLCPs, health burden, and governance."
	},
	{
		title: 'PAQI Reports',
		url: 'https://reports.hawanama.org',
		secondaryUrl: 'https://pakairquality.com',
		secondaryLabel: 'pakairquality.com',
		note: 'Automated city briefings, peer-reviewed research, and open civic archives.'
	},
	{
		title: 'PakAirQuality / pakemis-explorer',
		url: 'https://github.com/PakAirQuality/pakemis-explorer',
		secondaryUrl: 'https://github.com/PakAirQuality/pak_quality_estimation',
		secondaryLabel: 'pak_quality_estimation',
		note: 'Public repositories for receipt-verified emissions queries and satellite PM2.5 estimation.'
	}
];

// 2. Workflow, agentic engineering & craft (where Khalid Omar & kotools live)
export const CRAFT_REFERENCES: ReadingLink[] = [
	{
		author: 'Khalid Omar',
		title: 'You can build this yourself',
		url: 'https://khalido.dev/blog/you-can-build-this-yourself',
		note: 'Re-engineering workflows with agents, real ownership, and letting plain code win.'
	},
	{
		author: 'Khalid Omar',
		title: 'kotools (ko CLI)',
		url: 'https://kotools.khalido.dev/',
		note: 'Sharp composable CLI tools and deterministic outputs with receipts: a few sharp tools beat one vast one.'
	},
	{
		author: 'Anthropic Research',
		title: 'Working with AI',
		url: 'https://www.anthropic.com/research/working-with-ai',
		note: 'Empirical evidence across frontier teams and enterprises on why high-value AI requires changing the workflow.'
	},
	{
		author: 'Hamel Husain & Shreya Shankar',
		title: 'AI Evals FAQ',
		url: 'https://hamel.dev/blog/posts/evals-faq/',
		note: 'Humans reading raw failures and binary pass/fail checks over vibe checks.'
	},
	{
		title: 'No AI Slop: A Manifesto',
		url: 'https://www.slopmanifesto.com/',
		note: 'Craft, specificity, and respect for the reader.'
	}
];

// 3. Dedicated separate list: Organisations & researchers we admire
export const ADMIRED_ORGS: ReadingLink[] = [
	{
		title: 'AirQo',
		region: 'Africa',
		url: 'https://airqo.net/',
		note: 'African-led air-quality sensor network, calibration ML, and open civic platform built out of Makerere University across African cities.'
	},
	{
		title: 'Lauri Myllyvirta & CREA',
		region: 'Centre for Research on Energy and Clean Air',
		url: 'https://energyandcleanair.org/',
		note: 'Satellite-driven atmospheric (TROPOMI), power, and industrial emissions analysis with direct policy accountability.'
	},
	{
		title: 'Carbon Brief',
		url: 'https://www.carbonbrief.org/',
		note: 'Benchmark for clear, data-rich journalism and interactive visual explainers on climate science, SLCPs, and energy policy.'
	},
	{
		title: 'Climate TRACE',
		url: 'https://climatetrace.org/',
		note: 'Independent facility-level greenhouse gas, methane (CH₄), and air-pollutant tracking from multispectral satellites and machine learning.'
	},
	{
		title: 'ICIMOD',
		region: 'Hindu Kush Himalaya',
		url: 'https://www.icimod.org/',
		note: 'Regional cryosphere, black-carbon, and transboundary airshed science across the Hindu Kush Himalaya and Indus Basin.'
	},
	{
		title: 'Our World in Data',
		url: 'https://ourworldindata.org/air-pollution',
		note: 'Open datasets, transparent methods, and verifiable public charts anyone can inspect and reuse.'
	},
	{
		title: 'OpenAQ',
		url: 'https://openaq.org/',
		note: 'Open global air-quality data infrastructure and harmonised community standards.'
	},
	{
		title: 'Air Quality Life Index (EPIC, University of Chicago)',
		url: 'https://aqli.epic.uchicago.edu/',
		note: 'Translating particulate concentrations directly into years of human life expectancy gained or lost.'
	}
];
