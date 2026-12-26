-- Row Level Security + Rechte für alle public-Tabellen (idempotent, beliebig oft ausführbar).
--
-- Hintergrund: Die App spricht die DB ausschließlich über Prisma mit der Rolle
-- `postgres` an. Diese Rolle hat BYPASSRLS, d. h. RLS und die Rechte unten haben
-- KEINE Auswirkung auf die App. Die Supabase-REST-/GraphQL-API (Rollen `anon` /
-- `authenticated`) soll die Tabellen dagegen nie anfassen können.
--
-- 1. RLS ohne Policies = deny-all für anon/authenticated.
-- 2. Zusätzlich alle Rechte entziehen: RLS greift z. B. nicht bei TRUNCATE.
-- 3. Standardrechte für künftige Tabellen entziehen und RLS automatisch für
--    jede neue Tabelle per Event-Trigger einschalten – neue Prisma-Modelle sind
--    damit ohne Handarbeit geschützt.
--
-- Ausführen: Supabase → SQL Editor, oder
--   psql "$DATABASE_URL" -f prisma/enable-rls.sql

-- 1. RLS für alle bestehenden Tabellen im Schema public
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;

-- 2. Rechte der API-Rollen entziehen
REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;

-- 3a. Künftige Objekte (von postgres angelegt, z. B. durch prisma db push)
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES    FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;

-- 3b. RLS automatisch für jede neu angelegte Tabelle in public
CREATE OR REPLACE FUNCTION public.rls_auto_enable()
RETURNS event_trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE obj record;
BEGIN
  FOR obj IN SELECT * FROM pg_event_trigger_ddl_commands()
             WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
               AND object_type = 'table'
               AND schema_name = 'public'
  LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', obj.object_identity);
  END LOOP;
END $$;

REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;

DROP EVENT TRIGGER IF EXISTS ensure_rls;
CREATE EVENT TRIGGER ensure_rls ON ddl_command_end
  WHEN TAG IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
  EXECUTE FUNCTION public.rls_auto_enable();

-- Kontrolle (sollte 0 Zeilen liefern):
--   SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity;
--   SELECT table_name, grantee FROM information_schema.role_table_grants
--    WHERE table_schema = 'public' AND grantee IN ('anon', 'authenticated');
