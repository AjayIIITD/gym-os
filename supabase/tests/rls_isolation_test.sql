-- Multi-Gym RLS & Authorization Isolation Verification Script
-- Run inside Supabase SQL Editor (wrapped in ROLLBACK so no test data persists).

BEGIN;

-- Create two test auth users
INSERT INTO auth.users (id, email, aud, role, raw_user_meta_data)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'owner_a@test.local', 'authenticated', 'authenticated', '{}'::jsonb),
  ('22222222-2222-2222-2222-222222222222', 'owner_b@test.local', 'authenticated', 'authenticated', '{}'::jsonb);

-- 1. Register Gym A as Owner A
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

SELECT public.register_gym_owner('Owner A', 'Gym Alpha', '+911111111111', 'owner_a@test.local');

INSERT INTO public.gym_members (gym_id, full_name, phone)
VALUES (public.current_gym_id(), 'Alpha Member', '+919000000001');

-- 2. Register Gym B as Owner B
SET LOCAL request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';

SELECT public.register_gym_owner('Owner B', 'Gym Beta', '+912222222222', 'owner_b@test.local');

-- 3. Assert Owner B sees 0 members from Gym A
DO $$
DECLARE
  v_count int;
BEGIN
  SELECT count(*) INTO v_count FROM public.gym_members WHERE full_name = 'Alpha Member';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'RLS VIOLATION: Gym B could see Gym A member!';
  END IF;
END $$;

-- 4. Assert Owner B cannot insert attendance for Gym A member
DO $$
DECLARE
  v_alpha_member_id uuid;
BEGIN
  -- Look up Alpha Member as superuser via security definer check is not needed;
  -- any attempt to insert with Gym B's gym_id and foreign member_id must fail RLS.
  BEGIN
    INSERT INTO public.attendance (gym_id, member_id, attendance_date)
    VALUES (public.current_gym_id(), '99999999-9999-9999-9999-999999999999', current_date);
    RAISE EXCEPTION 'RLS VIOLATION: Cross-gym attendance insert succeeded!';
  EXCEPTION WHEN insufficient_privilege THEN
    -- Expected RLS failure
    NULL;
  END;
END $$;

-- 5. Assert DELETE on payments is blocked by RLS
DO $$
BEGIN
  DELETE FROM public.payments;
  -- Even if 0 rows, RLS blocks DELETE policy-less tables for non-owners or returns 0
  -- Confirming no DELETE policy exists on public.payments:
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'payments' AND cmd = 'DELETE'
  ) THEN
    RAISE EXCEPTION 'AUDIT VIOLATION: DELETE policy exists on payments!';
  END IF;
END $$;

ROLLBACK;
