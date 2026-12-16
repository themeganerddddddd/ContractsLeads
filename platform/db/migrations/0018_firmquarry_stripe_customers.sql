CREATE TABLE IF NOT EXISTS stripe_customers (
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    livemode boolean NOT NULL,
    customer_id text NOT NULL UNIQUE,
    PRIMARY KEY (user_id, livemode)
);
