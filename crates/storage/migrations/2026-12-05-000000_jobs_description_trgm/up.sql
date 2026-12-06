CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX jobs_description_trgm_idx ON jobs USING GIN (description gin_trgm_ops);