-- GYM OS - Migration 0003: Private Super Admin Portal
-- Additive only. Zero modifications to existing gym-owner tables or RLS policies.
-- Strictly excludes all financial data (payments, prices, revenue) and member PII.

-- ---------------------------------------------------------------------------
-- 1. Platform Admins Table (Isolated from gym-owner profiles)
-- ---------------------------------------------------------------------------
CREATE TABLE public.platform_admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_platform_admins_updated_at
  BEFORE UPDATE ON public.platform_admins
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;

-- Only allow an authenticated admin to read their own row; block all client mutations.
CREATE POLICY "platform_admins_select_self"
  ON public.platform_admins FOR SELECT
  TO authenticated
  USING (
    is_active = true
    AND lower(email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
    AND (user_id IS NULL OR user_id = auth.uid())
  );

-- Configurable placeholder email. Replace with your actual admin email via SQL:
-- UPDATE public.platform_admins SET email = 'your-email@example.com' WHERE email = 'admin@gymos.example';
INSERT INTO public.platform_admins (email)
VALUES ('admin@gymos.example')
ON CONFLICT (email) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 2. Super Admin Authorization Helpers
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.platform_admins pa
    WHERE pa.is_active = true
      AND lower(pa.email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
      AND (pa.user_id IS NULL OR pa.user_id = auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION public.bind_super_admin_user()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text := lower(COALESCE(auth.jwt() ->> 'email', ''));
BEGIN
  IF auth.uid() IS NULL OR v_email = '' THEN
    RETURN false;
  END IF;

  UPDATE public.platform_admins
  SET user_id = auth.uid(),
      updated_at = now()
  WHERE lower(email) = v_email
    AND is_active = true
    AND user_id IS NULL;

  RETURN public.is_super_admin();
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Super Admin Aggregate Overview RPC (Zero Financial / Zero PII)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_super_admin_overview(p_days int DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cutoff timestamptz := CASE WHEN p_days > 0 THEN now() - (p_days || ' days')::interval ELSE '1970-01-01'::timestamptz END;
  v_active_cutoff timestamptz := now() - interval '30 days';
  v_total_gyms int;
  v_active_gyms int;
  v_new_today int;
  v_new_week int;
  v_new_month int;
  v_total_members int;
  v_active_members int;
  v_inactive_members int;
  v_retained_count int;
  v_churned_count int;
  v_evaluated_count int;
  v_monthly_gyms jsonb;
  v_monthly_members jsonb;
  v_monthly_retention jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: Super Admin access required.';
  END IF;

  SELECT count(*)::int INTO v_total_gyms FROM public.gyms;

  SELECT count(*)::int INTO v_new_today
  FROM public.gyms WHERE created_at >= date_trunc('day', now());

  SELECT count(*)::int INTO v_new_week
  FROM public.gyms WHERE created_at >= date_trunc('week', now());

  SELECT count(*)::int INTO v_new_month
  FROM public.gyms WHERE created_at >= date_trunc('month', now());

  -- Active gyms = gyms with any operational record created in the last 30 days
  SELECT count(*)::int INTO v_active_gyms
  FROM public.gyms g
  WHERE EXISTS (SELECT 1 FROM public.gym_members m WHERE m.gym_id = g.id AND m.created_at >= v_active_cutoff)
     OR EXISTS (SELECT 1 FROM public.memberships ms WHERE ms.gym_id = g.id AND ms.created_at >= v_active_cutoff)
     OR EXISTS (SELECT 1 FROM public.attendance a WHERE a.gym_id = g.id AND a.created_at >= v_active_cutoff)
     OR EXISTS (SELECT 1 FROM public.registration_requests r WHERE r.gym_id = g.id AND r.created_at >= v_active_cutoff);

  SELECT
    count(*)::int,
    count(*) FILTER (WHERE status = 'active')::int,
    count(*) FILTER (WHERE status <> 'active')::int
  INTO v_total_members, v_active_members, v_inactive_members
  FROM public.gym_members
  WHERE created_at >= v_cutoff;

  -- Retention & Churn based on actual member status + latest membership history
  WITH latest_ms AS (
    SELECT DISTINCT ON (ms.member_id)
      ms.member_id,
      ms.end_date,
      ms.status AS ms_status,
      (SELECT count(*) FROM public.memberships all_ms WHERE all_ms.member_id = ms.member_id AND all_ms.status <> 'cancelled') AS plan_count
    FROM public.memberships ms
    WHERE ms.status <> 'cancelled'
    ORDER BY ms.member_id, ms.end_date DESC
  ),
  member_eval AS (
    SELECT
      m.id,
      m.status AS member_status,
      lm.end_date,
      lm.ms_status,
      COALESCE(lm.plan_count, 0) AS plan_count
    FROM public.gym_members m
    LEFT JOIN latest_ms lm ON lm.member_id = m.id
  )
  SELECT
    count(*) FILTER (WHERE plan_count > 0 OR member_status <> 'active')::int,
    count(*) FILTER (
      WHERE member_status = 'active'
        AND ((end_date IS NOT NULL AND end_date >= current_date AND ms_status <> 'expired') OR plan_count >= 2)
    )::int,
    count(*) FILTER (
      WHERE member_status <> 'active'
        OR (end_date IS NOT NULL AND end_date < (current_date - interval '30 days'))
    )::int
  INTO v_evaluated_count, v_retained_count, v_churned_count
  FROM member_eval;

  -- Monthly gym registrations (last 6 months)
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_monthly_gyms
  FROM (
    SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, count(*)::int AS count
    FROM public.gyms
    WHERE created_at >= date_trunc('month', now()) - interval '5 months'
    GROUP BY 1
    ORDER BY 1
  ) t;

  -- Monthly new members (last 6 months)
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_monthly_members
  FROM (
    SELECT to_char(date_trunc('month', join_date), 'YYYY-MM') AS month, count(*)::int AS count
    FROM public.gym_members
    WHERE join_date >= (date_trunc('month', current_date) - interval '5 months')::date
    GROUP BY 1
    ORDER BY 1
  ) t;

  -- Monthly cohort retention (members who joined in month X and are still active with current membership or renewed)
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_monthly_retention
  FROM (
    WITH latest_ms AS (
      SELECT DISTINCT ON (member_id) member_id, end_date, status
      FROM public.memberships
      WHERE status <> 'cancelled'
      ORDER BY member_id, end_date DESC
    )
    SELECT
      to_char(date_trunc('month', m.join_date), 'YYYY-MM') AS month,
      count(*)::int AS total_joined,
      count(*) FILTER (
        WHERE m.status = 'active' AND lm.end_date >= current_date AND lm.status <> 'expired'
      )::int AS retained
    FROM public.gym_members m
    LEFT JOIN latest_ms lm ON lm.member_id = m.id
    WHERE m.join_date >= (date_trunc('month', current_date) - interval '5 months')::date
    GROUP BY 1
    ORDER BY 1
  ) t;

  RETURN jsonb_build_object(
    'total_gyms', v_total_gyms,
    'active_gyms', v_active_gyms,
    'inactive_gyms', GREATEST(0, v_total_gyms - v_active_gyms),
    'new_gyms_today', v_new_today,
    'new_gyms_week', v_new_week,
    'new_gyms_month', v_new_month,
    'total_members', v_total_members,
    'active_members', v_active_members,
    'inactive_members', v_inactive_members,
    'evaluated_members', v_evaluated_count,
    'retained_members', v_retained_count,
    'churned_members', v_churned_count,
    'retention_rate', CASE WHEN v_evaluated_count > 0 THEN round((v_retained_count::numeric / v_evaluated_count) * 100, 1) ELSE 0 END,
    'churn_rate', CASE WHEN v_evaluated_count > 0 THEN round((v_churned_count::numeric / v_evaluated_count) * 100, 1) ELSE 0 END,
    'monthly_gyms', v_monthly_gyms,
    'monthly_members', v_monthly_members,
    'monthly_retention', v_monthly_retention
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Gym-Wise Aggregate Listing RPC (No financial data, no member PII)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_super_admin_gyms()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: Super Admin access required.';
  END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_result
  FROM (
    WITH latest_ms AS (
      SELECT DISTINCT ON (member_id) member_id, end_date, status
      FROM public.memberships
      WHERE status <> 'cancelled'
      ORDER BY member_id, end_date DESC
    ),
    owner_names AS (
      SELECT DISTINCT ON (gym_id) gym_id, full_name
      FROM public.profiles
      ORDER BY gym_id, (role = 'owner') DESC, created_at ASC
    )
    SELECT
      g.id AS gym_id,
      g.name AS gym_name,
      COALESCE(o.full_name, 'Owner') AS owner_name,
      g.created_at,
      (SELECT count(*)::int FROM public.gym_members m WHERE m.gym_id = g.id) AS total_members,
      (SELECT count(*)::int FROM public.gym_members m WHERE m.gym_id = g.id AND m.status = 'active') AS active_members,
      (SELECT count(*)::int FROM public.gym_members m WHERE m.gym_id = g.id AND m.status <> 'active') AS inactive_members,
      GREATEST(
        g.created_at,
        COALESCE((SELECT max(created_at) FROM public.gym_members m WHERE m.gym_id = g.id), g.created_at),
        COALESCE((SELECT max(created_at) FROM public.memberships ms WHERE ms.gym_id = g.id), g.created_at),
        COALESCE((SELECT max(created_at) FROM public.attendance a WHERE a.gym_id = g.id), g.created_at),
        COALESCE((SELECT max(created_at) FROM public.registration_requests r WHERE r.gym_id = g.id), g.created_at)
      ) AS last_activity_at,
      (
        SELECT CASE
          WHEN count(*) = 0 THEN 0
          ELSE round(
            (count(*) FILTER (
              WHERE m.status = 'active' AND lm.end_date >= current_date AND lm.status <> 'expired'
            )::numeric / count(*)) * 100,
            1
          )
        END
        FROM public.gym_members m
        LEFT JOIN latest_ms lm ON lm.member_id = m.id
        WHERE m.gym_id = g.id
      ) AS retention_rate,
      (SELECT count(*)::int FROM public.registration_requests r WHERE r.gym_id = g.id) AS qr_registrations_count,
      (SELECT count(*)::int FROM public.attendance a WHERE a.gym_id = g.id AND a.source = 'qr') AS qr_checkins_count,
      (SELECT count(*)::int FROM public.attendance a WHERE a.gym_id = g.id AND a.source = 'manual') AS manual_checkins_count
    FROM public.gyms g
    LEFT JOIN owner_names o ON o.gym_id = g.id
    ORDER BY g.created_at DESC
  ) t;

  RETURN v_result;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Single-Gym Aggregate Detail RPC (Zero financial data, zero member PII)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_super_admin_gym_detail(p_gym_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gym public.gyms;
  v_owner_name text;
  v_total_members int;
  v_active_members int;
  v_inactive_members int;
  v_active_plans int;
  v_expired_plans int;
  v_qr_enabled boolean;
  v_qr_registrations int;
  v_approved_registrations int;
  v_qr_checkins int;
  v_manual_checkins int;
  v_last_activity timestamptz;
  v_monthly_members jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: Super Admin access required.';
  END IF;

  SELECT * INTO v_gym FROM public.gyms WHERE id = p_gym_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT full_name INTO v_owner_name
  FROM public.profiles
  WHERE gym_id = p_gym_id
  ORDER BY (role = 'owner') DESC, created_at ASC
  LIMIT 1;

  SELECT
    count(*)::int,
    count(*) FILTER (WHERE status = 'active')::int,
    count(*) FILTER (WHERE status <> 'active')::int
  INTO v_total_members, v_active_members, v_inactive_members
  FROM public.gym_members
  WHERE gym_id = p_gym_id;

  WITH latest_ms AS (
    SELECT DISTINCT ON (member_id) member_id, end_date, status
    FROM public.memberships
    WHERE gym_id = p_gym_id AND status <> 'cancelled'
    ORDER BY member_id, end_date DESC
  )
  SELECT
    count(*) FILTER (WHERE end_date >= current_date AND status <> 'expired')::int,
    count(*) FILTER (WHERE end_date < current_date OR status = 'expired')::int
  INTO v_active_plans, v_expired_plans
  FROM latest_ms;

  SELECT COALESCE(enabled, false) INTO v_qr_enabled
  FROM public.gym_registration_qr
  WHERE gym_id = p_gym_id;

  SELECT
    count(*)::int,
    count(*) FILTER (WHERE registration_status = 'approved')::int
  INTO v_qr_registrations, v_approved_registrations
  FROM public.registration_requests
  WHERE gym_id = p_gym_id;

  SELECT
    count(*) FILTER (WHERE source = 'qr')::int,
    count(*) FILTER (WHERE source = 'manual')::int
  INTO v_qr_checkins, v_manual_checkins
  FROM public.attendance
  WHERE gym_id = p_gym_id;

  v_last_activity := GREATEST(
    v_gym.created_at,
    COALESCE((SELECT max(created_at) FROM public.gym_members WHERE gym_id = p_gym_id), v_gym.created_at),
    COALESCE((SELECT max(created_at) FROM public.memberships WHERE gym_id = p_gym_id), v_gym.created_at),
    COALESCE((SELECT max(created_at) FROM public.attendance WHERE gym_id = p_gym_id), v_gym.created_at),
    COALESCE((SELECT max(created_at) FROM public.registration_requests WHERE gym_id = p_gym_id), v_gym.created_at)
  );

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_monthly_members
  FROM (
    SELECT to_char(date_trunc('month', join_date), 'YYYY-MM') AS month, count(*)::int AS count
    FROM public.gym_members
    WHERE gym_id = p_gym_id
      AND join_date >= (date_trunc('month', current_date) - interval '5 months')::date
    GROUP BY 1
    ORDER BY 1
  ) t;

  RETURN jsonb_build_object(
    'gym_id', v_gym.id,
    'gym_name', v_gym.name,
    'owner_name', COALESCE(v_owner_name, 'Owner'),
    'created_at', v_gym.created_at,
    'last_activity_at', v_last_activity,
    'total_members', v_total_members,
    'active_members', v_active_members,
    'inactive_members', v_inactive_members,
    'active_plans', COALESCE(v_active_plans, 0),
    'expired_plans', COALESCE(v_expired_plans, 0),
    'qr_registration_enabled', COALESCE(v_qr_enabled, false),
    'qr_registrations', v_qr_registrations,
    'approved_registrations', v_approved_registrations,
    'qr_checkins', v_qr_checkins,
    'manual_checkins', v_manual_checkins,
    'monthly_members', v_monthly_members
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Platform Usage Analytics RPC
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_super_admin_usage_analytics(p_days int DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cutoff timestamptz := CASE WHEN p_days > 0 THEN now() - (p_days || ' days')::interval ELSE '1970-01-01'::timestamptz END;
  v_dau_gyms int;
  v_mau_gyms int;
  v_total_attendance int;
  v_qr_attendance int;
  v_manual_attendance int;
  v_qr_registrations int;
  v_approved_registrations int;
  v_gyms_with_qr_enabled int;
  v_gyms_using_qr_attendance int;
  v_daily_attendance jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: Super Admin access required.';
  END IF;

  -- Daily active gyms (operational activity today)
  SELECT count(*)::int INTO v_dau_gyms
  FROM public.gyms g
  WHERE EXISTS (SELECT 1 FROM public.attendance a WHERE a.gym_id = g.id AND a.attendance_date = current_date)
     OR EXISTS (SELECT 1 FROM public.gym_members m WHERE m.gym_id = g.id AND m.created_at >= date_trunc('day', now()))
     OR EXISTS (SELECT 1 FROM public.memberships ms WHERE ms.gym_id = g.id AND ms.created_at >= date_trunc('day', now()));

  -- Monthly active gyms (operational activity in last 30 days)
  SELECT count(*)::int INTO v_mau_gyms
  FROM public.gyms g
  WHERE EXISTS (SELECT 1 FROM public.attendance a WHERE a.gym_id = g.id AND a.created_at >= now() - interval '30 days')
     OR EXISTS (SELECT 1 FROM public.gym_members m WHERE m.gym_id = g.id AND m.created_at >= now() - interval '30 days')
     OR EXISTS (SELECT 1 FROM public.memberships ms WHERE ms.gym_id = g.id AND ms.created_at >= now() - interval '30 days');

  SELECT
    count(*)::int,
    count(*) FILTER (WHERE source = 'qr')::int,
    count(*) FILTER (WHERE source = 'manual')::int
  INTO v_total_attendance, v_qr_attendance, v_manual_attendance
  FROM public.attendance
  WHERE created_at >= v_cutoff;

  SELECT
    count(*)::int,
    count(*) FILTER (WHERE registration_status = 'approved')::int
  INTO v_qr_registrations, v_approved_registrations
  FROM public.registration_requests
  WHERE created_at >= v_cutoff;

  SELECT count(*)::int INTO v_gyms_with_qr_enabled
  FROM public.gym_registration_qr
  WHERE enabled = true;

  SELECT count(DISTINCT gym_id)::int INTO v_gyms_using_qr_attendance
  FROM public.attendance
  WHERE source = 'qr' AND created_at >= v_cutoff;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_daily_attendance
  FROM (
    SELECT
      attendance_date::text AS date,
      count(*) FILTER (WHERE source = 'qr')::int AS qr_count,
      count(*) FILTER (WHERE source = 'manual')::int AS manual_count
    FROM public.attendance
    WHERE attendance_date >= (current_date - interval '13 days')::date
    GROUP BY attendance_date
    ORDER BY attendance_date ASC
  ) t;

  RETURN jsonb_build_object(
    'dau_gyms', v_dau_gyms,
    'mau_gyms', v_mau_gyms,
    'total_attendance', v_total_attendance,
    'qr_attendance', v_qr_attendance,
    'manual_attendance', v_manual_attendance,
    'qr_registrations', v_qr_registrations,
    'approved_registrations', v_approved_registrations,
    'gyms_with_qr_enabled', v_gyms_with_qr_enabled,
    'gyms_using_qr_attendance', v_gyms_using_qr_attendance,
    'daily_attendance', v_daily_attendance
  );
END;
$$;
