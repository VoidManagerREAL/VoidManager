-- The activity log: what was done with the vault and its secrets (sign-ins to the vault, cookies
-- revealed or exported, accounts added or removed, backups). The newest 1000 of the last 180 days
-- are kept. `kind` is a code the UI words (`audit.kind.*`); `detail` names what it was about.
CREATE TABLE audit (
  id     INTEGER PRIMARY KEY,
  at     INTEGER NOT NULL,
  kind   TEXT    NOT NULL,
  detail TEXT    NOT NULL DEFAULT ''
);
