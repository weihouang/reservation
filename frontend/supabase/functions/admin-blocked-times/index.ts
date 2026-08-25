import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, x-admin-pin",
};

interface BlockedTimeRow {
  id: string;
  start_time: string;
  end_time: string;
  reason: string | null;
  created_at: string;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

function verifyPin(pin: string | null): boolean {
  const expected = Deno.env.get("ADMIN_PIN");
  if (!expected || !pin) return false;
  return timingSafeEqual(pin, expected);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const pin = req.headers.get("x-admin-pin");
  if (!verifyPin(pin)) {
    return jsonResponse({ error: "Invalid admin PIN" }, 401);
  }

  let body: {
    action?: string;
    start_time?: string;
    end_time?: string;
    reason?: string;
    id?: string;
  };

  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    if (body.action === "list") {
      const { data, error } = await supabase
        .from("blocked_times")
        .select("*")
        .gte("end_time", new Date().toISOString())
        .order("start_time", { ascending: true });

      if (error) throw error;
      return jsonResponse({ data: data as BlockedTimeRow[] });
    }

    if (body.action === "create") {
      const { start_time, end_time, reason } = body;
      if (!start_time || !end_time) {
        return jsonResponse({ error: "start_time and end_time are required" }, 400);
      }

      if (new Date(end_time) <= new Date(start_time)) {
        return jsonResponse({ error: "End time must be after start time" }, 400);
      }

      const { data, error } = await supabase
        .from("blocked_times")
        .insert({
          start_time,
          end_time,
          reason: reason?.trim() || null,
        })
        .select()
        .single();

      if (error) throw error;
      return jsonResponse({ data });
    }

    if (body.action === "delete") {
      if (!body.id) {
        return jsonResponse({ error: "id is required" }, 400);
      }

      const { error } = await supabase
        .from("blocked_times")
        .delete()
        .eq("id", body.id);

      if (error) throw error;
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: "Unknown action" }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("admin-blocked-times error:", message);
    return jsonResponse({ error: message }, 500);
  }
});
