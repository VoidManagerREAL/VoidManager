-- Playtime per local day and hour (every account together), for Stats' heatmap, and the most
-- clients running at once each local day. The last 90 days are kept, as playtime_days.
CREATE TABLE play_hours (
  day INTEGER NOT NULL,
  hour INTEGER NOT NULL,
  ms INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, hour)
);
CREATE TABLE day_peaks (
  day INTEGER PRIMARY KEY,
  clients INTEGER NOT NULL
);
