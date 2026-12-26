-- Browser-Login der Desktop-App und gespeicherte Downloads.
-- Rein additiv und beliebig oft ausführbar. Bestehende Schlüssel werden durch den
-- Standardwert zu kind = 'account' und funktionieren unverändert weiter.
-- Muss VOR dem Deploy laufen (Prisma liest die neuen Spalten sofort).
BEGIN;

ALTER TABLE public."api_keys" ADD COLUMN IF NOT EXISTS "kind" TEXT NOT NULL DEFAULT 'account';
ALTER TABLE public."api_keys" ADD COLUMN IF NOT EXISTS "device_id" TEXT;
ALTER TABLE public."api_keys" ADD COLUMN IF NOT EXISTS "device_name" TEXT;
ALTER TABLE public."api_keys" ADD COLUMN IF NOT EXISTS "os" TEXT;
ALTER TABLE public."api_keys" ADD COLUMN IF NOT EXISTS "app_version" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "api_keys_user_id_device_id_key" ON public."api_keys"("user_id", "device_id");

CREATE TABLE IF NOT EXISTS public."desktop_login_requests" (
  "id"               TEXT         NOT NULL,
  "device_code_hash" TEXT         NOT NULL,
  "user_code"        TEXT         NOT NULL,
  "status"           TEXT         NOT NULL DEFAULT 'pending',
  "device_id"        TEXT         NOT NULL,
  "device_name"      TEXT         NOT NULL,
  "os"               TEXT         NOT NULL,
  "app_version"      TEXT         NOT NULL,
  "user_id"          TEXT,
  "expires_at"       TIMESTAMP(3) NOT NULL,
  "created_at"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "desktop_login_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "desktop_login_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES public."users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "desktop_login_requests_device_code_hash_key" ON public."desktop_login_requests"("device_code_hash");
CREATE UNIQUE INDEX IF NOT EXISTS "desktop_login_requests_user_code_key" ON public."desktop_login_requests"("user_code");
CREATE INDEX IF NOT EXISTS "desktop_login_requests_expires_at_idx" ON public."desktop_login_requests"("expires_at");
CREATE INDEX IF NOT EXISTS "desktop_login_requests_user_id_idx" ON public."desktop_login_requests"("user_id");

CREATE TABLE IF NOT EXISTS public."app_downloads" (
  "id"         TEXT         NOT NULL,
  "user_id"    TEXT         NOT NULL,
  "platform"   TEXT         NOT NULL,
  "format"     TEXT         NOT NULL,
  "version"    TEXT         NOT NULL,
  "source"     TEXT         NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "app_downloads_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "app_downloads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES public."users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "app_downloads_user_id_created_at_idx" ON public."app_downloads"("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "app_downloads_created_at_idx" ON public."app_downloads"("created_at");

-- Zentraler Rate-Limiter (gleich wie prisma/rate-limits.sql)
CREATE TABLE IF NOT EXISTS public."rate_limits" (
  "key"      TEXT         NOT NULL,
  "count"    INTEGER      NOT NULL DEFAULT 0,
  "reset_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "rate_limits_pkey" PRIMARY KEY ("key")
);
CREATE INDEX IF NOT EXISTS "rate_limits_reset_at_idx" ON public."rate_limits"("reset_at");

-- Wie bei den übrigen Tabellen: RLS ohne Policies, keine Rechte für die Supabase-API.
ALTER TABLE public."desktop_login_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."app_downloads" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."rate_limits" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public."desktop_login_requests", public."app_downloads", public."rate_limits" FROM anon, authenticated;
  END IF;
END $$;

COMMIT;
