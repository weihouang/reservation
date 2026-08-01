# Gym Appointment App

A LINE LIFF-powered gym appointment booking app built with **React**, **Supabase**, and **Python (FastAPI)**.

Members open the app inside LINE, browse available sessions, book classes, and receive push notification confirmations — no separate login required.

## Architecture

```
┌─────────────────┐     ┌──────────────┐     ┌─────────────────┐
│  React + LIFF   │────▶│   Supabase   │◀────│  Python FastAPI │
│  (Frontend)     │     │  (Database)  │     │  (Backend)      │
└────────┬────────┘     └──────────────┘     └────────┬────────┘
         │                                            │
         └──────────── LINE Messaging API ────────────┘
```

| Layer | Tech | Role |
|-------|------|------|
| Frontend | React + Vite + TypeScript | LIFF app UI for booking |
| Database | Supabase (PostgreSQL) | Members, slots, appointments |
| Backend | Python FastAPI | LINE token verify, push notifications, reminders |

## Features

- **LINE LIFF login** — auto-authenticated via LINE profile
- **Browse sessions** — 7-day calendar with trainer & class info
- **Book / cancel** — atomic booking with capacity checks
- **My Sessions** — view upcoming and past appointments
- **Push notifications** — booking confirmations via LINE Messaging API
- **Reminder cron** — 24-hour appointment reminders
- **Google Calendar sync** — new bookings auto-create calendar events + admin email notifications (Edge Function)

## Setup

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com)
2. Open the SQL Editor and run `supabase/migrations/001_initial_schema.sql`
3. Copy your **Project URL** and **anon key** (frontend) and **service role key** (backend)

### 2. LINE Developers

1. Create a **LINE Login** channel at [developers.line.biz](https://developers.line.biz)
2. Create a **Messaging API** channel (for push notifications)
3. Add a **LIFF app** to your LINE Login channel:
   - Size: Full
   - Endpoint URL: your deployed frontend URL (e.g. `https://your-app.netlify.app`)
4. Copy the **LIFF ID**, **Channel ID**, **Channel Secret**, and **Channel Access Token**

### 3. Frontend

```bash
cd frontend
cp .env.example .env
# Fill in VITE_LIFF_ID, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_API_URL
npm install
npm run dev
```

### 4. Backend

```bash
cd backend
cp .env.example .env
# Fill in LINE and Supabase credentials
python -m venv .venv
source .venv/bin/activate
pip install -e .
uvicorn app.main:app --reload --port 8000
```

### 5. Deploy

Deploy the frontend to Netlify, Vercel, or similar. Update the LIFF Endpoint URL in the LINE Developers Console to match your deployed URL.

For the backend, deploy to Railway, Render, or any Python host. Set the `CORS_ORIGINS` env var to your frontend URL.

### 6. Google Calendar sync (optional)

See [`supabase/functions/README.md`](supabase/functions/README.md) for full setup. Summary:

1. Run `supabase/migrations/003_google_calendar.sql`
2. Create a Google Cloud service account with Calendar API access
3. Share your gym calendar with the service account
4. Deploy `sync-google-calendar` Edge Function and set secrets
5. Add Database Webhooks on `gym_bookings` (INSERT + UPDATE)

No frontend changes needed — bookings sync automatically when created or cancelled.

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| POST | `/api/auth/verify` | Verify LINE ID token |
| POST | `/api/notifications/appointment` | Send booking confirmation push |
| POST | `/api/cron/reminders` | Send 24h appointment reminders |

## Database Schema

- **members** — LINE user profiles
- **trainers** — gym trainers
- **class_types** — HIIT, Yoga, Strength, etc.
- **time_slots** — available session times with capacity
- **appointments** — member bookings

Stored procedures `book_appointment()` and `cancel_appointment()` handle atomic capacity management.

## Dev Mode

Without a LIFF ID configured, the frontend runs in dev mode with a mock user profile so you can test the UI locally.

## License

MIT
