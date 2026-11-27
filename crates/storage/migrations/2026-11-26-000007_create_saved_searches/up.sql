CREATE TABLE saved_searches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    keywords TEXT,
    location TEXT,
    published_within_hours INTEGER,
    published_after TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (published_within_hours IS NULL OR published_within_hours > 0),
    CHECK (NOT (published_within_hours IS NOT NULL AND published_after IS NOT NULL))
);

CREATE INDEX saved_searches_user_id_idx ON saved_searches (user_id, created_at ASC);
