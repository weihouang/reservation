import { JWT } from "npm:google-auth-library@9";
import { createClient } from "npm:@supabase/supabase-js@2";

const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar";
const TIMEZONE = "Asia/Taipei";

interface ServiceAccount {
  client_email: string;
  private_key: string;
}

interface GymBooking {
  id: string;
  member_id: string;
  start_time: string;
  end_time: string;
  status: string;
  google_calendar_event_id: string | null;
}

interface WebhookPayload {
  type: "INSERT" | "UPDATE" | "DELETE";
  table: string;
  record: GymBooking | null;
  old_record: GymBooking | null;
}

async function getAccessToken(serviceAccount: ServiceAccount): Promise<string> {
  const client = new JWT({
    email: serviceAccount.client_email,
    key: serviceAccount.private_key,
    scopes: [CALENDAR_SCOPE],
  });

  const token = await client.authorize();
  if (!token.access_token) {
    throw new Error("Failed to obtain Google access token");
  }
  return token.access_token;
}

function formatEventTimes(iso: string): string {
  // Google Calendar accepts RFC3339; strip milliseconds for consistency
  return iso.replace(/\.\d{3}Z$/, "Z");
}

async function createCalendarEvent(
  accessToken: string,
  calendarId: string,
  booking: GymBooking,
  memberName: string,
  adminEmail: string | undefined,
): Promise<string> {
  const body: Record<string, unknown> = {
    summary: `Gym Booking – ${memberName}`,
    description: [
      `Member: ${memberName}`,
      `Booking ID: ${booking.id}`,
      "",
      "Created automatically by gym appointment app.",
    ].join("\n"),
    start: {
      dateTime: formatEventTimes(booking.start_time),
      timeZone: TIMEZONE,
    },
    end: {
      dateTime: formatEventTimes(booking.end_time),
      timeZone: TIMEZONE,
    },
    reminders: {
      useDefault: false,
      overrides: [
        { method: "email", minutes: 24 * 60 },
        { method: "popup", minutes: 30 },
      ],
    },
  };

  if (adminEmail) {
    body.attendees = [{ email: adminEmail, responseStatus: "needsAction" }];
  }

  const sendUpdates = adminEmail ? "all" : "none";

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?sendUpdates=${sendUpdates}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Google Calendar create failed: ${err}`);
  }

  const data = await res.json();
  return data.id as string;
}

async function updateCalendarEvent(
  accessToken: string,
  calendarId: string,
  eventId: string,
  booking: GymBooking,
  memberName: string,
): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}?sendUpdates=all`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        summary: `Gym Booking – ${memberName}`,
        description: `Member: ${memberName}\nBooking ID: ${booking.id}\nStatus: ${booking.status}`,
        start: {
          dateTime: formatEventTimes(booking.start_time),
          timeZone: TIMEZONE,
        },
        end: {
          dateTime: formatEventTimes(booking.end_time),
          timeZone: TIMEZONE,
        },
      }),
    },
  );

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Google Calendar update failed: ${err}`);
  }
}

async function deleteCalendarEvent(
  accessToken: string,
  calendarId: string,
  eventId: string,
): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}?sendUpdates=all`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );

  if (res.status === 404) return;
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Google Calendar delete failed: ${err}`);
  }
}

async function logSync(
  supabase: ReturnType<typeof createClient>,
  bookingId: string | null,
  action: string,
  googleEventId: string | null,
  message: string,
): Promise<void> {
  await supabase.from("calendar_sync_log").insert({
    booking_id: bookingId,
    action,
    google_event_id: googleEventId,
    message,
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, content-type, x-webhook-secret",
      },
    });
  }

  try {
    const webhookSecret = Deno.env.get("WEBHOOK_SECRET");
    if (webhookSecret) {
      const incoming = req.headers.get("x-webhook-secret");
      if (incoming !== webhookSecret) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
    }

    const serviceAccountJson = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON");
    const calendarId = Deno.env.get("GOOGLE_CALENDAR_ID");
    const adminEmail = Deno.env.get("ADMIN_NOTIFY_EMAIL");

    if (!serviceAccountJson || !calendarId) {
      return new Response(
        JSON.stringify({
          error: "Missing GOOGLE_SERVICE_ACCOUNT_JSON or GOOGLE_CALENDAR_ID",
        }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
    }

    const serviceAccount = JSON.parse(serviceAccountJson) as ServiceAccount;
    const payload = (await req.json()) as WebhookPayload;

    if (payload.table !== "gym_bookings") {
      return new Response(JSON.stringify({ skipped: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const record = payload.record;
    const oldRecord = payload.old_record;
    const accessToken = await getAccessToken(serviceAccount);

    // New confirmed booking → create calendar event
    if (
      payload.type === "INSERT" &&
      record?.status === "confirmed" &&
      !record.google_calendar_event_id
    ) {
      const { data: member } = await supabase
        .from("members")
        .select("display_name")
        .eq("id", record.member_id)
        .single();

      const memberName = member?.display_name ?? "Unknown member";
      const eventId = await createCalendarEvent(
        accessToken,
        calendarId,
        record,
        memberName,
        adminEmail,
      );

      await supabase
        .from("gym_bookings")
        .update({ google_calendar_event_id: eventId })
        .eq("id", record.id);

      await logSync(supabase, record.id, "create", eventId, "Event created");

      return new Response(
        JSON.stringify({ ok: true, action: "create", eventId }),
        { headers: { "Content-Type": "application/json" } },
      );
    }

    // Booking cancelled → delete calendar event
    if (
      payload.type === "UPDATE" &&
      record?.status === "cancelled" &&
      oldRecord?.status === "confirmed"
    ) {
      const eventId =
        record.google_calendar_event_id ?? oldRecord.google_calendar_event_id;

      if (eventId) {
        await deleteCalendarEvent(accessToken, calendarId, eventId);
        await supabase
          .from("gym_bookings")
          .update({ google_calendar_event_id: null })
          .eq("id", record.id);
        await logSync(supabase, record.id, "delete", eventId, "Event deleted");
      }

      return new Response(
        JSON.stringify({ ok: true, action: "delete", eventId }),
        { headers: { "Content-Type": "application/json" } },
      );
    }

    // Time changed while still confirmed → update event
    if (
      payload.type === "UPDATE" &&
      record?.status === "confirmed" &&
      record.google_calendar_event_id &&
      (record.start_time !== oldRecord?.start_time ||
        record.end_time !== oldRecord?.end_time)
    ) {
      const { data: member } = await supabase
        .from("members")
        .select("display_name")
        .eq("id", record.member_id)
        .single();

      await updateCalendarEvent(
        accessToken,
        calendarId,
        record.google_calendar_event_id,
        record,
        member?.display_name ?? "Unknown member",
      );

      await logSync(
        supabase,
        record.id,
        "update",
        record.google_calendar_event_id,
        "Event updated",
      );

      return new Response(
        JSON.stringify({ ok: true, action: "update" }),
        { headers: { "Content-Type": "application/json" } },
      );
    }

    return new Response(JSON.stringify({ ok: true, action: "noop" }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("sync-google-calendar error:", message);

    try {
      const supabase = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      );
      await logSync(supabase, null, "error", null, message);
    } catch {
      // ignore logging failure
    }

    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
