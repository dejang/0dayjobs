CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fname TEXT NOT NULL,
    lname TEXT,
    -- The same email is the same account, however its case is written.
    email CITEXT NOT NULL UNIQUE,
    date_joined TIMESTAMPTZ NOT NULL DEFAULT now()
);
