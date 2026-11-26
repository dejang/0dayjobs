CREATE TABLE extractor_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ran_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX extractor_runs_ran_at_idx ON extractor_runs (ran_at DESC);
