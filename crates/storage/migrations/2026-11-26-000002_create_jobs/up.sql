CREATE TABLE jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider TEXT NOT NULL,
    company_slug TEXT NOT NULL,
    company_name TEXT,
    external_id TEXT NOT NULL,
    title TEXT NOT NULL,
    location TEXT,
    is_remote BOOLEAN,
    workplace_type TEXT,
    department TEXT,
    published_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    url TEXT NOT NULL,
    apply_url TEXT,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (provider, company_slug, external_id)
);

CREATE INDEX jobs_published_at_idx ON jobs (published_at DESC);
