-- Football Quiz Pro 4.0 initial PostgreSQL schema.
-- The MVP stores the current application state in one JSONB row to preserve
-- compatibility with the existing v3 account/admin data model.
CREATE TABLE IF NOT EXISTS fqp_state (
  id SMALLINT PRIMARY KEY CHECK (id = 1),
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
