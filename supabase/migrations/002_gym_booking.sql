-- Flexible gym usage booking with admin blocked times

CREATE TABLE gym_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  max_capacity INT NOT NULL DEFAULT 20,
  open_hour INT NOT NULL DEFAULT 8 CHECK (open_hour >= 0 AND open_hour < 24),
  close_hour INT NOT NULL DEFAULT 19 CHECK (close_hour > open_hour AND close_hour <= 24),
  updated_at TIMESTAMPTZ DEFAULT now()
);

INSERT INTO gym_settings (max_capacity, open_hour, close_hour) VALUES (20, 8, 19);

-- Admin-managed periods closed to the public (insert via Supabase dashboard or admin tool)
CREATE TABLE blocked_times (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  reason TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT blocked_valid_range CHECK (end_time > start_time)
);

CREATE INDEX idx_blocked_times_range ON blocked_times(start_time, end_time);

-- Member gym usage bookings (flexible time range within operating hours)
CREATE TABLE gym_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed'
    CHECK (status IN ('confirmed', 'cancelled', 'completed')),
  created_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT gym_booking_valid_range CHECK (end_time > start_time)
);

CREATE INDEX idx_gym_bookings_member ON gym_bookings(member_id);
CREATE INDEX idx_gym_bookings_time ON gym_bookings(start_time, end_time);
CREATE INDEX idx_gym_bookings_status ON gym_bookings(status);

-- Book a gym session for a custom time range
CREATE OR REPLACE FUNCTION book_gym_session(
  p_member_id UUID,
  p_start_time TIMESTAMPTZ,
  p_end_time TIMESTAMPTZ
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_settings gym_settings%ROWTYPE;
  v_booking_id UUID;
  v_hour TIMESTAMPTZ;
  v_occupancy INT;
BEGIN
  IF p_end_time <= p_start_time THEN
    RAISE EXCEPTION 'End time must be after start time';
  END IF;

  IF p_start_time <= now() THEN
    RAISE EXCEPTION 'Cannot book in the past';
  END IF;

  SELECT * INTO v_settings FROM gym_settings WHERE id = 1;

  -- Enforce operating hours (local date parts of start/end)
  IF EXTRACT(HOUR FROM p_start_time AT TIME ZONE 'Asia/Taipei')::INT < v_settings.open_hour
     OR EXTRACT(HOUR FROM p_end_time AT TIME ZONE 'Asia/Taipei')::INT > v_settings.close_hour
     OR (EXTRACT(HOUR FROM p_end_time AT TIME ZONE 'Asia/Taipei')::INT = v_settings.close_hour
         AND EXTRACT(MINUTE FROM p_end_time AT TIME ZONE 'Asia/Taipei')::INT > 0) THEN
    RAISE EXCEPTION 'Booking must be within operating hours (08:00–19:00)';
  END IF;

  -- Blocked time overlap
  IF EXISTS (
    SELECT 1 FROM blocked_times bt
    WHERE p_start_time < bt.end_time AND p_end_time > bt.start_time
  ) THEN
    RAISE EXCEPTION 'Selected time includes a closed period';
  END IF;

  -- Capacity check for each hour touched by the booking
  v_hour := date_trunc('hour', p_start_time);
  WHILE v_hour < p_end_time LOOP
    SELECT COUNT(*) INTO v_occupancy
    FROM gym_bookings gb
    WHERE gb.status = 'confirmed'
      AND gb.start_time < v_hour + interval '1 hour'
      AND gb.end_time > v_hour;

    IF v_occupancy >= v_settings.max_capacity THEN
      RAISE EXCEPTION 'Gym is full during %', to_char(v_hour, 'HH24:MI');
    END IF;

    v_hour := v_hour + interval '1 hour';
  END LOOP;

  INSERT INTO gym_bookings (member_id, start_time, end_time, status)
  VALUES (p_member_id, p_start_time, p_end_time, 'confirmed')
  RETURNING id INTO v_booking_id;

  RETURN v_booking_id;
END;
$$;

-- Cancel a gym booking
CREATE OR REPLACE FUNCTION cancel_gym_booking(p_booking_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_booking gym_bookings%ROWTYPE;
BEGIN
  SELECT * INTO v_booking FROM gym_bookings WHERE id = p_booking_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;

  IF v_booking.status != 'confirmed' THEN
    RAISE EXCEPTION 'Booking is not active';
  END IF;

  UPDATE gym_bookings SET status = 'cancelled' WHERE id = p_booking_id;
END;
$$;

-- Row Level Security
ALTER TABLE gym_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE blocked_times ENABLE ROW LEVEL SECURITY;
ALTER TABLE gym_bookings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view gym settings" ON gym_settings FOR SELECT USING (true);
CREATE POLICY "Anyone can view blocked times" ON blocked_times FOR SELECT USING (true);
CREATE POLICY "Anyone can view gym bookings" ON gym_bookings FOR SELECT USING (true);
CREATE POLICY "Members can create gym bookings" ON gym_bookings FOR INSERT WITH CHECK (true);
CREATE POLICY "Members can update gym bookings" ON gym_bookings FOR UPDATE USING (true);

-- Realtime for live availability updates
ALTER PUBLICATION supabase_realtime ADD TABLE gym_bookings;
ALTER PUBLICATION supabase_realtime ADD TABLE blocked_times;
