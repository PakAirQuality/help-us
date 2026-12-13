export interface ReadingLink {
	title: string;
	author?: string;
	url: string;
	note: string;
}

export const PAQI_PLATFORMS: ReadingLink[] = [
	{
		title: 'Hawanama',
		url: 'https://hawanama.org',
		note: 'Live air quality map, 1 km daily satellite PM2.5 estimates, forecasts, and fire detections across Pakistan and South Asia'
	},
	{
		title: 'PakEmis — Pakistan Emissions Explorer',
		url: 'https://emissions.hawanama.org',
		note: 'Ten-sector national and provincial greenhouse-gas and air pollutant inventory (FY2015–16 to FY2023–24) with replayable SHA-256 receipts'
	},
	{
		title: 'PAQI Reports',
		url: 'https://reports.hawanama.org',
		note: 'Automated morning city air-quality briefs and custom historical gazettes since 2018'
	},
	{
		title: 'Pakistan Air Quality Initiative',
		url: 'https://pakairquality.com',
		note: 'Research publications, digital books, policy briefs, and open environmental records since 2016'
	},
	{
		title: 'PakAirQuality/pakemis-explorer',
		url: 'https://github.com/PakAirQuality/pakemis-explorer',
		note: 'Open-source frontend, deterministic query contract, and Ask PakEmis verification rules'
	},
	{
		title: 'PakAirQuality/pak_quality_estimation',
		url: 'https://github.com/PakAirQuality/pak_quality_estimation',
		note: 'Reproducible code for satellite-supported daily PM2.5 mapping under sparse ground monitoring (doi:10.5281/zenodo.20824536)'
	},
	{
		title: "Unveiling Pakistan's Air Pollution",
		url: 'https://doi.org/10.5281/zenodo.17629179',
		note: 'Twenty-chapter national landscape report covering atmospheric inversions, sources, health burden, and governance'
	}
];

export const CRAFT_READING_LIST: ReadingLink[] = [
	{
		author: 'Khalid Omar',
		title: 'You can build this yourself',
		url: 'https://khalido.dev/blog/you-can-build-this-yourself',
		note: 'Small teams changing the workflow with agents, real ownership, and zero vendor bloat'
	},
	{
		author: 'Khalid Omar',
		title: 'kotools (ko CLI)',
		url: 'https://kotools.khalido.dev/',
		note: 'Composable CLI tools & agents with receipts — “a few sharp tools beat one vast one”'
	},
	{
		author: 'Anthropic Research',
		title: 'Working with AI (Nov 2026)',
		url: 'https://www.anthropic.com/research/working-with-ai',
		note: '6:1 agent-to-human hours inside Anthropic, 58 enterprise interviews, and why high-value AI requires changing the workflow'
	},
	{
		author: 'Simon Willison',
		title: 'NICAR 2026: Coding Agents for Data Analysis',
		url: 'https://simonw.github.io/nicar-2026-coding-agents/',
		note: 'Empirical data investigation with coding agents (plus Agentic Engineering Patterns: simonwillison.net/guides/agentic-engineering-patterns/)'
	},
	{
		author: 'Hamel Husain & Shreya Shankar',
		title: 'AI Evals FAQ',
		url: 'https://hamel.dev/blog/posts/evals-faq/',
		note: 'Tracing numbers back to the source and writing domain-specific checks over vibe checks'
	},
	{
		author: 'Ethan Mollick',
		title: 'The Dot and the Swarm',
		url: 'https://www.oneusefulthing.org/p/the-dot-and-the-swarm',
		note: 'Small high-agency teams doing the work of dozens with parallel agent swarms'
	},
	{
		author: 'Armin Ronacher',
		title: 'What is Codemode',
		url: 'https://lucumr.pocoo.org/2026/10/6/codemode/',
		note: 'Sandboxed code execution and composable tool design for agents'
	},
	{
		author: 'Andrej Karpathy',
		title: 'autoresearch & LLM Wiki',
		url: 'https://github.com/karpathy/autoresearch',
		note: 'Autonomous ML experimentation loops and persistent research wikis'
	},
	{
		title: 'No AI Slop: A Manifesto',
		url: 'https://www.slopmanifesto.com/',
		note: 'Craft, verification, and respect for the reader'
	}
];
