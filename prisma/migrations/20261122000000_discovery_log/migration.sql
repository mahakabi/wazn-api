-- Live activity of a discovery run (searches, pages read, findings), shown while it runs.
ALTER TABLE "discovery_runs" ADD COLUMN     "log" JSONB NOT NULL DEFAULT '[]';
