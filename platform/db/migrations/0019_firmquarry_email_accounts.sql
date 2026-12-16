-- Keep existing user IDs and reject case-insensitive duplicates without rewriting users.
CREATE UNIQUE INDEX IF NOT EXISTS users_email_normalized_unique ON users (lower(btrim(email)));

CREATE TABLE IF NOT EXISTS auth_passwords (
    user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    password_hash text NOT NULL,
    verified_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auth_email_tokens (
    token_hash text PRIMARY KEY,
    purpose text NOT NULL CHECK (purpose IN ('verify', 'reset', 'magic', 'google_link', 'google_reauth', 'google_delete', 'add_password', 'delete')),
    email text NOT NULL,
    user_id uuid REFERENCES users(id) ON DELETE CASCADE,
    session_hash text,
    pending_name text,
    pending_password_hash text,
    expires timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_email_tokens_expiry_idx ON auth_email_tokens (expires);
CREATE INDEX IF NOT EXISTS auth_email_tokens_user_idx ON auth_email_tokens (user_id);
CREATE INDEX IF NOT EXISTS auth_email_tokens_verify_idx ON auth_email_tokens (email) WHERE purpose = 'verify';

CREATE TABLE IF NOT EXISTS auth_rate_limits (
    bucket text PRIMARY KEY,
    hits integer NOT NULL,
    expires timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_rate_limits_expiry_idx ON auth_rate_limits (expires);
