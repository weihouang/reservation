#!/usr/bin/env python3
"""Seed time slots for the next N days. Run after initial migration."""

import os
import sys
from datetime import datetime, timedelta, timezone

from dotenv import load_dotenv
from supabase import create_client

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY")

if not SUPABASE_URL or not SUPABASE_SERVICE_KEY:
    print("Set SUPABASE_URL and SUPABASE_SERVICE_KEY in backend/.env")
    sys.exit(1)

db = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)

trainers = db.table("trainers").select("id, name").execute().data or []
classes = db.table("class_types").select("id, name, max_capacity").execute().data or []

mapping = {
    ("Alex Chen", "HIIT Blast"): ["09:00", "17:00"],
    ("Maria Santos", "Yoga Flow"): ["09:00", "17:00"],
    ("James Park", "Strength Training"): ["09:00"],
}

trainer_map = {t["name"]: t["id"] for t in trainers}
class_map = {c["name"]: c for c in classes}

days = int(sys.argv[1]) if len(sys.argv) > 1 else 7
today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
inserted = 0

for day_offset in range(1, days + 1):
    day = today + timedelta(days=day_offset)
    for (trainer_name, class_name), times in mapping.items():
        trainer_id = trainer_map.get(trainer_name)
        class_info = class_map.get(class_name)
        if not trainer_id or not class_info:
            continue
        for time_str in times:
            hour, minute = map(int, time_str.split(":"))
            start = day.replace(hour=hour, minute=minute)
            end = start + timedelta(minutes=60)
            db.table("time_slots").insert({
                "trainer_id": trainer_id,
                "class_type_id": class_info["id"],
                "start_time": start.isoformat(),
                "end_time": end.isoformat(),
                "capacity": class_info["max_capacity"],
            }).execute()
            inserted += 1

print(f"Inserted {inserted} time slots for the next {days} days.")
