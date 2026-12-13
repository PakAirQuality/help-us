export interface ReadingLink {
	title: string;
	author?: string;
	url: string;
	note: string;
	secondaryUrl?: string;
	secondaryLabel?: string;
}

// 6 curated air-quality, data & open-science links (Landscape Report at #2; all GitHub links verified public)
export const AIR_QUALITY_REFERENCES: ReadingLink[] = [
	{
		title: 'Hawanama & PakEmis',
		url: 'https://hawanama.org',
		note: 'Live regional air quality map, 1 km daily satellite PM2.5, forecasts, and ten-sector national emissions (emissions.hawanama.org).'
	},
	{
		title: "Unveiling Pakistan's Air Pollution",
		url: 'https://doi.org/10.5281/zenodo.17629179',
		note: "PAQI's twenty-chapter national landscape report covering sources, SLCPs, health burden, and governance."
	},
	{
		title: 'PakAirQuality / pakemis-explorer',
		url: 'https://github.com/PakAirQuality/pakemis-explorer',
		secondaryUrl: 'https://github.com/PakAirQuality/pak_quality_estimation',
		secondaryLabel: 'pak_quality_estimation',
		note: 'Public repositories for PakEmis receipt-verified queries and satellite PM2.5 estimation.'
	},
	{
		title: 'Our World in Data (Air Pollution)',
		url: 'https://ourworldindata.org/air-pollution',
		note: 'Gold standard for open scientific data journalism and verifiable public charts.'
	},
	{
		title: 'OpenAQ',
		url: 'https://openaq.org',
		note: 'Open global air-quality data infrastructure and standards.'
	},
	{
		title: 'Air Quality Life Index (EPIC, University of Chicago)',
		url: 'https://aqli.epic.uchicago.edu/',
		note: 'Translating particulate pollution directly into years of life expectancy gained or lost.'
	}
];

// 6 curated workflow, agentic engineering & craft links
export const CRAFT_REFERENCES: ReadingLink[] = [
	{
		author: 'Khalid Omar',
		title: 'You can build this yourself',
		url: 'https://khalido.dev/blog/you-can-build-this-yourself',
		note: 'Small teams changing the workflow with agents, real ownership, and zero vendor bloat.'
	},
	{
		author: 'Khalid Omar',
		title: 'kotools (ko CLI)',
		url: 'https://kotools.khalido.dev/',
		note: 'Sharp composable CLI tools and agents with receipts: a few sharp tools beat one vast one.'
	},
	{
		author: 'Simon Willison',
		title: 'Agentic Engineering Patterns',
		url: 'https://simonwillison.net/guides/agentic-engineering-patterns/',
		note: 'Red/green verification, linear walkthroughs, and never inflicting unreviewed code on collaborators.'
	},
	{
		author: 'Hamel Husain & Shreya Shankar',
		title: 'AI Evals FAQ',
		url: 'https://hamel.dev/blog/posts/evals-faq/',
		note: 'Error analysis and domain-specific checks over vibe checks.'
	},
	{
		author: 'Anthropic Research',
		title: 'Working with AI',
		url: 'https://www.anthropic.com/research/working-with-ai',
		note: 'Empirical evidence on agent leverage and why high-value AI requires redesigning the workflow.'
	},
	{
		title: 'No AI Slop: A Manifesto',
		url: 'https://www.slopmanifesto.com/',
		note: 'Craft, specificity, and respect for the reader.'
	}
];
