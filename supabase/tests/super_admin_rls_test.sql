-- Super Admin Authorization & Privacy Verification Script
-- Run inside Supabase SQL Editor (wrapped in ROLLBACK).

BEGIN;

INSERT INTO auth.users (id, email, aud, role, raw_user_meta_data)
VALUES
  ('33333333-3333-3333-3333-333333333333', 'normal_owner@test.local', 'authenticated', 'authenticated', '{}'::jsonb);

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","email":"normal_owner@test.local","role":"authenticated"}';

SELECT public.register_gym_owner('Normal Owner', 'Regular Gym');

-- 1. Normal gym owner must NOT be treated as Super Admin
DO $$
BEGIN
  IF public.is_super_admin() THEN
    RAISE EXCEPTION 'SECURITY VIOLATION: Normal gym owner passed is_super_admin()!';
  END IF;
END $$;

-- 2. Normal gym owner must NOT be able to call any Super Admin RPC
DO $$
BEGIN
  BEGIN
    PERFORM public.get_super_admin_overview(30);
    RAISE EXCEPTION 'SECURITY VIOLATION: Normal owner accessed get_super_admin_overview!';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%Forbidden%' THEN
      RAISE;
    END IF;
  END;

  BEGIN
    PERFORM public.get_super_admin_gyms();
    RAISE EXCEPTION 'SECURITY VIOLATION: Normal owner accessed get_super_admin_gyms!';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%Forbidden%' THEN
      RAISE;
    END IF;
  END;
END $$;

-- 3. Normal user must NOT be able to insert themselves into platform_admins
DO $$
BEGIN
  BEGIN
    INSERT INTO public.platform_admins (email) VALUES ('normal_owner@test.local');
    RAISE EXCEPTION 'SECURITY VIOLATION: Client inserted into platform_admins!';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END $$;

ROLLBACK;
