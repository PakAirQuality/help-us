CREATE TABLE IF NOT EXISTS candidates (
	id TEXT PRIMARY KEY,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	step2_at TEXT,
	status TEXT NOT NULL,
	pool_stage TEXT NOT NULL DEFAULT 'UNTRIAGED',
	reviewer_notes TEXT,
	links_json TEXT NOT NULL,
	step1_score INTEGER NOT NULL,
	step1_feedback TEXT NOT NULL,
	step1_internal_notes TEXT NOT NULL,
	name TEXT,
	email TEXT,
	github_url TEXT,
	lens TEXT,
	problem TEXT,
	solution TEXT,
	repo_ref TEXT,
	step2_score INTEGER,
	step2_internal_notes TEXT,
	inspected_devtools INTEGER NOT NULL DEFAULT 0,
	cleared_sky INTEGER NOT NULL DEFAULT 0,
	opened_notes INTEGER NOT NULL DEFAULT 0,
	found_deck_egg INTEGER NOT NULL DEFAULT 0,
	used_secret_code INTEGER NOT NULL DEFAULT 0,
	human_question TEXT,
	ticket TEXT UNIQUE,
	approved_at TEXT,
	human_answer TEXT,
	why_air_pollution TEXT,
	why_word_count INTEGER,
	cv_filename TEXT,
	cv_original_name TEXT,
	cv_size_bytes INTEGER,
	completed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_candidates_status ON candidates(status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_candidates_ticket ON candidates(ticket);

CREATE TABLE IF NOT EXISTS visits (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	day TEXT NOT NULL,
	ts TEXT NOT NULL,
	visitor_hash TEXT NOT NULL,
	kind TEXT NOT NULL,
	source TEXT NOT NULL,
	country TEXT,
	city TEXT,
	device TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_visits_day_kind ON visits(day DESC, kind);
CREATE INDEX IF NOT EXISTS idx_visits_kind_day ON visits(kind, day DESC);
CREATE INDEX IF NOT EXISTS idx_visits_source ON visits(kind, source);
CREATE INDEX IF NOT EXISTS idx_visits_country ON visits(kind, country);
