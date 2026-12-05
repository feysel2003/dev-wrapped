CREATE TABLE IF NOT EXISTS stats_cache (
  username   TEXT        NOT NULL,
  year       INT         NOT NULL,
  data       JSONB       NOT NULL,
  hits       INT         NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (username, year)
);
