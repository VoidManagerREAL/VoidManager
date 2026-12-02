-- Each account's Robux and limiteds RAP per local day (YYYYMMDD), as last read that day, for Stats'
-- Robux history. NULL: not read that day. The last 365 days are kept.
CREATE TABLE wealth_days (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  day INTEGER NOT NULL,
  robux INTEGER,
  rap INTEGER,
  PRIMARY KEY (account_id, day)
);
