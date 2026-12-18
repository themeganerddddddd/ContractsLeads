CREATE TABLE IF NOT EXISTS fq_activity (
 user_id uuid REFERENCES users(id) ON DELETE CASCADE NOT NULL,
 day date NOT NULL DEFAULT current_date,
 action text NOT NULL,
 hits integer NOT NULL DEFAULT 1,
 PRIMARY KEY(user_id,day,action)
);
CREATE TABLE IF NOT EXISTS fq_preferences (
 user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 state text, industry text, last_visit timestamptz,
 frequency text NOT NULL DEFAULT 'none' CHECK(frequency IN ('none','daily','weekly')),
 opted_at timestamptz, delivered_at timestamptz
);
CREATE TABLE IF NOT EXISTS fq_period_checks (
 award_id uuid PRIMARY KEY REFERENCES awards(id) ON DELETE CASCADE,
 checked_at timestamptz NOT NULL DEFAULT now()
);
