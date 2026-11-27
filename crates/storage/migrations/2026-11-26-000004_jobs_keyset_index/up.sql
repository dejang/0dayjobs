CREATE INDEX jobs_latest_keyset_idx
    ON jobs (COALESCE(published_at, created_at) DESC, id DESC);
