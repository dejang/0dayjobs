CREATE TABLE job_stats (
    id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    total_jobs BIGINT NOT NULL DEFAULT 0,
    remote_jobs BIGINT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE companies (
    provider TEXT NOT NULL,
    slug TEXT NOT NULL,
    name TEXT,
    job_count BIGINT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (provider, slug)
);

CREATE INDEX companies_job_count_idx ON companies (job_count DESC, slug ASC);
