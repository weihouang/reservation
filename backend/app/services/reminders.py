from datetime import datetime, timedelta, timezone

from supabase import create_client

from app.config import settings
from app.services.line import send_push_message

_supabase = None


def get_supabase():
    global _supabase
    if _supabase is None and settings.supabase_url and settings.supabase_service_key:
        _supabase = create_client(settings.supabase_url, settings.supabase_service_key)
    return _supabase


async def send_appointment_reminders() -> int:
    """Send LINE reminders for appointments starting in ~24 hours."""
    db = get_supabase()
    if not db:
        return 0

    now = datetime.now(timezone.utc)
    window_start = now + timedelta(hours=23)
    window_end = now + timedelta(hours=25)

    result = (
        db.table("appointments")
        .select("*, member:members(line_user_id, display_name), slot:time_slots(start_time, class_type:class_types(name))")
        .eq("status", "confirmed")
        .execute()
    )

    sent = 0
    for appt in result.data or []:
        slot = appt.get("slot") or {}
        start_str = slot.get("start_time")
        if not start_str:
            continue

        start = datetime.fromisoformat(start_str.replace("Z", "+00:00"))
        if not (window_start <= start <= window_end):
            continue

        member = appt.get("member") or {}
        line_user_id = member.get("line_user_id")
        if not line_user_id:
            continue

        class_name = (slot.get("class_type") or {}).get("name", "session")
        time_label = start.strftime("%a %b %d at %I:%M %p")
        message = f"Reminder: Your {class_name} is tomorrow at {time_label}. See you at the gym! 💪"

        try:
            await send_push_message(line_user_id, message)
            sent += 1
        except Exception:
            continue

    return sent
