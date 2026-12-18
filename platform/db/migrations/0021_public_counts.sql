CREATE TABLE IF NOT EXISTS fq_public_counts (
  day date NOT NULL DEFAULT current_date,
  action text NOT NULL,
  hits bigint NOT NULL DEFAULT 1,
  PRIMARY KEY(day, action)
);
