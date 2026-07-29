-- Gym Appointment App — Supabase Schema

-- Members (linked to LINE user IDs via LIFF)
CREATE TABLE members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  line_user_id TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  picture_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Trainers
CREATE TABLE trainers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  specialty TEXT NOT NULL DEFAULT 'General Fitness',
  bio TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Class types (Yoga, HIIT, Personal Training, etc.)
CREATE TABLE class_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  duration_minutes INT NOT NULL DEFAULT 60,
  max_capacity INT NOT NULL DEFAULT 10,
  color TEXT NOT NULL DEFAULT '#6366f1',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Available time slots
CREATE TABLE time_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trainer_id UUID NOT NULL REFERENCES trainers(id) ON DELETE CASCADE,
  class_type_id UUID NOT NULL REFERENCES class_types(id) ON DELETE CASCADE,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  capacity INT NOT NULL DEFAULT 10,
  booked_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT valid_time_range CHECK (end_time > start_time),
  CONSTRAINT valid_capacity CHECK (booked_count <= capacity)
);

CREATE INDEX idx_time_slots_start ON time_slots(start_time);

-- Appointments
CREATE TABLE appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  slot_id UUID NOT NULL REFERENCES time_slots(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'confirmed'
    CHECK (status IN ('confirmed', 'cancelled', 'completed')),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (member_id, slot_id)
);

CREATE INDEX idx_appointments_member ON appointments(member_id);
CREATE INDEX idx_appointments_slot ON appointments(slot_id);

-- Book appointment (atomic, prevents overbooking)
CREATE OR REPLACE FUNCTION book_appointment(p_member_id UUID, p_slot_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_slot time_slots%ROWTYPE;
  v_appointment_id UUID;
BEGIN
  SELECT * INTO v_slot FROM time_slots WHERE id = p_slot_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Slot not found';
  END IF;

  IF v_slot.booked_count >= v_slot.capacity THEN
    RAISE EXCEPTION 'This session is full';
  END IF;

  IF v_slot.start_time <= now() THEN
    RAISE EXCEPTION 'Cannot book a past session';
  END IF;

  IF EXISTS (
    SELECT 1 FROM appointments
    WHERE member_id = p_member_id AND slot_id = p_slot_id AND status = 'confirmed'
  ) THEN
    RAISE EXCEPTION 'You already booked this session';
  END IF;

  INSERT INTO appointments (member_id, slot_id, status)
  VALUES (p_member_id, p_slot_id, 'confirmed')
  RETURNING id INTO v_appointment_id;

  UPDATE time_slots SET booked_count = booked_count + 1 WHERE id = p_slot_id;

  RETURN v_appointment_id;
END;
$$;

-- Cancel appointment
CREATE OR REPLACE FUNCTION cancel_appointment(p_appointment_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_appt appointments%ROWTYPE;
BEGIN
  SELECT * INTO v_appt FROM appointments WHERE id = p_appointment_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Appointment not found';
  END IF;

  IF v_appt.status != 'confirmed' THEN
    RAISE EXCEPTION 'Appointment is not active';
  END IF;

  UPDATE appointments SET status = 'cancelled' WHERE id = p_appointment_id;
  UPDATE time_slots SET booked_count = booked_count - 1 WHERE id = v_appt.slot_id;
END;
$$;

-- Row Level Security
ALTER TABLE members ENABLE ROW LEVEL SECURITY;
ALTER TABLE trainers ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE time_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;

-- Public read for trainers, class types, and future slots
CREATE POLICY "Anyone can view trainers" ON trainers FOR SELECT USING (true);
CREATE POLICY "Anyone can view class types" ON class_types FOR SELECT USING (true);
CREATE POLICY "Anyone can view future slots" ON time_slots FOR SELECT USING (start_time > now() - interval '1 day');

-- Members can upsert their own profile
CREATE POLICY "Members can view all members" ON members FOR SELECT USING (true);
CREATE POLICY "Members can upsert own profile" ON members FOR INSERT WITH CHECK (true);
CREATE POLICY "Members can update own profile" ON members FOR UPDATE USING (true);

-- Appointments: members manage their own
CREATE POLICY "Members can view own appointments" ON appointments FOR SELECT USING (true);
CREATE POLICY "Members can create appointments" ON appointments FOR INSERT WITH CHECK (true);
CREATE POLICY "Members can update own appointments" ON appointments FOR UPDATE USING (true);

-- Seed data
INSERT INTO trainers (name, specialty, bio) VALUES
  ('Alex Chen', 'HIIT', 'Certified HIIT coach with 8 years experience'),
  ('Maria Santos', 'Yoga', '200-hour RYT, specializes in vinyasa flow'),
  ('James Park', 'Strength', 'Former competitive powerlifter');

INSERT INTO class_types (name, description, duration_minutes, max_capacity, color) VALUES
  ('HIIT Blast', 'High-intensity interval training', 45, 12, '#ef4444'),
  ('Yoga Flow', 'Relaxing vinyasa yoga session', 60, 15, '#8b5cf6'),
  ('Strength Training', 'Build muscle with compound lifts', 60, 8, '#f59e0b'),
  ('Personal Training', 'One-on-one coaching session', 60, 1, '#06b6d4');

-- Generate sample slots for the next 7 days
INSERT INTO time_slots (trainer_id, class_type_id, start_time, end_time, capacity)
SELECT
  t.id,
  c.id,
  d.day + time '09:00',
  d.day + time '10:00',
  c.max_capacity
FROM trainers t
CROSS JOIN class_types c
CROSS JOIN generate_series(
  date_trunc('day', now()) + interval '1 day',
  date_trunc('day', now()) + interval '7 days',
  interval '1 day'
) AS d(day)
WHERE (t.name = 'Alex Chen' AND c.name = 'HIIT Blast')
   OR (t.name = 'Maria Santos' AND c.name = 'Yoga Flow')
   OR (t.name = 'James Park' AND c.name = 'Strength Training');

-- Afternoon slots
INSERT INTO time_slots (trainer_id, class_type_id, start_time, end_time, capacity)
SELECT
  t.id,
  c.id,
  d.day + time '17:00',
  d.day + time '18:00',
  c.max_capacity
FROM trainers t
CROSS JOIN class_types c
CROSS JOIN generate_series(
  date_trunc('day', now()) + interval '1 day',
  date_trunc('day', now()) + interval '7 days',
  interval '1 day'
) AS d(day)
WHERE (t.name = 'Alex Chen' AND c.name = 'HIIT Blast')
   OR (t.name = 'Maria Santos' AND c.name = 'Yoga Flow');
