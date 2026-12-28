-- App-Downloads ohne Konto als Tagessummen. Rein additiv, keine Personendaten.
CREATE TABLE IF NOT EXISTS "guest_download_stats" (
    "day" DATE NOT NULL,
    "platform" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "guest_download_stats_pkey" PRIMARY KEY ("day", "platform", "source")
);

-- Wie alle Tabellen: nicht über die öffentliche Supabase-REST-API erreichbar.
ALTER TABLE public."guest_download_stats" ENABLE ROW LEVEL SECURITY;
