-- GYM OS - MVP 1 Initial PostgreSQL Schema, RLS Policies, and Atomic RPCs
-- Multi-tenant architecture: every tenant record is isolated by gym_id + RLS.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Trigger helper for updated_at
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------

-- Gyms (Tenant root)
CREATE TABLE public.gyms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) >= 2),
  phone text,
  email text,
  address text,
  currency text NOT NULL DEFAULT 'INR',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_gyms_updated_at
  BEFORE UPDATE ON public.gyms
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Profiles (Gym owners and authorized staff linked to auth.users)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  gym_id uuid NOT NULL REFERENCES public.gyms(id) ON DELETE RESTRICT,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  role text NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'staff')),
  phone text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_profiles_gym_id ON public.profiles(gym_id);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Gym Members
CREATE TABLE public.gym_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  phone text NOT NULL CHECK (char_length(trim(phone)) >= 6),
  email text,
  age int CHECK (age IS NULL OR (age > 0 AND age < 120)),
  gender text CHECK (gender IS NULL OR gender IN ('male', 'female', 'other', 'prefer_not_to_say')),
  emergency_contact text,
  join_date date NOT NULL DEFAULT current_date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_gym_members_gym_phone UNIQUE (gym_id, phone)
);

CREATE INDEX idx_gym_members_gym_id ON public.gym_members(gym_id);
CREATE INDEX idx_gym_members_gym_status ON public.gym_members(gym_id, status);
CREATE INDEX idx_gym_members_gym_name ON public.gym_members(gym_id, full_name);

CREATE TRIGGER trg_gym_members_updated_at
  BEFORE UPDATE ON public.gym_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Membership Plans (Reusable templates per gym)
CREATE TABLE public.membership_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) >= 2),
  duration_type text NOT NULL CHECK (duration_type IN ('monthly', 'quarterly', 'half_yearly', 'yearly', 'custom')),
  duration_days int NOT NULL CHECK (duration_days > 0),
  price numeric(10, 2) NOT NULL CHECK (price >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_membership_plans_gym_id ON public.membership_plans(gym_id);

CREATE TRIGGER trg_membership_plans_updated_at
  BEFORE UPDATE ON public.membership_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Memberships (Append-only history per member; renewals create new records)
CREATE TABLE public.memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.gym_members(id) ON DELETE CASCADE,
  plan_id uuid REFERENCES public.membership_plans(id) ON DELETE SET NULL,
  plan_name text NOT NULL,
  duration_type text NOT NULL CHECK (duration_type IN ('monthly', 'quarterly', 'half_yearly', 'yearly', 'custom')),
  price numeric(10, 2) NOT NULL CHECK (price >= 0),
  start_date date NOT NULL,
  end_date date NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'cancelled')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_memberships_dates CHECK (end_date >= start_date)
);

CREATE INDEX idx_memberships_gym_member_end ON public.memberships(gym_id, member_id, end_date DESC);
CREATE INDEX idx_memberships_gym_end_date ON public.memberships(gym_id, end_date);

CREATE TRIGGER trg_memberships_updated_at
  BEFORE UPDATE ON public.memberships
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Payments (Auditable financial ledger; supports partial payments)
CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.gym_members(id) ON DELETE RESTRICT,
  membership_id uuid REFERENCES public.memberships(id) ON DELETE RESTRICT,
  amount numeric(10, 2) NOT NULL CHECK (amount > 0),
  payment_date date NOT NULL DEFAULT current_date,
  payment_method text NOT NULL CHECK (payment_method IN ('cash', 'upi', 'bank_transfer', 'other')),
  status text NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'partial', 'pending', 'voided')),
  notes text,
  recorded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  voided_at timestamptz,
  voided_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  void_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_payments_gym_date ON public.payments(gym_id, payment_date DESC);
CREATE INDEX idx_payments_gym_member ON public.payments(gym_id, member_id);
CREATE INDEX idx_payments_membership ON public.payments(membership_id);

-- Attendance (One check-in per member per day)
CREATE TABLE public.attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.gym_members(id) ON DELETE CASCADE,
  attendance_date date NOT NULL DEFAULT current_date,
  check_in_at timestamptz NOT NULL DEFAULT now(),
  marked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_attendance_member_day UNIQUE (gym_id, member_id, attendance_date)
);

CREATE INDEX idx_attendance_gym_date ON public.attendance(gym_id, attendance_date DESC);
CREATE INDEX idx_attendance_member ON public.attendance(member_id, attendance_date DESC);

-- ---------------------------------------------------------------------------
-- 3. RLS Helper Function
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_gym_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT gym_id FROM public.profiles WHERE id = auth.uid();
$$;

-- ---------------------------------------------------------------------------
-- 4. Enable Row Level Security & Policies
-- ---------------------------------------------------------------------------
ALTER TABLE public.gyms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;

-- Gyms policies
CREATE POLICY "gyms_select_own"
  ON public.gyms FOR SELECT
  TO authenticated
  USING (id = public.current_gym_id());

CREATE POLICY "gyms_update_own_owner"
  ON public.gyms FOR UPDATE
  TO authenticated
  USING (
    id = public.current_gym_id()
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'owner'
    )
  )
  WITH CHECK (id = public.current_gym_id());

-- Profiles policies
CREATE POLICY "profiles_select_own_gym"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR gym_id = public.current_gym_id());

CREATE POLICY "profiles_update_self"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND gym_id = public.current_gym_id());

-- Gym Members policies
CREATE POLICY "gym_members_select_own"
  ON public.gym_members FOR SELECT
  TO authenticated
  USING (gym_id = public.current_gym_id());

CREATE POLICY "gym_members_insert_own"
  ON public.gym_members FOR INSERT
  TO authenticated
  WITH CHECK (gym_id = public.current_gym_id());

CREATE POLICY "gym_members_update_own"
  ON public.gym_members FOR UPDATE
  TO authenticated
  USING (gym_id = public.current_gym_id())
  WITH CHECK (gym_id = public.current_gym_id());

-- Membership Plans policies
CREATE POLICY "membership_plans_select_own"
  ON public.membership_plans FOR SELECT
  TO authenticated
  USING (gym_id = public.current_gym_id());

CREATE POLICY "membership_plans_insert_own"
  ON public.membership_plans FOR INSERT
  TO authenticated
  WITH CHECK (gym_id = public.current_gym_id());

CREATE POLICY "membership_plans_update_own"
  ON public.membership_plans FOR UPDATE
  TO authenticated
  USING (gym_id = public.current_gym_id())
  WITH CHECK (gym_id = public.current_gym_id());

-- Memberships policies
CREATE POLICY "memberships_select_own"
  ON public.memberships FOR SELECT
  TO authenticated
  USING (gym_id = public.current_gym_id());

CREATE POLICY "memberships_insert_own"
  ON public.memberships FOR INSERT
  TO authenticated
  WITH CHECK (
    gym_id = public.current_gym_id()
    AND EXISTS (
      SELECT 1 FROM public.gym_members m
      WHERE m.id = member_id AND m.gym_id = public.current_gym_id()
    )
  );

CREATE POLICY "memberships_update_own"
  ON public.memberships FOR UPDATE
  TO authenticated
  USING (gym_id = public.current_gym_id())
  WITH CHECK (gym_id = public.current_gym_id());

-- Payments policies (Auditable: no DELETE policy, UPDATE restricted to voiding)
CREATE POLICY "payments_select_own"
  ON public.payments FOR SELECT
  TO authenticated
  USING (gym_id = public.current_gym_id());

CREATE POLICY "payments_insert_own"
  ON public.payments FOR INSERT
  TO authenticated
  WITH CHECK (
    gym_id = public.current_gym_id()
    AND EXISTS (
      SELECT 1 FROM public.gym_members m
      WHERE m.id = member_id AND m.gym_id = public.current_gym_id()
    )
    AND (
      membership_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.memberships ms
        WHERE ms.id = membership_id
          AND ms.gym_id = public.current_gym_id()
          AND ms.member_id = member_id
      )
    )
  );

CREATE POLICY "payments_update_void_only"
  ON public.payments FOR UPDATE
  TO authenticated
  USING (
    gym_id = public.current_gym_id()
    AND status <> 'voided'
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'owner'
    )
  )
  WITH CHECK (
    gym_id = public.current_gym_id()
    AND status = 'voided'
    AND voided_at IS NOT NULL
  );

-- Attendance policies
CREATE POLICY "attendance_select_own"
  ON public.attendance FOR SELECT
  TO authenticated
  USING (gym_id = public.current_gym_id());

CREATE POLICY "attendance_insert_own"
  ON public.attendance FOR INSERT
  TO authenticated
  WITH CHECK (
    gym_id = public.current_gym_id()
    AND EXISTS (
      SELECT 1 FROM public.gym_members m
      WHERE m.id = member_id
        AND m.gym_id = public.current_gym_id()
        AND m.status = 'active'
    )
  );

CREATE POLICY "attendance_delete_own"
  ON public.attendance FOR DELETE
  TO authenticated
  USING (gym_id = public.current_gym_id());

-- ---------------------------------------------------------------------------
-- 5. Atomic Server-Side RPC Functions (Reusable by Web & Mobile Clients)
-- ---------------------------------------------------------------------------

-- Atomically register a gym, owner profile, and default membership plans
CREATE OR REPLACE FUNCTION public.register_gym_owner(
  p_full_name text,
  p_gym_name text,
  p_gym_phone text DEFAULT NULL,
  p_gym_email text DEFAULT NULL,
  p_gym_address text DEFAULT NULL,
  p_currency text DEFAULT 'INR'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_gym_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user_id) THEN
    SELECT gym_id INTO v_gym_id FROM public.profiles WHERE id = v_user_id;
    RETURN v_gym_id;
  END IF;

  INSERT INTO public.gyms (name, phone, email, address, currency)
  VALUES (trim(p_gym_name), p_gym_phone, p_gym_email, p_gym_address, COALESCE(NULLIF(trim(p_currency), ''), 'INR'))
  RETURNING id INTO v_gym_id;

  INSERT INTO public.profiles (id, gym_id, full_name, role, phone)
  VALUES (v_user_id, v_gym_id, trim(p_full_name), 'owner', p_gym_phone);

  INSERT INTO public.membership_plans (gym_id, name, duration_type, duration_days, price)
  VALUES
    (v_gym_id, 'Monthly', 'monthly', 30, 1500.00),
    (v_gym_id, 'Quarterly', 'quarterly', 90, 4000.00),
    (v_gym_id, 'Half-Yearly', 'half_yearly', 180, 7500.00),
    (v_gym_id, 'Yearly', 'yearly', 365, 14000.00);

  RETURN v_gym_id;
END;
$$;

-- Atomically assign or renew a membership without overwriting history
CREATE OR REPLACE FUNCTION public.assign_or_renew_membership(
  p_member_id uuid,
  p_plan_id uuid,
  p_plan_name text,
  p_duration_type text,
  p_duration_days int,
  p_price numeric,
  p_start_date date DEFAULT current_date
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_gym_id uuid := public.current_gym_id();
  v_end_date date;
  v_membership_id uuid;
BEGIN
  IF v_user_id IS NULL OR v_gym_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.gym_members
    WHERE id = p_member_id AND gym_id = v_gym_id
  ) THEN
    RAISE EXCEPTION 'Member not found in your gym';
  END IF;

  IF p_duration_days <= 0 THEN
    RAISE EXCEPTION 'Duration days must be positive';
  END IF;

  IF p_price < 0 THEN
    RAISE EXCEPTION 'Price cannot be negative';
  END IF;

  v_end_date := p_start_date + (p_duration_days - 1);

  -- Mark past-due active memberships as expired while preserving full history
  UPDATE public.memberships
  SET status = 'expired'
  WHERE gym_id = v_gym_id
    AND member_id = p_member_id
    AND status = 'active'
    AND end_date < current_date;

  INSERT INTO public.memberships (
    gym_id, member_id, plan_id, plan_name, duration_type,
    price, start_date, end_date, status, created_by
  )
  VALUES (
    v_gym_id,
    p_member_id,
    p_plan_id,
    trim(p_plan_name),
    p_duration_type,
    p_price,
    p_start_date,
    v_end_date,
    CASE WHEN v_end_date < current_date THEN 'expired' ELSE 'active' END,
    v_user_id
  )
  RETURNING id INTO v_membership_id;

  RETURN v_membership_id;
END;
$$;

-- Atomically record a payment and compute paid vs partial status
CREATE OR REPLACE FUNCTION public.record_payment(
  p_member_id uuid,
  p_membership_id uuid,
  p_amount numeric,
  p_payment_date date DEFAULT current_date,
  p_payment_method text DEFAULT 'cash',
  p_notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_gym_id uuid := public.current_gym_id();
  v_total_due numeric := 0;
  v_total_paid numeric := 0;
  v_status text := 'paid';
  v_payment_id uuid;
BEGIN
  IF v_user_id IS NULL OR v_gym_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.gym_members
    WHERE id = p_member_id AND gym_id = v_gym_id
  ) THEN
    RAISE EXCEPTION 'Member not found in your gym';
  END IF;

  IF p_membership_id IS NOT NULL THEN
    SELECT price INTO v_total_due
    FROM public.memberships
    WHERE id = p_membership_id AND gym_id = v_gym_id AND member_id = p_member_id;

    IF v_total_due IS NULL THEN
      RAISE EXCEPTION 'Membership not found for this member';
    END IF;

    SELECT COALESCE(SUM(amount), 0) INTO v_total_paid
    FROM public.payments
    WHERE membership_id = p_membership_id AND gym_id = v_gym_id AND status <> 'voided';
  ELSE
    SELECT COALESCE(SUM(price), 0) INTO v_total_due
    FROM public.memberships
    WHERE member_id = p_member_id AND gym_id = v_gym_id AND status <> 'cancelled';

    SELECT COALESCE(SUM(amount), 0) INTO v_total_paid
    FROM public.payments
    WHERE member_id = p_member_id AND gym_id = v_gym_id AND status <> 'voided';
  END IF;

  IF (v_total_paid + p_amount) < v_total_due THEN
    v_status := 'partial';
  ELSE
    v_status := 'paid';
  END IF;

  INSERT INTO public.payments (
    gym_id, member_id, membership_id, amount,
    payment_date, payment_method, status, notes, recorded_by
  )
  VALUES (
    v_gym_id, p_member_id, p_membership_id, p_amount,
    COALESCE(p_payment_date, current_date), p_payment_method, v_status, p_notes, v_user_id
  )
  RETURNING id INTO v_payment_id;

  RETURN v_payment_id;
END;
$$;
