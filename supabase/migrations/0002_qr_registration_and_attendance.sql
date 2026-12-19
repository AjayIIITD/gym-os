-- GYM OS - Migration 0002: QR-Based Gym Registration & QR-Based Attendance
-- Additive, non-breaking extension of 0001_initial_schema.sql.

-- ---------------------------------------------------------------------------
-- 1. Extend attendance with source ('manual' | 'qr')
-- ---------------------------------------------------------------------------
ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual'
  CHECK (source IN ('manual', 'qr'));

-- ---------------------------------------------------------------------------
-- 2. Gym Registration QR Configuration
-- ---------------------------------------------------------------------------
CREATE TABLE public.gym_registration_qr (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL UNIQUE REFERENCES public.gyms(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  enabled boolean NOT NULL DEFAULT true,
  welcome_message text DEFAULT 'Welcome! Fill in your details and choose a plan to join our gym.',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_gym_registration_qr_token ON public.gym_registration_qr(token);

CREATE TRIGGER trg_gym_registration_qr_updated_at
  BEFORE UPDATE ON public.gym_registration_qr
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.gym_registration_qr ENABLE ROW LEVEL SECURITY;

CREATE POLICY "gym_registration_qr_select_own"
  ON public.gym_registration_qr FOR SELECT
  TO authenticated
  USING (gym_id = public.current_gym_id());

CREATE POLICY "gym_registration_qr_insert_own"
  ON public.gym_registration_qr FOR INSERT
  TO authenticated
  WITH CHECK (gym_id = public.current_gym_id());

CREATE POLICY "gym_registration_qr_update_own"
  ON public.gym_registration_qr FOR UPDATE
  TO authenticated
  USING (gym_id = public.current_gym_id())
  WITH CHECK (gym_id = public.current_gym_id());

-- ---------------------------------------------------------------------------
-- 3. Registration Requests (Submitted via public QR)
-- ---------------------------------------------------------------------------
CREATE TABLE public.registration_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
  customer_name text NOT NULL CHECK (char_length(trim(customer_name)) >= 2),
  phone text NOT NULL CHECK (char_length(trim(phone)) >= 6),
  email text,
  date_of_birth date,
  gender text CHECK (gender IS NULL OR gender IN ('male', 'female', 'other', 'prefer_not_to_say')),
  emergency_contact text,
  membership_plan_id uuid REFERENCES public.membership_plans(id) ON DELETE SET NULL,
  plan_name_snapshot text NOT NULL,
  plan_duration_days_snapshot int NOT NULL CHECK (plan_duration_days_snapshot > 0),
  plan_duration_type_snapshot text NOT NULL DEFAULT 'custom',
  plan_price_snapshot numeric(10, 2) NOT NULL CHECK (plan_price_snapshot >= 0),
  registration_status text NOT NULL DEFAULT 'pending'
    CHECK (registration_status IN ('pending', 'approved', 'rejected')),
  payment_method_choice text NOT NULL DEFAULT 'pay_at_gym'
    CHECK (payment_method_choice IN ('pay_at_gym', 'pay_online')),
  payment_status text NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'paid', 'failed')),
  payment_reference text,
  created_member_id uuid REFERENCES public.gym_members(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  rejection_reason text,
  idempotency_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_registration_requests_gym_status
  ON public.registration_requests(gym_id, registration_status, created_at DESC);
CREATE INDEX idx_registration_requests_gym_phone
  ON public.registration_requests(gym_id, phone);

CREATE TRIGGER trg_registration_requests_updated_at
  BEFORE UPDATE ON public.registration_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.registration_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "registration_requests_select_own"
  ON public.registration_requests FOR SELECT
  TO authenticated
  USING (gym_id = public.current_gym_id());

CREATE POLICY "registration_requests_update_own"
  ON public.registration_requests FOR UPDATE
  TO authenticated
  USING (gym_id = public.current_gym_id())
  WITH CHECK (gym_id = public.current_gym_id());

-- ---------------------------------------------------------------------------
-- 4. Member QR Passes (Revocable, non-raw-ID token per member)
-- ---------------------------------------------------------------------------
CREATE TABLE public.member_qr_passes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
  member_id uuid NOT NULL UNIQUE REFERENCES public.gym_members(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  is_active boolean NOT NULL DEFAULT true,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_member_qr_passes_token ON public.member_qr_passes(token);
CREATE INDEX idx_member_qr_passes_gym ON public.member_qr_passes(gym_id, member_id);

CREATE TRIGGER trg_member_qr_passes_updated_at
  BEFORE UPDATE ON public.member_qr_passes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.member_qr_passes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "member_qr_passes_select_own"
  ON public.member_qr_passes FOR SELECT
  TO authenticated
  USING (gym_id = public.current_gym_id());

CREATE POLICY "member_qr_passes_insert_own"
  ON public.member_qr_passes FOR INSERT
  TO authenticated
  WITH CHECK (gym_id = public.current_gym_id());

CREATE POLICY "member_qr_passes_update_own"
  ON public.member_qr_passes FOR UPDATE
  TO authenticated
  USING (gym_id = public.current_gym_id())
  WITH CHECK (gym_id = public.current_gym_id());

-- Auto-create QR pass whenever a member is created (manual or QR-approved)
CREATE OR REPLACE FUNCTION public.create_member_qr_pass_on_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.member_qr_passes (gym_id, member_id)
  VALUES (NEW.gym_id, NEW.id)
  ON CONFLICT (member_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_gym_members_create_qr_pass
  AFTER INSERT ON public.gym_members
  FOR EACH ROW EXECUTE FUNCTION public.create_member_qr_pass_on_insert();

-- Backfill QR passes for existing members
INSERT INTO public.member_qr_passes (gym_id, member_id)
SELECT gym_id, id FROM public.gym_members
ON CONFLICT (member_id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 5. Owner QR Management RPCs
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ensure_gym_registration_qr()
RETURNS public.gym_registration_qr
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gym_id uuid := public.current_gym_id();
  v_row public.gym_registration_qr;
BEGIN
  IF v_gym_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_row FROM public.gym_registration_qr WHERE gym_id = v_gym_id;
  IF NOT FOUND THEN
    INSERT INTO public.gym_registration_qr (gym_id)
    VALUES (v_gym_id)
    RETURNING * INTO v_row;
  END IF;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.regenerate_gym_registration_qr()
RETURNS public.gym_registration_qr
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gym_id uuid := public.current_gym_id();
  v_row public.gym_registration_qr;
BEGIN
  IF v_gym_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  INSERT INTO public.gym_registration_qr (gym_id, token, enabled)
  VALUES (v_gym_id, encode(gen_random_bytes(24), 'hex'), true)
  ON CONFLICT (gym_id) DO UPDATE
    SET token = encode(gen_random_bytes(24), 'hex'),
        updated_at = now()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.regenerate_member_qr_pass(p_member_id uuid)
RETURNS public.member_qr_passes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gym_id uuid := public.current_gym_id();
  v_row public.member_qr_passes;
BEGIN
  IF v_gym_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.gym_members WHERE id = p_member_id AND gym_id = v_gym_id
  ) THEN
    RAISE EXCEPTION 'Member not found in your gym';
  END IF;

  INSERT INTO public.member_qr_passes (gym_id, member_id, token, is_active, revoked_at)
  VALUES (v_gym_id, p_member_id, encode(gen_random_bytes(24), 'hex'), true, NULL)
  ON CONFLICT (member_id) DO UPDATE
    SET token = encode(gen_random_bytes(24), 'hex'),
        is_active = true,
        revoked_at = NULL,
        updated_at = now()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_member_qr_pass(p_member_id uuid)
RETURNS public.member_qr_passes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gym_id uuid := public.current_gym_id();
  v_row public.member_qr_passes;
BEGIN
  IF v_gym_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  UPDATE public.member_qr_passes
  SET is_active = false,
      revoked_at = now(),
      updated_at = now()
  WHERE member_id = p_member_id AND gym_id = v_gym_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'QR pass not found';
  END IF;

  RETURN v_row;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Public Customer Registration RPCs (anon-safe, zero direct table access)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_public_gym_for_registration(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qr public.gym_registration_qr;
  v_gym public.gyms;
  v_plans jsonb;
BEGIN
  SELECT * INTO v_qr
  FROM public.gym_registration_qr
  WHERE token = trim(p_token);

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'invalid_token');
  END IF;

  IF NOT v_qr.enabled THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'disabled');
  END IF;

  SELECT * INTO v_gym FROM public.gyms WHERE id = v_qr.gym_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'invalid_token');
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'duration_type', p.duration_type,
        'duration_days', p.duration_days,
        'price', p.price
      )
      ORDER BY p.duration_days ASC
    ),
    '[]'::jsonb
  ) INTO v_plans
  FROM public.membership_plans p
  WHERE p.gym_id = v_gym.id AND p.is_active = true;

  RETURN jsonb_build_object(
    'valid', true,
    'gym', jsonb_build_object(
      'name', v_gym.name,
      'phone', v_gym.phone,
      'email', v_gym.email,
      'address', v_gym.address,
      'currency', v_gym.currency,
      'welcome_message', v_qr.welcome_message
    ),
    'plans', v_plans
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_public_registration(
  p_token text,
  p_customer_name text,
  p_phone text,
  p_email text DEFAULT NULL,
  p_date_of_birth date DEFAULT NULL,
  p_gender text DEFAULT NULL,
  p_emergency_contact text DEFAULT NULL,
  p_plan_id uuid DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qr public.gym_registration_qr;
  v_gym public.gyms;
  v_plan public.membership_plans;
  v_req public.registration_requests;
  v_clean_phone text := trim(p_phone);
BEGIN
  IF p_idempotency_key IS NOT NULL AND trim(p_idempotency_key) <> '' THEN
    SELECT * INTO v_req
    FROM public.registration_requests
    WHERE idempotency_key = trim(p_idempotency_key);

    IF FOUND THEN
      SELECT * INTO v_gym FROM public.gyms WHERE id = v_req.gym_id;
      RETURN jsonb_build_object(
        'request_id', v_req.id,
        'gym_name', v_gym.name,
        'customer_name', v_req.customer_name,
        'plan_name', v_req.plan_name_snapshot,
        'plan_price', v_req.plan_price_snapshot,
        'currency', v_gym.currency,
        'registration_status', v_req.registration_status,
        'payment_status', v_req.payment_status
      );
    END IF;
  END IF;

  SELECT * INTO v_qr
  FROM public.gym_registration_qr
  WHERE token = trim(p_token);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid or expired registration link.';
  END IF;

  IF NOT v_qr.enabled THEN
    RAISE EXCEPTION 'Public registration is currently disabled for this gym.';
  END IF;

  SELECT * INTO v_gym FROM public.gyms WHERE id = v_qr.gym_id;

  IF char_length(trim(p_customer_name)) < 2 THEN
    RAISE EXCEPTION 'Full name must be at least 2 characters.';
  END IF;

  IF char_length(v_clean_phone) < 6 THEN
    RAISE EXCEPTION 'Please enter a valid mobile number.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.registration_requests
    WHERE gym_id = v_qr.gym_id
      AND phone = v_clean_phone
      AND registration_status = 'pending'
  ) THEN
    RAISE EXCEPTION 'A pending registration request with this phone number already exists.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.gym_members
    WHERE gym_id = v_qr.gym_id AND phone = v_clean_phone
  ) THEN
    RAISE EXCEPTION 'You are already registered at this gym. Please contact the front desk to renew.';
  END IF;

  SELECT * INTO v_plan
  FROM public.membership_plans
  WHERE id = p_plan_id AND gym_id = v_qr.gym_id AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected membership plan is no longer available.';
  END IF;

  INSERT INTO public.registration_requests (
    gym_id,
    customer_name,
    phone,
    email,
    date_of_birth,
    gender,
    emergency_contact,
    membership_plan_id,
    plan_name_snapshot,
    plan_duration_days_snapshot,
    plan_duration_type_snapshot,
    plan_price_snapshot,
    registration_status,
    payment_method_choice,
    payment_status,
    idempotency_key
  )
  VALUES (
    v_qr.gym_id,
    trim(p_customer_name),
    v_clean_phone,
    NULLIF(trim(p_email), ''),
    p_date_of_birth,
    NULLIF(trim(p_gender), ''),
    NULLIF(trim(p_emergency_contact), ''),
    v_plan.id,
    v_plan.name,
    v_plan.duration_days,
    v_plan.duration_type,
    v_plan.price,
    'pending',
    'pay_at_gym',
    'pending',
    NULLIF(trim(p_idempotency_key), '')
  )
  RETURNING * INTO v_req;

  RETURN jsonb_build_object(
    'request_id', v_req.id,
    'gym_name', v_gym.name,
    'customer_name', v_req.customer_name,
    'plan_name', v_req.plan_name_snapshot,
    'plan_price', v_req.plan_price_snapshot,
    'currency', v_gym.currency,
    'registration_status', v_req.registration_status,
    'payment_status', v_req.payment_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_gym_for_registration(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_gym_for_registration(text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.submit_public_registration(text, text, text, text, date, text, text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_public_registration(text, text, text, text, date, text, text, uuid, text) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7. Owner Registration Approval & Rejection RPCs (Idempotent)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.approve_registration_request(p_request_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_gym_id uuid := public.current_gym_id();
  v_req public.registration_requests;
  v_member_id uuid;
  v_age int;
BEGIN
  IF v_user_id IS NULL OR v_gym_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_req
  FROM public.registration_requests
  WHERE id = p_request_id AND gym_id = v_gym_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Registration request not found.';
  END IF;

  -- Idempotent guard against duplicate approval clicks
  IF v_req.registration_status = 'approved' THEN
    RETURN v_req.created_member_id;
  END IF;

  IF v_req.registration_status = 'rejected' THEN
    RAISE EXCEPTION 'Rejected registration requests cannot be approved.';
  END IF;

  IF v_req.date_of_birth IS NOT NULL THEN
    v_age := GREATEST(1, LEAST(119, EXTRACT(YEAR FROM age(current_date, v_req.date_of_birth))::int));
  END IF;

  -- Check if member already exists with same phone in this gym
  SELECT id INTO v_member_id
  FROM public.gym_members
  WHERE gym_id = v_gym_id AND phone = v_req.phone;

  IF v_member_id IS NULL THEN
    INSERT INTO public.gym_members (
      gym_id, full_name, phone, email, age, gender, emergency_contact, join_date, status
    )
    VALUES (
      v_gym_id,
      v_req.customer_name,
      v_req.phone,
      v_req.email,
      v_age,
      v_req.gender,
      v_req.emergency_contact,
      current_date,
      'active'
    )
    RETURNING id INTO v_member_id;
  ELSE
    UPDATE public.gym_members
    SET status = 'active',
        email = COALESCE(email, v_req.email),
        emergency_contact = COALESCE(emergency_contact, v_req.emergency_contact)
    WHERE id = v_member_id;
  END IF;

  -- Create membership using existing business logic
  PERFORM public.assign_or_renew_membership(
    v_member_id,
    v_req.membership_plan_id,
    v_req.plan_name_snapshot,
    v_req.plan_duration_type_snapshot,
    v_req.plan_duration_days_snapshot,
    v_req.plan_price_snapshot,
    current_date
  );

  UPDATE public.registration_requests
  SET registration_status = 'approved',
      created_member_id = v_member_id,
      reviewed_by = v_user_id,
      reviewed_at = now()
  WHERE id = v_req.id;

  RETURN v_member_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_registration_request(
  p_request_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_gym_id uuid := public.current_gym_id();
  v_req public.registration_requests;
BEGIN
  IF v_user_id IS NULL OR v_gym_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_req
  FROM public.registration_requests
  WHERE id = p_request_id AND gym_id = v_gym_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Registration request not found.';
  END IF;

  IF v_req.registration_status = 'approved' THEN
    RAISE EXCEPTION 'Approved registration requests cannot be rejected.';
  END IF;

  UPDATE public.registration_requests
  SET registration_status = 'rejected',
      rejection_reason = NULLIF(trim(p_reason), ''),
      reviewed_by = v_user_id,
      reviewed_at = now()
  WHERE id = v_req.id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 8. QR Attendance Scan RPC (Atomic, Race-Safe, Enforces Membership Validity)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.scan_member_qr_attendance(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_gym_id uuid := public.current_gym_id();
  v_pass public.member_qr_passes;
  v_member public.gym_members;
  v_ms public.memberships;
  v_att public.attendance;
BEGIN
  IF v_user_id IS NULL OR v_gym_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_pass
  FROM public.member_qr_passes
  WHERE token = trim(p_token);

  IF NOT FOUND OR v_pass.gym_id <> v_gym_id OR NOT v_pass.is_active THEN
    RETURN jsonb_build_object(
      'status', 'invalid',
      'message', 'Invalid, revoked, or unrecognized member QR pass for this gym.'
    );
  END IF;

  SELECT * INTO v_member
  FROM public.gym_members
  WHERE id = v_pass.member_id AND gym_id = v_gym_id;

  IF NOT FOUND OR v_member.status <> 'active' THEN
    RETURN jsonb_build_object(
      'status', 'inactive',
      'member_id', v_member.id,
      'member_name', COALESCE(v_member.full_name, 'Member'),
      'message', 'This member account is deactivated.'
    );
  END IF;

  SELECT * INTO v_ms
  FROM public.memberships
  WHERE member_id = v_member.id
    AND gym_id = v_gym_id
    AND status <> 'cancelled'
  ORDER BY end_date DESC
  LIMIT 1;

  IF NOT FOUND OR v_ms.end_date < current_date OR v_ms.status = 'expired' THEN
    RETURN jsonb_build_object(
      'status', 'expired',
      'member_id', v_member.id,
      'member_name', v_member.full_name,
      'plan_name', v_ms.plan_name,
      'expiry_date', v_ms.end_date,
      'message', CASE
        WHEN v_ms.id IS NULL THEN 'Member has no active membership plan.'
        ELSE 'Membership expired on ' || to_char(v_ms.end_date, 'DD Mon YYYY') || '. Renew before check-in.'
      END
    );
  END IF;

  -- Check / insert atomically on (gym_id, member_id, current_date)
  SELECT * INTO v_att
  FROM public.attendance
  WHERE gym_id = v_gym_id
    AND member_id = v_member.id
    AND attendance_date = current_date;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'status', 'already_marked',
      'member_id', v_member.id,
      'member_name', v_member.full_name,
      'plan_name', v_ms.plan_name,
      'expiry_date', v_ms.end_date,
      'check_in_at', v_att.check_in_at,
      'message', 'Attendance already marked today.'
    );
  END IF;

  BEGIN
    INSERT INTO public.attendance (gym_id, member_id, attendance_date, marked_by, source)
    VALUES (v_gym_id, v_member.id, current_date, v_user_id, 'qr')
    RETURNING * INTO v_att;
  EXCEPTION WHEN unique_violation THEN
    SELECT * INTO v_att
    FROM public.attendance
    WHERE gym_id = v_gym_id
      AND member_id = v_member.id
      AND attendance_date = current_date;

    RETURN jsonb_build_object(
      'status', 'already_marked',
      'member_id', v_member.id,
      'member_name', v_member.full_name,
      'plan_name', v_ms.plan_name,
      'expiry_date', v_ms.end_date,
      'check_in_at', v_att.check_in_at,
      'message', 'Attendance already marked today.'
    );
  END;

  RETURN jsonb_build_object(
    'status', 'success',
    'member_id', v_member.id,
    'member_name', v_member.full_name,
    'plan_name', v_ms.plan_name,
    'expiry_date', v_ms.end_date,
    'check_in_at', v_att.check_in_at,
    'message', 'Attendance marked successfully.'
  );
END;
$$;
