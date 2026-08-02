-- 30-minute slot capacity (fixes boundary overlap at e.g. 9:00)
-- Allow members to delete past/cancelled bookings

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
  v_slot TIMESTAMPTZ;
  v_occupancy INT;
BEGIN
  IF p_end_time <= p_start_time THEN
    RAISE EXCEPTION 'End time must be after start time';
  END IF;

  IF p_start_time <= now() THEN
    RAISE EXCEPTION 'Cannot book in the past';
  END IF;

  SELECT * INTO v_settings FROM gym_settings WHERE id = 1;

  IF EXTRACT(HOUR FROM p_start_time AT TIME ZONE 'Asia/Taipei')::INT < v_settings.open_hour
     OR EXTRACT(HOUR FROM p_end_time AT TIME ZONE 'Asia/Taipei')::INT > v_settings.close_hour
     OR (EXTRACT(HOUR FROM p_end_time AT TIME ZONE 'Asia/Taipei')::INT = v_settings.close_hour
         AND EXTRACT(MINUTE FROM p_end_time AT TIME ZONE 'Asia/Taipei')::INT > 0) THEN
    RAISE EXCEPTION 'Booking must be within operating hours (08:00–19:00)';
  END IF;

  IF EXISTS (
    SELECT 1 FROM blocked_times bt
    WHERE p_start_time < bt.end_time AND p_end_time > bt.start_time
  ) THEN
    RAISE EXCEPTION 'Selected time includes a closed period';
  END IF;

  -- Capacity check per 30-minute slot using half-open intervals [slot, slot+30min)
  v_slot := p_start_time;
  WHILE v_slot < p_end_time LOOP
    SELECT COUNT(*) INTO v_occupancy
    FROM gym_bookings gb
    WHERE gb.status = 'confirmed'
      AND gb.start_time < v_slot + interval '30 minutes'
      AND gb.end_time > v_slot;

    IF v_occupancy >= v_settings.max_capacity THEN
      RAISE EXCEPTION 'Gym is full during %', to_char(v_slot, 'HH24:MI');
    END IF;

    v_slot := v_slot + interval '30 minutes';
  END LOOP;

  INSERT INTO gym_bookings (member_id, start_time, end_time, status)
  VALUES (p_member_id, p_start_time, p_end_time, 'confirmed')
  RETURNING id INTO v_booking_id;

  RETURN v_booking_id;
END;
$$;

CREATE OR REPLACE FUNCTION delete_gym_booking(
  p_booking_id UUID,
  p_member_id UUID
)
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

  IF v_booking.member_id != p_member_id THEN
    RAISE EXCEPTION 'Not authorized to delete this booking';
  END IF;

  IF v_booking.status = 'confirmed' AND v_booking.end_time > now() THEN
    RAISE EXCEPTION 'Cancel upcoming bookings instead of deleting them';
  END IF;

  DELETE FROM gym_bookings WHERE id = p_booking_id;
END;
$$;
