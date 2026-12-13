-- Anonyme Tagessummen zum Cookie-Banner. Rein additiv, keine Personendaten.
CREATE TABLE IF NOT EXISTS "consent_stats" (
    "day" DATE NOT NULL,
    "shown" INTEGER NOT NULL DEFAULT 0,
    "granted" INTEGER NOT NULL DEFAULT 0,
    "denied" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "consent_stats_pkey" PRIMARY KEY ("day")
);

-- Wie alle Tabellen: nicht über die öffentliche Supabase-REST-API erreichbar.
ALTER TABLE public."consent_stats" ENABLE ROW LEVEL SECURITY;
