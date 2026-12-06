DROP INDEX IF EXISTS jobs_description_fts_idx;
DROP FUNCTION IF EXISTS jobs_skills_tsquery(TEXT[]);
DROP FUNCTION IF EXISTS jobs_description_tsvector(TEXT);
DROP FUNCTION IF EXISTS jobs_normalize_skill_text(TEXT);

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS search_vector tsvector
    GENERATED ALWAYS AS (
        setweight(to_tsvector('english', coalesce(title, '')), 'A')
        || setweight(to_tsvector('english', coalesce(description, '')), 'B')
    ) STORED;

CREATE INDEX IF NOT EXISTS jobs_search_vector_idx ON jobs USING GIN (search_vector);
CREATE INDEX IF NOT EXISTS jobs_description_trgm_idx ON jobs USING GIN (description gin_trgm_ops);
