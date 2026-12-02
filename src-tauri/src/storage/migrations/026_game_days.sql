-- Time in each game per local day (YYYYMMDD), every account together, for per-game goals and
-- streaks on Stats. The last 90 days are kept, as playtime_days.
CREATE TABLE game_days (
  place_id INTEGER NOT NULL,
  day INTEGER NOT NULL,
  ms INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (place_id, day)
);
