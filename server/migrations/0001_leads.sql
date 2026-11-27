CREATE TABLE leads (
  client_request_id TEXT PRIMARY KEY,
  payload_digest TEXT NOT NULL,
  formatted TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sending', 'delivered', 'failed', 'uncertain')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER NOT NULL,
  lease_until INTEGER,
  telegram_message_id INTEGER,
  delivered_at INTEGER
);

CREATE INDEX leads_queue_idx ON leads (status, next_attempt_at);
CREATE INDEX leads_lease_idx ON leads (status, lease_until);
CREATE INDEX leads_retention_idx ON leads (created_at);

CREATE TABLE rate_windows (
  bucket TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (bucket, window_start)
);

CREATE INDEX rate_cleanup_idx ON rate_windows (window_start);
