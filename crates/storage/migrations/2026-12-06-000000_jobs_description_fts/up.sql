CREATE FUNCTION jobs_normalize_skill_text(input TEXT) RETURNS TEXT
LANGUAGE SQL IMMUTABLE PARALLEL SAFE
BEGIN ATOMIC
    SELECT translate(
        regexp_replace(
            regexp_replace(
                regexp_replace(
                    coalesce(input, ''),
                    '([[:alnum:]])\+\+', '\1plusplus', 'g'
                ),
                '([[:alnum:]])#', '\1sharp', 'g'
            ),
            '(^|[^[:alnum:]_])\.net($|[^[:alnum:]_])', '\1dotnet\2', 'gi'
        ),
        '/.-_',
        '    '
    );
END;

CREATE FUNCTION jobs_description_tsvector(input TEXT) RETURNS tsvector
LANGUAGE SQL IMMUTABLE PARALLEL SAFE COST 100
BEGIN ATOMIC
    SELECT to_tsvector('simple', jobs_normalize_skill_text(input));
END;

CREATE FUNCTION jobs_skills_tsquery(skills TEXT[]) RETURNS tsquery
LANGUAGE SQL IMMUTABLE PARALLEL SAFE
BEGIN ATOMIC
    SELECT string_agg('(' || q::text || ')', ' | ')::tsquery
    FROM unnest(skills) AS s(skill)
    CROSS JOIN LATERAL phraseto_tsquery('simple', jobs_normalize_skill_text(s.skill)) AS q
    WHERE q::text <> '';
END;

CREATE INDEX jobs_description_fts_idx ON jobs USING GIN (jobs_description_tsvector(description));

DROP INDEX IF EXISTS jobs_description_trgm_idx;
DROP INDEX IF EXISTS jobs_search_vector_idx;
ALTER TABLE jobs DROP COLUMN IF EXISTS search_vector;

ANALYZE jobs;
