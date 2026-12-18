-- Banner-Anzeigen bei vermutlichen Bots getrennt zählen. Rein additiv.
ALTER TABLE "consent_stats" ADD COLUMN IF NOT EXISTS "bot_shown" INTEGER NOT NULL DEFAULT 0;
