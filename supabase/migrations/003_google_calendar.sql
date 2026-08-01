-- Google Calendar sync support for gym bookings

ALTER TABLE gym_bookings
  ADD COLUMN IF NOT EXISTS google_calendar_event_id TEXT;

CREATE INDEX IF NOT EXISTS idx_gym_bookings_gcal_event
  ON gym_bookings(google_calendar_event_id)
  WHERE google_calendar_event_id IS NOT NULL;

-- Optional: log sync attempts (visible in Supabase dashboard)
CREATE TABLE IF NOT EXISTS calendar_sync_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID REFERENCES gym_bookings(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete', 'error')),
  google_event_id TEXT,
  message TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE calendar_sync_log ENABLE ROW LEVEL SECURITY;

-- Only service role should write logs; no public access needed
CREATE POLICY "No public access to sync log"
  ON calendar_sync_log FOR ALL USING (false);



