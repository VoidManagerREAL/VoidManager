-- The watcher also keeps when each account joined Roblox (ISO 8601, as Roblox gives it) and whether
-- it has Premium (NULL: not read: no cookie, or signed out).
ALTER TABLE account_watch ADD COLUMN created TEXT;
ALTER TABLE account_watch ADD COLUMN premium INTEGER;
