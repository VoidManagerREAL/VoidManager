-- The account watcher's last look at each account (`account_watch`), to tell what changed since.
CREATE TABLE account_watch (
  account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  banned INTEGER NOT NULL DEFAULT 0,
  username TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL DEFAULT '',
  -- NULL: not read (no cookie, signed out, or that check is off).
  robux INTEGER,
  friend_requests INTEGER,
  checked_at INTEGER NOT NULL
);
