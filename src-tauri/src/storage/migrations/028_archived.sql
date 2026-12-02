-- Archived accounts: kept (cookie and all) but out of the way: hidden in Accounts until shown,
-- and left out of pickers and select-all.
ALTER TABLE accounts ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;
