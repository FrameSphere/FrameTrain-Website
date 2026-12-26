-- Tabelle für den zentralen Rate-Limiter (model RateLimit in schema.prisma).
-- Gezielt angelegt statt per `prisma db push`, weil die Live-DB in anderen
-- Tabellen leicht vom Schema abweicht und push dort Änderungen vornehmen würde.
CREATE TABLE IF NOT EXISTS public."rate_limits" (
  "key"      TEXT         NOT NULL,
  "count"    INTEGER      NOT NULL DEFAULT 0,
  "reset_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "rate_limits_pkey" PRIMARY KEY ("key")
);
CREATE INDEX IF NOT EXISTS "rate_limits_reset_at_idx" ON public."rate_limits"("reset_at");
ALTER TABLE public."rate_limits" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."rate_limits" FROM anon, authenticated;
