-- ============================================================================
-- P0 corrective migration: RLS, adult-age guard, ad moderation, user ban,
-- audit log, and expired-boost cron repair.
--
-- Apply ONCE through the normal Supabase migration flow, after all existing
-- migrations (latest in this repo: 20260716131500_count_unique_ad_views.sql).
-- Policies, triggers, functions, columns and the cron job are written to be
-- re-runnable; the two data backfills in section 4 are one-time remediation:
--   * ads with age NULL or < 18 are deactivated and moderation-blocked, and a
--     stored age < 18 is moved to NULL (the previous value is preserved in
--     admin_audit_log.old_data by the audit trigger installed before it);
--   * every pre-existing inactive ad is treated as moderation-blocked,
--     because historically there was no way to tell an admin deactivation
--     from an owner pause. An admin reactivating such an ad (is_active
--     false -> true) automatically approves it again; see section 6.
--
-- Suggested preflight checks before applying (read-only):
--   SELECT count(*) FROM public.ads WHERE age IS NULL OR age < 18;
--   SELECT count(*) FROM public.ads WHERE is_active IS NOT TRUE;
--   SELECT column_name, data_type FROM information_schema.columns
--    WHERE table_schema = 'public' AND table_name = 'support_messages';
--   SELECT jobname, schedule, command FROM cron.job
--    WHERE jobname = 'expire-ad-boosts';            -- if pg_cron is installed
--   SELECT tablename, policyname, cmd, roles, qual, with_check
--     FROM pg_policies
--    WHERE schemaname = 'public'
--      AND tablename IN ('categories', 'cities', 'support_messages');
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Columns/tables this migration relies on (no-ops where they already exist)
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_premium BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS credits INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS subscription_tier TEXT DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS has_paid BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS ads_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS auto_renewal BOOLEAN DEFAULT FALSE;

ALTER TABLE public.ads
  ADD COLUMN IF NOT EXISTS is_premium BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_sponsored BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_boosted BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS boost_type TEXT,
  ADD COLUMN IF NOT EXISTS boost_start_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS boost_end_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS boosted_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS vetrina_scheduled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS vetrina_duration_days INTEGER,
  ADD COLUMN IF NOT EXISTS premium_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS vetrina_until TIMESTAMPTZ;

-- categories/cities exist in the initial schema but never had RLS enabled;
-- support_messages only exists on the live database (no CREATE TABLE in any
-- migration), so create it here if a fresh database does not have it yet.
CREATE TABLE IF NOT EXISTS public.categories (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  icon TEXT DEFAULT '',
  class TEXT DEFAULT '',
  description TEXT DEFAULT '',
  color TEXT DEFAULT '#8b5cf6',
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.cities (
  name TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  region TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.support_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 3 AND 2000),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Guarantee the columns the support policies below reference. If the live
-- table has additional columns they are left untouched; the policies stay
-- admin-only for SELECT/UPDATE precisely so unknown columns (e.g. internal
-- admin notes) are never exposed to the ticket author.
ALTER TABLE public.support_messages
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS message TEXT,
  ADD COLUMN IF NOT EXISTS is_read BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.credit_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  amount INTEGER NOT NULL,
  type TEXT NOT NULL,
  description TEXT DEFAULT '',
  reference_id TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  stripe_session_id TEXT,
  stripe_payment_id TEXT,
  amount DECIMAL(10, 2) NOT NULL,
  credits INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. Ban + moderation columns
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS banned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ban_reason TEXT,
  ADD COLUMN IF NOT EXISTS banned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.ads
  ADD COLUMN IF NOT EXISTS moderation_status TEXT NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS moderation_reason TEXT,
  ADD COLUMN IF NOT EXISTS moderated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS moderated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.ads
  DROP CONSTRAINT IF EXISTS ads_moderation_status_check;
ALTER TABLE public.ads
  ADD CONSTRAINT ads_moderation_status_check
  CHECK (moderation_status IN ('approved', 'blocked'));

CREATE INDEX IF NOT EXISTS idx_profiles_is_banned
  ON public.profiles (id) WHERE is_banned;
CREATE INDEX IF NOT EXISTS idx_ads_moderation_active
  ON public.ads (moderation_status, is_active);
CREATE INDEX IF NOT EXISTS idx_support_messages_user_created
  ON public.support_messages (user_id, created_at DESC);

COMMENT ON COLUMN public.profiles.is_banned IS
  'Banned users cannot publish/reactivate ads or send messages/conversations. '
  'Setting it to TRUE deactivates and moderation-blocks all of their ads; '
  'unbanning does not reactivate ads.';
COMMENT ON COLUMN public.ads.moderation_status IS
  'approved = owner may pause/reactivate via is_active. '
  'blocked = deactivated by admin/system; only an admin (or an explicit '
  'service-role update setting moderation_status=approved) can unblock.';

-- ----------------------------------------------------------------------------
-- 3. Helper functions (SECURITY DEFINER so RLS policies do not recurse)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT profile.is_admin FROM public.profiles AS profile
      WHERE profile.id = auth.uid()),
    FALSE
  );
$$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;

-- Internal helper: deliberately NOT executable by anon/authenticated, so ban
-- status of arbitrary user ids cannot be probed through PostgREST RPC.
-- SECURITY DEFINER trigger functions owned by postgres can still call it.
CREATE OR REPLACE FUNCTION public.is_banned_user(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT profile.is_banned FROM public.profiles AS profile
      WHERE profile.id = p_user_id),
    FALSE
  );
$$;
REVOKE ALL ON FUNCTION public.is_banned_user(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_banned_user(UUID) TO service_role;

-- Own ban status only; safe to expose to authenticated users for RLS checks.
CREATE OR REPLACE FUNCTION public.is_current_user_banned()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT profile.is_banned FROM public.profiles AS profile
      WHERE profile.id = auth.uid()),
    FALSE
  );
$$;
REVOKE ALL ON FUNCTION public.is_current_user_banned() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_current_user_banned()
  TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 4. Audit log: table, RLS, and triggers for credits / admin actions.
--    Installed BEFORE the section 5 backfills so the remediation is audited.
--    old_data/new_data are whitelisted subsets (no email/phone/message body,
--    no Stripe identifiers). actor_id/target_user_id have no FK on purpose:
--    audit rows must survive profile deletion.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID,
  actor_role TEXT,
  action TEXT NOT NULL,
  table_name TEXT NOT NULL,
  record_id TEXT,
  target_user_id UUID,
  old_data JSONB,
  new_data JSONB,
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_log_created
  ON public.admin_audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_actor
  ON public.admin_audit_log (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_target
  ON public.admin_audit_log (target_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_record
  ON public.admin_audit_log (table_name, record_id, created_at DESC);

ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_audit_log FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.admin_audit_log TO authenticated;
GRANT SELECT, INSERT ON public.admin_audit_log TO service_role;

DROP POLICY IF EXISTS admin_audit_log_select_admin ON public.admin_audit_log;
CREATE POLICY admin_audit_log_select_admin ON public.admin_audit_log
  FOR SELECT TO authenticated
  USING (public.is_admin());
-- No INSERT/UPDATE/DELETE policy for authenticated: rows are written only by
-- the SECURITY DEFINER trigger below (or service_role), and cannot be edited
-- or deleted through the API.

COMMENT ON TABLE public.admin_audit_log IS
  'Append-only audit of credit changes and admin/moderation actions. '
  'Written by trigger; readable by admins only.';

CREATE OR REPLACE FUNCTION public.audit_sensitive_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_old_full JSONB;
  v_new_full JSONB;
  v_old_data JSONB;
  v_new_data JSONB;
  v_actor UUID := auth.uid();
  v_action TEXT;
  v_record_id TEXT;
  v_target_user_id UUID;
  v_metadata JSONB := '{}'::JSONB;
BEGIN
  IF TG_OP <> 'INSERT' THEN v_old_full := to_jsonb(OLD); END IF;
  IF TG_OP <> 'DELETE' THEN v_new_full := to_jsonb(NEW); END IF;

  -- Filtering: keep the log to credit/admin/moderation events, not every
  -- profile edit, owner pause, or cron promotion expiry.
  IF TG_TABLE_NAME = 'profiles' AND TG_OP = 'UPDATE' THEN
    IF v_old_full->'credits'    IS NOT DISTINCT FROM v_new_full->'credits'
       AND v_old_full->'is_admin'  IS NOT DISTINCT FROM v_new_full->'is_admin'
       AND v_old_full->'is_banned' IS NOT DISTINCT FROM v_new_full->'is_banned'
       AND v_old_full->'is_verified' IS NOT DISTINCT FROM v_new_full->'is_verified'
    THEN
      RETURN NULL;
    END IF;
  ELSIF TG_TABLE_NAME = 'ads' AND TG_OP = 'UPDATE' THEN
    IF NOT (
      -- Moderation/activation changes by an admin or by the system
      -- (migration backfill, ban cascade, service-role deactivation).
      ((v_old_full->'moderation_status' IS DISTINCT FROM v_new_full->'moderation_status'
        OR v_old_full->'is_active' IS DISTINCT FROM v_new_full->'is_active'
        OR v_old_full->'age' IS DISTINCT FROM v_new_full->'age')
       AND (v_actor IS NULL OR public.is_admin()))
      -- Promotion changes only when an admin makes them (not cron expiry,
      -- not the owner buying a boost; the credit debit is audited via
      -- the profiles.credits trigger).
      OR ((v_old_full->'is_premium' IS DISTINCT FROM v_new_full->'is_premium'
           OR v_old_full->'is_sponsored' IS DISTINCT FROM v_new_full->'is_sponsored'
           OR v_old_full->'premium_until' IS DISTINCT FROM v_new_full->'premium_until'
           OR v_old_full->'vetrina_until' IS DISTINCT FROM v_new_full->'vetrina_until'
           OR v_old_full->'vetrina_scheduled_at' IS DISTINCT FROM v_new_full->'vetrina_scheduled_at')
          AND public.is_admin())
    ) THEN
      RETURN NULL;
    END IF;
  ELSIF TG_TABLE_NAME = 'transactions' AND TG_OP = 'UPDATE' THEN
    IF v_old_full->'status'  IS NOT DISTINCT FROM v_new_full->'status'
       AND v_old_full->'credits' IS NOT DISTINCT FROM v_new_full->'credits'
       AND v_old_full->'amount'  IS NOT DISTINCT FROM v_new_full->'amount'
    THEN
      RETURN NULL;
    END IF;
  END IF;

  -- Whitelisted snapshots.
  IF TG_TABLE_NAME = 'profiles' THEN
    v_old_data := CASE WHEN v_old_full IS NULL THEN NULL ELSE jsonb_build_object(
      'id', v_old_full->'id', 'credits', v_old_full->'credits',
      'is_admin', v_old_full->'is_admin', 'is_banned', v_old_full->'is_banned',
      'is_verified', v_old_full->'is_verified',
      'banned_at', v_old_full->'banned_at', 'ban_reason', v_old_full->'ban_reason',
      'subscription_tier', v_old_full->'subscription_tier',
      'has_paid', v_old_full->'has_paid') END;
    v_new_data := CASE WHEN v_new_full IS NULL THEN NULL ELSE jsonb_build_object(
      'id', v_new_full->'id', 'credits', v_new_full->'credits',
      'is_admin', v_new_full->'is_admin', 'is_banned', v_new_full->'is_banned',
      'is_verified', v_new_full->'is_verified',
      'banned_at', v_new_full->'banned_at', 'ban_reason', v_new_full->'ban_reason',
      'subscription_tier', v_new_full->'subscription_tier',
      'has_paid', v_new_full->'has_paid') END;
    v_target_user_id := COALESCE(v_new_full->>'id', v_old_full->>'id')::UUID;
    IF (v_old_full->>'credits') IS NOT NULL
       AND (v_new_full->>'credits') IS NOT NULL THEN
      v_metadata := jsonb_build_object(
        'credits_delta',
        (v_new_full->>'credits')::BIGINT - (v_old_full->>'credits')::BIGINT);
    END IF;
  ELSIF TG_TABLE_NAME = 'ads' THEN
    v_old_data := CASE WHEN v_old_full IS NULL THEN NULL ELSE jsonb_build_object(
      'id', v_old_full->'id', 'user_id', v_old_full->'user_id',
      'age', v_old_full->'age', 'is_active', v_old_full->'is_active',
      'moderation_status', v_old_full->'moderation_status',
      'moderation_reason', v_old_full->'moderation_reason',
      'moderated_by', v_old_full->'moderated_by',
      'is_premium', v_old_full->'is_premium',
      'is_sponsored', v_old_full->'is_sponsored',
      'premium_until', v_old_full->'premium_until',
      'vetrina_until', v_old_full->'vetrina_until',
      'vetrina_scheduled_at', v_old_full->'vetrina_scheduled_at',
      'boost_type', v_old_full->'boost_type',
      'boost_end_at', v_old_full->'boost_end_at',
      'boosted_until', v_old_full->'boosted_until') END;
    v_new_data := CASE WHEN v_new_full IS NULL THEN NULL ELSE jsonb_build_object(
      'id', v_new_full->'id', 'user_id', v_new_full->'user_id',
      'age', v_new_full->'age', 'is_active', v_new_full->'is_active',
      'moderation_status', v_new_full->'moderation_status',
      'moderation_reason', v_new_full->'moderation_reason',
      'moderated_by', v_new_full->'moderated_by',
      'is_premium', v_new_full->'is_premium',
      'is_sponsored', v_new_full->'is_sponsored',
      'premium_until', v_new_full->'premium_until',
      'vetrina_until', v_new_full->'vetrina_until',
      'vetrina_scheduled_at', v_new_full->'vetrina_scheduled_at',
      'boost_type', v_new_full->'boost_type',
      'boost_end_at', v_new_full->'boost_end_at',
      'boosted_until', v_new_full->'boosted_until') END;
    v_target_user_id := COALESCE(v_new_full->>'user_id', v_old_full->>'user_id')::UUID;
  ELSIF TG_TABLE_NAME = 'transactions' THEN
    v_old_data := CASE WHEN v_old_full IS NULL THEN NULL ELSE jsonb_build_object(
      'id', v_old_full->'id', 'user_id', v_old_full->'user_id',
      'amount', v_old_full->'amount', 'credits', v_old_full->'credits',
      'status', v_old_full->'status') END;
    v_new_data := CASE WHEN v_new_full IS NULL THEN NULL ELSE jsonb_build_object(
      'id', v_new_full->'id', 'user_id', v_new_full->'user_id',
      'amount', v_new_full->'amount', 'credits', v_new_full->'credits',
      'status', v_new_full->'status') END;
    v_target_user_id := COALESCE(v_new_full->>'user_id', v_old_full->>'user_id')::UUID;
  ELSIF TG_TABLE_NAME = 'support_messages' THEN
    -- Never copy the message body into the audit log.
    v_old_data := CASE WHEN v_old_full IS NULL THEN NULL ELSE jsonb_build_object(
      'id', v_old_full->'id', 'user_id', v_old_full->'user_id',
      'is_read', v_old_full->'is_read', 'created_at', v_old_full->'created_at') END;
    v_new_data := CASE WHEN v_new_full IS NULL THEN NULL ELSE jsonb_build_object(
      'id', v_new_full->'id', 'user_id', v_new_full->'user_id',
      'is_read', v_new_full->'is_read', 'created_at', v_new_full->'created_at') END;
    v_target_user_id := COALESCE(v_new_full->>'user_id', v_old_full->>'user_id')::UUID;
  ELSE
    -- credit_transactions, categories, cities: no sensitive columns.
    v_old_data := v_old_full;
    v_new_data := v_new_full;
    v_target_user_id := COALESCE(v_new_full->>'user_id', v_old_full->>'user_id')::UUID;
  END IF;

  v_record_id := COALESCE(
    v_new_full->>'id', v_old_full->>'id',
    v_new_full->>'slug', v_old_full->>'slug',
    v_new_full->>'name', v_old_full->>'name');
  v_action := TG_TABLE_NAME || '.' || lower(TG_OP);

  INSERT INTO public.admin_audit_log (
    actor_id, actor_role, action, table_name, record_id,
    target_user_id, old_data, new_data, metadata
  ) VALUES (
    v_actor,
    COALESCE(NULLIF(auth.role(), ''), current_user),
    v_action,
    TG_TABLE_NAME,
    v_record_id,
    v_target_user_id,
    v_old_data,
    v_new_data,
    v_metadata
  );

  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.audit_sensitive_changes()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS audit_profiles_sensitive ON public.profiles;
CREATE TRIGGER audit_profiles_sensitive
  AFTER UPDATE OF credits, is_admin, is_banned, is_verified ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_changes();

DROP TRIGGER IF EXISTS audit_ads_moderation ON public.ads;
CREATE TRIGGER audit_ads_moderation
  AFTER UPDATE OF is_active, moderation_status, age, is_premium, is_sponsored,
    premium_until, vetrina_until, vetrina_scheduled_at
  ON public.ads
  FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_changes();

DROP TRIGGER IF EXISTS audit_credit_transactions ON public.credit_transactions;
CREATE TRIGGER audit_credit_transactions
  AFTER INSERT OR UPDATE OR DELETE ON public.credit_transactions
  FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_changes();

DROP TRIGGER IF EXISTS audit_transactions ON public.transactions;
CREATE TRIGGER audit_transactions
  AFTER UPDATE OF status, credits, amount ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_changes();

DROP TRIGGER IF EXISTS audit_categories ON public.categories;
CREATE TRIGGER audit_categories
  AFTER INSERT OR UPDATE OR DELETE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_changes();

DROP TRIGGER IF EXISTS audit_cities ON public.cities;
CREATE TRIGGER audit_cities
  AFTER INSERT OR UPDATE OR DELETE ON public.cities
  FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_changes();

DROP TRIGGER IF EXISTS audit_support_messages ON public.support_messages;
CREATE TRIGGER audit_support_messages
  AFTER UPDATE OR DELETE ON public.support_messages
  FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_changes();

-- ----------------------------------------------------------------------------
-- 5. One-time remediation + adult-age CHECK
-- ----------------------------------------------------------------------------
-- Quarantine ads that cannot prove an adult age. The stored under-18 value
-- is preserved in admin_audit_log.old_data (trigger above) and then nulled
-- so the CHECK constraint below can be validated instead of left NOT VALID.
-- The guard trigger in section 6 additionally rejects age NULL on INSERT and
-- on any activation, so NULL cannot be used to publish.
UPDATE public.ads
SET is_active = FALSE,
    moderation_status = 'blocked',
    moderation_reason = 'age_missing_or_under_18',
    moderated_at = NOW(),
    age = NULL
WHERE age IS NULL OR age < 18;

-- Historically inactive ads: no record of who deactivated them, so treat
-- them as admin-blocked until an admin reactivates (which auto-approves).
UPDATE public.ads
SET moderation_status = 'blocked',
    moderation_reason = COALESCE(moderation_reason, 'preexisting_inactive_ad'),
    moderated_at = COALESCE(moderated_at, NOW())
WHERE is_active IS NOT TRUE
  AND moderation_status = 'approved';

ALTER TABLE public.ads ALTER COLUMN age DROP DEFAULT;

ALTER TABLE public.ads
  DROP CONSTRAINT IF EXISTS ads_age_at_least_18;
ALTER TABLE public.ads
  ADD CONSTRAINT ads_age_at_least_18
  CHECK (age IS NULL OR age >= 18);

COMMENT ON CONSTRAINT ads_age_at_least_18 ON public.ads IS
  'Stored age must be adult. NULL is only tolerated for historical '
  'quarantined rows; the zz_p0_ad_guard trigger requires age >= 18 on '
  'INSERT and on activation.';

-- ----------------------------------------------------------------------------
-- 6. Guards: profile privileged fields (incl. ban), ban cascade, ad
--    moderation/ban/age, message/conversation ban.
--
--    Actor classification in the SECURITY DEFINER guards uses the JWT claims
--    (auth.uid()/auth.role()), not current_user, so that:
--      * AdminPanel (authenticated admin JWT)  -> admin path;
--      * Express server / Edge Functions using the service_role key
--        (auth.role() = 'service_role', no user id) -> trusted path, which
--        still cannot reactivate a blocked ad unless the same UPDATE also
--        sets moderation_status = 'approved' explicitly;
--      * pg_cron / direct SQL (no JWT) -> trusted path;
--      * purchase_ad_boost (SECURITY DEFINER, owner JWT present) -> owner
--        path, so a banned owner or a blocked ad cannot buy promotion.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND current_user NOT IN ('postgres', 'service_role')
     AND NOT public.is_admin()
     AND (
       NEW.id IS DISTINCT FROM OLD.id OR
       NEW.email IS DISTINCT FROM OLD.email OR
       NEW.is_admin IS DISTINCT FROM OLD.is_admin OR
       NEW.is_banned IS DISTINCT FROM OLD.is_banned OR
       NEW.banned_at IS DISTINCT FROM OLD.banned_at OR
       NEW.ban_reason IS DISTINCT FROM OLD.ban_reason OR
       NEW.banned_by IS DISTINCT FROM OLD.banned_by OR
       NEW.is_verified IS DISTINCT FROM OLD.is_verified OR
       NEW.is_premium IS DISTINCT FROM OLD.is_premium OR
       NEW.credits IS DISTINCT FROM OLD.credits OR
       NEW.subscription_tier IS DISTINCT FROM OLD.subscription_tier OR
       NEW.has_paid IS DISTINCT FROM OLD.has_paid OR
       NEW.ads_count IS DISTINCT FROM OLD.ads_count OR
       NEW.auto_renewal IS DISTINCT FROM OLD.auto_renewal OR
       NEW.created_at IS DISTINCT FROM OLD.created_at
     )
  THEN
    RAISE EXCEPTION 'Non puoi modificare i campi riservati del profilo'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_privileged_fields ON public.profiles;
CREATE TRIGGER protect_profile_privileged_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileged_fields();

CREATE OR REPLACE FUNCTION public.stamp_profile_ban()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.is_banned IS DISTINCT FROM OLD.is_banned THEN
    IF auth.uid() IS NOT NULL
       AND COALESCE(auth.role(), '') <> 'service_role'
       AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Solo un amministratore può bannare o sbannare un utente'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.is_banned THEN
      -- A banned admin could simply unban themselves through the admin
      -- profile policy, so refuse to ban an admin from the API: remove
      -- is_admin first (or ban via service_role/SQL, accepting that the
      -- same caveat applies until is_admin is removed).
      IF COALESCE(OLD.is_admin, FALSE) AND auth.uid() IS NOT NULL THEN
        RAISE EXCEPTION 'Rimuovi prima i privilegi admin, poi banna l''utente'
          USING ERRCODE = '42501';
      END IF;
      NEW.banned_at := NOW();
      NEW.banned_by := auth.uid();
      NEW.ban_reason := NULLIF(BTRIM(COALESCE(NEW.ban_reason, '')), '');
    ELSE
      NEW.banned_at := NULL;
      NEW.banned_by := NULL;
      NEW.ban_reason := NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.stamp_profile_ban()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zz_p0_stamp_profile_ban ON public.profiles;
CREATE TRIGGER zz_p0_stamp_profile_ban
  BEFORE UPDATE OF is_banned ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.stamp_profile_ban();

CREATE OR REPLACE FUNCTION public.deactivate_ads_on_ban()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF COALESCE(OLD.is_banned, FALSE) = FALSE AND NEW.is_banned THEN
    UPDATE public.ads
    SET is_active = FALSE,
        moderation_status = 'blocked',
        moderation_reason = 'account_banned',
        moderated_at = NOW(),
        moderated_by = auth.uid()
    WHERE user_id = NEW.id
      AND (COALESCE(is_active, FALSE) OR moderation_status <> 'blocked');
  END IF;
  -- Unbanning deliberately does NOT reactivate ads: an admin reviews and
  -- reactivates them individually.
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.deactivate_ads_on_ban()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zz_p0_deactivate_ads_on_ban ON public.profiles;
CREATE TRIGGER zz_p0_deactivate_ads_on_ban
  AFTER UPDATE OF is_banned ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.deactivate_ads_on_ban();

-- Named zz_* so it runs after protect_ad_privileged_fields (which forces
-- user_id = auth.uid() on INSERT) and the photo-limit trigger.
CREATE OR REPLACE FUNCTION public.enforce_ad_moderation_ban_age()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor UUID := auth.uid();
  v_role TEXT := COALESCE(auth.role(), '');
  v_is_admin BOOLEAN := public.is_admin();
  v_is_trusted BOOLEAN :=
    v_role = 'service_role' OR (v_actor IS NULL AND v_role = '');
  v_owner_banned BOOLEAN := FALSE;
BEGIN
  IF NEW.user_id IS NOT NULL THEN
    v_owner_banned := public.is_banned_user(NEW.user_id);
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.age IS NULL OR NEW.age < 18 THEN
      RAISE EXCEPTION 'L''età dichiarata nell''annuncio deve essere di almeno 18 anni'
        USING ERRCODE = '22023';
    END IF;
    IF v_owner_banned THEN
      RAISE EXCEPTION 'Account sospeso: non puoi pubblicare annunci'
        USING ERRCODE = '42501';
    END IF;
    IF NOT v_is_admin AND NOT v_is_trusted THEN
      NEW.moderation_status := 'approved';
      NEW.moderation_reason := NULL;
      NEW.moderated_at := NULL;
      NEW.moderated_by := NULL;
    END IF;
    NEW.moderation_status := COALESCE(NEW.moderation_status, 'approved');
    IF NEW.moderation_status = 'blocked' THEN
      NEW.is_active := FALSE;
      NEW.moderated_at := COALESCE(NEW.moderated_at, NOW());
      NEW.moderated_by := COALESCE(NEW.moderated_by, v_actor);
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE: an active ad must always carry an adult age, whoever edits it.
  IF NEW.is_active IS TRUE AND (NEW.age IS NULL OR NEW.age < 18) THEN
    RAISE EXCEPTION 'L''età dichiarata nell''annuncio deve essere di almeno 18 anni'
      USING ERRCODE = '22023';
  END IF;

  -- Nobody reactivates a banned owner's ad; a banned owner cannot edit or
  -- promote their own ads either (deleting them stays allowed).
  IF v_owner_banned
     AND COALESCE(OLD.is_active, FALSE) = FALSE
     AND NEW.is_active IS TRUE THEN
    RAISE EXCEPTION 'Account sospeso: annuncio non riattivabile'
      USING ERRCODE = '42501';
  END IF;
  IF v_actor IS NOT NULL AND v_actor = OLD.user_id
     AND v_owner_banned AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Account sospeso: non puoi modificare o promuovere annunci'
      USING ERRCODE = '42501';
  END IF;

  -- Owner buying promotion (purchase_ad_boost runs with the owner JWT) for
  -- a moderation-blocked ad would burn credits on an invisible ad.
  IF v_actor IS NOT NULL AND v_actor = OLD.user_id AND NOT v_is_admin
     AND OLD.moderation_status = 'blocked'
     AND (NEW.is_premium IS DISTINCT FROM OLD.is_premium
          OR NEW.is_sponsored IS DISTINCT FROM OLD.is_sponsored
          OR NEW.premium_until IS DISTINCT FROM OLD.premium_until
          OR NEW.vetrina_until IS DISTINCT FROM OLD.vetrina_until
          OR NEW.boosted_until IS DISTINCT FROM OLD.boosted_until) THEN
    RAISE EXCEPTION 'Annuncio bloccato dalla moderazione: promozione non consentita'
      USING ERRCODE = '42501';
  END IF;

  IF v_is_admin THEN
    IF NEW.moderation_status IS DISTINCT FROM OLD.moderation_status THEN
      NEW.moderated_at := NOW();
      NEW.moderated_by := v_actor;
      IF NEW.moderation_status = 'blocked' THEN
        NEW.is_active := FALSE;
        NEW.moderation_reason :=
          COALESCE(NULLIF(NEW.moderation_reason, ''), 'admin_blocked');
      ELSE
        NEW.moderation_reason := NULL;
      END IF;
    ELSIF COALESCE(NEW.is_active, FALSE) = FALSE
          AND OLD.moderation_status = 'approved' THEN
      -- Covers the existing AdminPanel paths, which only set is_active:
      -- toggle off, and bulk "deactivate all ads of this user" (including
      -- ads that were already inactive but still owner-reactivatable).
      NEW.moderation_status := 'blocked';
      NEW.moderation_reason :=
        COALESCE(NULLIF(NEW.moderation_reason, ''), 'admin_deactivated');
      NEW.moderated_at := NOW();
      NEW.moderated_by := v_actor;
    ELSIF COALESCE(OLD.is_active, FALSE) = FALSE
          AND NEW.is_active IS TRUE THEN
      -- AdminPanel toggle on = unblock + reactivate in one action.
      NEW.moderation_status := 'approved';
      NEW.moderation_reason := NULL;
      NEW.moderated_at := NOW();
      NEW.moderated_by := v_actor;
    END IF;
    IF NEW.moderation_status = 'blocked' THEN
      NEW.is_active := FALSE;
    END IF;
    RETURN NEW;
  END IF;

  IF v_is_trusted THEN
    IF NEW.moderation_status IS DISTINCT FROM OLD.moderation_status THEN
      -- Explicit moderation change by backend/SQL: honour it (this is the
      -- only service-role way to unblock: set moderation_status='approved'
      -- in the same UPDATE, optionally with is_active=TRUE).
      IF NEW.moderated_at IS NOT DISTINCT FROM OLD.moderated_at THEN
        NEW.moderated_at := NOW();
      END IF;
      IF NEW.moderated_by IS NOT DISTINCT FROM OLD.moderated_by THEN
        NEW.moderated_by := v_actor;
      END IF;
      IF NEW.moderation_status = 'approved' THEN
        NEW.moderation_reason := NULL;
      ELSE
        NEW.moderation_reason :=
          COALESCE(NULLIF(NEW.moderation_reason, ''), 'service_blocked');
      END IF;
    ELSIF OLD.moderation_status = 'blocked' AND NEW.is_active IS TRUE THEN
      -- Closes the owner-reactivation bypass through the Express server,
      -- which updates ads with the service_role key and allows is_active.
      RAISE EXCEPTION 'Annuncio bloccato dalla moderazione: serve lo sblocco esplicito di un amministratore'
        USING ERRCODE = '42501';
    ELSIF COALESCE(OLD.is_active, FALSE)
          AND COALESCE(NEW.is_active, FALSE) = FALSE THEN
      -- Backend deactivation is treated as moderation: the owner cannot
      -- undo it. (Cron/views/rating updates never flip is_active.)
      NEW.moderation_status := 'blocked';
      NEW.moderation_reason :=
        COALESCE(NULLIF(NEW.moderation_reason, ''), 'service_deactivated');
      NEW.moderated_at := NOW();
      NEW.moderated_by := v_actor;
    END IF;
    IF NEW.moderation_status = 'blocked' THEN
      NEW.is_active := FALSE;
    END IF;
    RETURN NEW;
  END IF;

  -- Owner / any other authenticated or anon actor.
  IF NEW.moderation_status IS DISTINCT FROM OLD.moderation_status
     OR NEW.moderation_reason IS DISTINCT FROM OLD.moderation_reason
     OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
     OR NEW.moderated_by IS DISTINCT FROM OLD.moderated_by THEN
    RAISE EXCEPTION 'Non puoi modificare lo stato di moderazione dell''annuncio'
      USING ERRCODE = '42501';
  END IF;
  IF OLD.moderation_status = 'blocked' AND NEW.is_active IS TRUE THEN
    RAISE EXCEPTION 'Annuncio disattivato dall''amministrazione: non puoi riattivarlo'
      USING ERRCODE = '42501';
  END IF;
  IF OLD.moderation_status = 'blocked' THEN
    NEW.is_active := FALSE;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_ad_moderation_ban_age()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zz_p0_ad_guard ON public.ads;
CREATE TRIGGER zz_p0_ad_guard
  BEFORE INSERT OR UPDATE ON public.ads
  FOR EACH ROW EXECUTE FUNCTION public.enforce_ad_moderation_ban_age();

CREATE OR REPLACE FUNCTION public.enforce_message_ban()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.sender_id IS NOT NULL AND public.is_banned_user(NEW.sender_id) THEN
    RAISE EXCEPTION 'Account sospeso: non puoi inviare messaggi'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.receiver_id IS NOT NULL
     AND public.is_banned_user(NEW.receiver_id)
     AND NOT public.is_admin()
     AND COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Il destinatario è sospeso'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_message_ban()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zz_p0_message_ban_guard ON public.messages;
CREATE TRIGGER zz_p0_message_ban_guard
  BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.enforce_message_ban();

CREATE OR REPLACE FUNCTION public.enforce_conversation_ban()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF public.is_banned_user(NEW.buyer_id)
       OR public.is_banned_user(NEW.seller_id) THEN
      RAISE EXCEPTION 'Account sospeso: conversazione non consentita'
        USING ERRCODE = '42501';
    END IF;
  ELSIF auth.uid() IS NOT NULL
        AND public.is_banned_user(auth.uid())
        AND NOT public.is_admin() THEN
    -- Direct conversation edits by a banned participant. The
    -- touch_conversation_from_message trigger runs with the (non-banned)
    -- sender's JWT, so legitimate message flow is unaffected.
    RAISE EXCEPTION 'Account sospeso: non puoi modificare conversazioni'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_conversation_ban()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zz_p0_conversation_ban_guard ON public.conversations;
CREATE TRIGGER zz_p0_conversation_ban_guard
  BEFORE INSERT OR UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.enforce_conversation_ban();

-- ----------------------------------------------------------------------------
-- 7. RLS: categories / cities / support_messages (canonical, idempotent),
--    plus ban-aware policies for profiles / ads / messages / conversations.
--    Triggers above remain the hard enforcement even if an unknown legacy
--    permissive policy survives on ads/messages/conversations; for the three
--    tables in scope here every existing policy is dropped and recreated.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_policy RECORD;
BEGIN
  FOR v_policy IN
    SELECT tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('categories', 'cities', 'support_messages')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I',
                   v_policy.policyname, v_policy.tablename);
  END LOOP;
END;
$$;

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.categories FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.categories TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.categories TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories TO service_role;

CREATE POLICY categories_public_read ON public.categories
  FOR SELECT TO anon, authenticated
  USING (TRUE);
CREATE POLICY categories_admin_write ON public.categories
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

REVOKE ALL ON public.cities FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.cities TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.cities TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cities TO service_role;

CREATE POLICY cities_public_read ON public.cities
  FOR SELECT TO anon, authenticated
  USING (TRUE);
CREATE POLICY cities_admin_write ON public.cities
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

REVOKE ALL ON public.support_messages FROM PUBLIC, anon, authenticated;
GRANT INSERT, SELECT, UPDATE ON public.support_messages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.support_messages TO service_role;

-- Banned users may still open a support ticket (appeal channel); they just
-- cannot publish or message other users.
CREATE POLICY support_messages_insert_own ON public.support_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND char_length(message) BETWEEN 3 AND 2000
    AND COALESCE(is_read, FALSE) = FALSE
  );
CREATE POLICY support_messages_select_admin ON public.support_messages
  FOR SELECT TO authenticated
  USING (public.is_admin());
CREATE POLICY support_messages_update_admin ON public.support_messages
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
-- No DELETE policy: tickets are not deletable through the API.

-- Profiles: own/admin read+update (recreated so this migration does not
-- depend on the hardening policies still being present), and a
-- self-registered profile can never start banned (or admin etc.).
DROP POLICY IF EXISTS profiles_select_secure ON public.profiles;
CREATE POLICY profiles_select_secure ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS profiles_update_secure ON public.profiles;
CREATE POLICY profiles_update_secure ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS profiles_insert_secure ON public.profiles;
CREATE POLICY profiles_insert_secure ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND COALESCE(is_admin, FALSE) = FALSE
    AND COALESCE(is_banned, FALSE) = FALSE
    AND banned_at IS NULL
    AND ban_reason IS NULL
    AND banned_by IS NULL
    AND COALESCE(is_verified, FALSE) = FALSE
    AND COALESCE(is_premium, FALSE) = FALSE
    AND COALESCE(credits, 0) = 0
    AND COALESCE(subscription_tier, 'free') = 'free'
    AND COALESCE(has_paid, FALSE) = FALSE
    AND COALESCE(ads_count, 0) = 0
    AND COALESCE(auto_renewal, FALSE) = FALSE
  );

-- Ads: public visibility requires active + approved + adult age; publishing
-- and owner edits require a non-banned account.
DROP POLICY IF EXISTS ads_select_secure ON public.ads;
CREATE POLICY ads_select_secure ON public.ads
  FOR SELECT TO anon, authenticated
  USING (
    (COALESCE(is_active, FALSE)
     AND moderation_status = 'approved'
     AND age >= 18)
    OR auth.uid() = user_id
    OR public.is_admin()
  );

DROP POLICY IF EXISTS ads_insert_secure ON public.ads;
CREATE POLICY ads_insert_secure ON public.ads
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND NOT public.is_current_user_banned()
    AND moderation_status = 'approved'
    AND age >= 18
  );

DROP POLICY IF EXISTS ads_update_secure ON public.ads;
CREATE POLICY ads_update_secure ON public.ads
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (
    (auth.uid() = user_id AND NOT public.is_current_user_banned())
    OR public.is_admin()
  );

DROP POLICY IF EXISTS ads_delete_secure ON public.ads;
CREATE POLICY ads_delete_secure ON public.ads
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

-- Messages / conversations: same participant rules as before, plus ban.
DROP POLICY IF EXISTS messages_select_secure ON public.messages;
CREATE POLICY messages_select_secure ON public.messages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.conversations AS conversation
      WHERE conversation.id = conversation_id
        AND auth.uid() IN (conversation.buyer_id, conversation.seller_id)
    )
    OR (conversation_id IS NULL AND auth.uid() IN (sender_id, receiver_id))
  );

DROP POLICY IF EXISTS messages_insert_secure ON public.messages;
CREATE POLICY messages_insert_secure ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND NOT public.is_current_user_banned()
    AND char_length(COALESCE(content, '')) BETWEEN 1 AND 2000
    AND EXISTS (
      SELECT 1
      FROM public.conversations AS conversation
      WHERE conversation.id = conversation_id
        AND auth.uid() IN (conversation.buyer_id, conversation.seller_id)
    )
  );

DROP POLICY IF EXISTS conversations_select_secure ON public.conversations;
CREATE POLICY conversations_select_secure ON public.conversations
  FOR SELECT TO authenticated
  USING (auth.uid() IN (buyer_id, seller_id) OR public.is_admin());

DROP POLICY IF EXISTS conversations_insert_secure ON public.conversations;
CREATE POLICY conversations_insert_secure ON public.conversations
  FOR INSERT TO authenticated
  WITH CHECK (
    buyer_id = auth.uid()
    AND NOT public.is_current_user_banned()
    AND buyer_id <> seller_id
    AND EXISTS (
      SELECT 1 FROM public.ads AS advertisement
      WHERE advertisement.id = ad_id
        AND advertisement.user_id = seller_id
        AND advertisement.is_active = TRUE
        AND advertisement.moderation_status = 'approved'
    )
  );

DROP POLICY IF EXISTS conversations_update_secure ON public.conversations;
CREATE POLICY conversations_update_secure ON public.conversations
  FOR UPDATE TO authenticated
  USING (auth.uid() IN (buyer_id, seller_id) OR public.is_admin())
  WITH CHECK (
    (auth.uid() IN (buyer_id, seller_id)
     AND NOT public.is_current_user_banned())
    OR public.is_admin()
  );

-- ----------------------------------------------------------------------------
-- 8. Expired-boost cron repair.
--
--    History: 20260712210821 scheduled an inline UPDATE every 15 minutes
--    that cleared boost/vetrina fields. 20260713180000 replaced it with
--    expire_boosts() honouring independent premium_until / vetrina_until
--    expiries, revoked EXECUTE from authenticated, and rescheduled the job
--    every 5 minutes as SELECT public.expire_boosts(). Then
--    20260714000000 REGRESSED expire_boosts() to the old clearing logic:
--    it ignores premium_until/vetrina_until, wipes vetrina_scheduled_at
--    (killing future-scheduled Vetrina) and forces is_premium/is_sponsored
--    FALSE even while an independent promotion is still paid and running,
--    and re-granted EXECUTE to authenticated. The */5 cron job from
--    20260713180000 is still calling that regressed function.
--
--    Fix: restore the independent-expiry logic, check the JWT role instead
--    of current_user (inside a SECURITY DEFINER function current_user is
--    the function owner, so the old check never actually restricted
--    callers), grant EXECUTE to service_role only, and idempotently
--    reschedule exactly one 'expire-ad-boosts' job every 5 minutes.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.expire_boosts()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_changed INTEGER;
BEGIN
  -- Allowed: service_role RPC, pg_cron / direct SQL (no JWT), or an admin.
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND NOT (auth.uid() IS NULL AND COALESCE(auth.role(), '') = '')
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Non autorizzato' USING ERRCODE = '42501';
  END IF;

  UPDATE public.ads
  SET is_premium = COALESCE(premium_until > NOW(), FALSE),
      is_sponsored = COALESCE(
        vetrina_scheduled_at <= NOW() AND vetrina_until > NOW(), FALSE),
      is_boosted = COALESCE(premium_until > NOW(), FALSE)
        OR COALESCE(
          vetrina_scheduled_at <= NOW() AND vetrina_until > NOW(), FALSE),
      boosted_until = CASE
        WHEN COALESCE(premium_until > NOW(), FALSE)
          OR COALESCE(vetrina_until > NOW(), FALSE)
        THEN GREATEST(
          COALESCE(premium_until, '-infinity'::TIMESTAMPTZ),
          COALESCE(vetrina_until, '-infinity'::TIMESTAMPTZ))
        ELSE NULL
      END,
      updated_at = NOW()
  WHERE is_premium IS DISTINCT FROM COALESCE(premium_until > NOW(), FALSE)
     OR is_sponsored IS DISTINCT FROM COALESCE(
          vetrina_scheduled_at <= NOW() AND vetrina_until > NOW(), FALSE)
     OR is_boosted IS DISTINCT FROM (
          COALESCE(premium_until > NOW(), FALSE)
          OR COALESCE(
            vetrina_scheduled_at <= NOW() AND vetrina_until > NOW(), FALSE))
     OR (boosted_until IS NOT NULL AND boosted_until <= NOW());

  GET DIAGNOSTICS v_changed = ROW_COUNT;
  RETURN v_changed;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_boosts()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_boosts() TO service_role;

-- Reschedule only if pg_cron is actually installed; otherwise leave a loud
-- notice instead of failing the whole migration. Dynamic SQL keeps this
-- parseable on databases without the cron schema.
DO $$
DECLARE
  v_job_id BIGINT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     AND to_regclass('cron.job') IS NOT NULL THEN
    FOR v_job_id IN
      EXECUTE 'SELECT jobid FROM cron.job WHERE jobname = $1'
      USING 'expire-ad-boosts'
    LOOP
      EXECUTE 'SELECT cron.unschedule($1)' USING v_job_id;
    END LOOP;
    EXECUTE 'SELECT cron.schedule($1, $2, $3)'
      USING 'expire-ad-boosts', '*/5 * * * *', 'SELECT public.expire_boosts();';
  ELSE
    RAISE NOTICE 'pg_cron not installed: expire_boosts() fixed but NOT scheduled. Install pg_cron and schedule ''expire-ad-boosts'' every 5 minutes.';
  END IF;
END;
$$;

-- Post-apply verification (read-only):
--   SELECT relname, relrowsecurity FROM pg_class
--    WHERE relname IN ('categories','cities','support_messages',
--                      'admin_audit_log','ads','profiles');
--   SELECT tablename, policyname, cmd, roles FROM pg_policies
--    WHERE schemaname = 'public'
--      AND tablename IN ('categories','cities','support_messages')
--    ORDER BY tablename, policyname;
--   SELECT count(*) FROM public.ads
--    WHERE is_active AND (moderation_status <> 'approved' OR age IS NULL OR age < 18);
--   SELECT jobname, schedule, command, active FROM cron.job
--    WHERE jobname = 'expire-ad-boosts';
