# Google Calendar sync (Supabase Edge Function)

When a member books or cancels a gym session, a **Database Webhook** calls the
`sync-google-calendar` Edge Function, which creates/updates/deletes the matching
Google Calendar event and emails you (the admin) via Google Calendar notifications.

## Architecture

```
gym_bookings (INSERT/UPDATE)
        │
        ▼
 Supabase Database Webhook
        │
        ▼
 sync-google-calendar Edge Function
        │
        ├──▶ Google Calendar API (create / update / delete event)
        └──▶ gym_bookings.google_calendar_event_id (stored for sync)
```

## 1. Google Cloud setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a project (or use an existing one)
3. Enable **Google Calendar API**
4. Create a **Service Account**:
   - IAM & Admin → Service Accounts → Create
   - Download the JSON key file
5. Create or choose a Google Calendar for gym bookings
6. Share that calendar with the service account email
   (e.g. `gym-sync@your-project.iam.gserviceaccount.com`) with **Make changes to events**
7. Copy the **Calendar ID**:
   - Google Calendar → Settings → your calendar → Integrate calendar → Calendar ID
   - Often looks like `abc123@group.calendar.google.com` or your Gmail for primary calendar

## 2. Run the migration

In Supabase SQL Editor, run:

```
supabase/migrations/003_google_calendar.sql
```

This adds `google_calendar_event_id` to `gym_bookings` and a `calendar_sync_log` table.

## 3. Deploy the Edge Function

Install the [Supabase CLI](https://supabase.com/docs/guides/cli) and link your project:

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
```

Set secrets (paste the full service account JSON as one line):

```bash
supabase secrets set GOOGLE_SERVICE_ACCOUNT_JSON='{"type":"service_account","project_id":"...",...}'
supabase secrets set GOOGLE_CALENDAR_ID='your-calendar-id@group.calendar.google.com'
supabase secrets set ADMIN_NOTIFY_EMAIL='you@gmail.com'
supabase secrets set WEBHOOK_SECRET='choose-a-long-random-string'
```

Deploy:

```bash
supabase functions deploy sync-google-calendar --no-verify-jwt
```

`--no-verify-jwt` is required because Database Webhooks use your custom secret header, not a Supabase JWT.

## 4. Create Database Webhooks

In Supabase Dashboard → **Database** → **Webhooks** → **Create webhook**:

### Webhook A — new booking

| Field | Value |
|-------|-------|
| Name | `gym-booking-created` |
| Table | `gym_bookings` |
| Events | **Insert** |
| HTTP method | POST |
| URL | `https://hpckxhlekmqbpwilukid.supabase.co/functions/v1/sync-google-calendar` |
| Headers | `x-webhook-secret`: same value as `WEBHOOK_SECRET` |

### Webhook B — cancellation / updates

| Field | Value |
|-------|-------|
| Name | `gym-booking-updated` |
| Table | `gym_bookings` |
| Events | **Update** |
| HTTP method | POST |
| URL | same as above |
| Headers | `x-webhook-secret`: same value as `WEBHOOK_SECRET` |

## 5. Notifications

You get notified in two ways:

1. **Google Calendar email** — `ADMIN_NOTIFY_EMAIL` is added as an attendee with `sendUpdates=all`, so Google sends an invitation/notification for each new booking
2. **Calendar reminders** — each event includes email (24h before) and popup (30 min before) reminders

Adjust reminder times in `supabase/functions/sync-google-calendar/index.ts` if needed.

## Troubleshooting

- Check **Edge Function logs**: Supabase Dashboard → Edge Functions → sync-google-calendar → Logs
- Check **sync log** in SQL:
  ```sql
  SELECT * FROM calendar_sync_log ORDER BY created_at DESC LIMIT 20;
  ```
- Ensure the calendar is shared with the service account email
- Ensure `003_google_calendar.sql` has been applied

## Local testing

```bash
supabase functions serve sync-google-calendar --env-file supabase/functions/.env.local --no-verify-jwt
```

Send a test payload:

```bash
curl -X POST http://localhost:54321/functions/v1/sync-google-calendar \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: YOUR_SECRET" \
  -d '{
    "type": "INSERT",
    "table": "gym_bookings",
    "record": {
      "id": "00000000-0000-0000-0000-000000000001",
      "member_id": "YOUR_MEMBER_UUID",
      "start_time": "2026-08-02T09:00:00+08:00",
      "end_time": "2026-08-02T10:00:00+08:00",
      "status": "confirmed",
      "google_calendar_event_id": null
    },
    "old_record": null
  }'
```

---

# Admin blocked times (`admin-blocked-times`)

Separate admin UI at **`/admin`** on your frontend — not shown in the public LIFF app.

## Deploy

```bash
cd frontend
supabase secrets set ADMIN_PIN='choose-a-strong-pin'
supabase functions deploy admin-blocked-times --no-verify-jwt
```

## Usage

1. Visit `https://your-deployed-app.com/admin`
2. Enter the admin PIN
3. Add or delete blocked time ranges (30-minute slots, same hours as the gym)

The Edge Function uses the **service role** to write to `blocked_times`. The PIN is checked on every request via the `x-admin-pin` header.

## Security notes

- Do not link `/admin` from the public booking UI
- Use a long, random PIN
- Bookmark the admin URL privately
- Session PIN is stored in `sessionStorage` only for the browser tab
