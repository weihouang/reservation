import { useCallback, useEffect, useState } from "react";
import { addDays, format, startOfDay } from "date-fns";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { sendAppointmentNotification } from "../lib/api";
import { SlotCard } from "../components/SlotCard";
import type { TimeSlot } from "../types";
import "./BookPage.css";

export function BookPage() {
  const { member, profile } = useAuth();
  const [selectedDate, setSelectedDate] = useState(startOfDay(new Date()));
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const dates = Array.from({ length: 7 }, (_, i) =>
    addDays(startOfDay(new Date()), i),
  );

  // Test if the table has ANY data when filters and joins are removed

  const fetchSlots = useCallback(async () => {
    setLoading(true);
    const dayStart = selectedDate.toISOString();
    const dayEnd = addDays(selectedDate, 1).toISOString();

    const { data, error } = await supabase
      .from("time_slots")
      .select("*, trainer:trainers(*), class_type:class_types(*)")
      .gte("start_time", dayStart)
      .lt("start_time", dayEnd)
      .order("start_time");

    if (!error && data) {
      setSlots(data as TimeSlot[]);
    }
    setLoading(false);
  }, [selectedDate]);

  useEffect(() => {
    fetchSlots();
  }, [fetchSlots]);

  async function handleBook(slotId: string) {
    if (!member) return;
    setBookingId(slotId);
    setMessage(null);

    const { data, error } = await supabase.rpc("book_appointment", {
      p_member_id: member.id,
      p_slot_id: slotId,
    });

    if (error) {
      setMessage(error.message);
    } else if (data) {
      setMessage("Booked successfully!");
      if (profile) {
        try {
          await sendAppointmentNotification(
            profile.userId,
            "Your gym session has been confirmed! See you there 💪",
          );
        } catch {
          // Notification is best-effort
        }
      }
      fetchSlots();
    }

    setBookingId(null);
  }

  return (
    <div className="book-page">
      <h2 className="page-heading">Book a Session</h2>

      <div className="date-picker">
        {dates.map((date) => (
          <button
            key={date.toISOString()}
            className={`date-picker__btn ${
              format(date, "yyyy-MM-dd") === format(selectedDate, "yyyy-MM-dd")
                ? "active"
                : ""
            }`}
            onClick={() => setSelectedDate(date)}
          >
            <span className="date-picker__day">{format(date, "EEE")}</span>
            <span className="date-picker__num">{format(date, "d")}</span>
          </button>
        ))}
      </div>

      {message && <div className="toast">{message}</div>}

      {loading ? (
        <div className="empty-state">Loading slots…</div>
      ) : slots.length === 0 ? (
        <div className="empty-state">No sessions available on this day.</div>
      ) : (
        <div className="slot-list">
          {slots.map((slot) => (
            <SlotCard
              key={slot.id}
              slot={slot}
              onBook={handleBook}
              isBooking={bookingId === slot.id}
            />
          ))}
        </div>
      )}
    </div>
  );
}
