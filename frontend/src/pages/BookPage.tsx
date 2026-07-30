import { useCallback, useState } from "react";
import {
  addMonths,
  format,
  isBefore,
  setHours,
  setMinutes,
  startOfDay,
  subMonths,
} from "date-fns";
import { MonthCalendar } from "../components/MonthCalendar";
import { DateStrip } from "../components/DateStrip";
import { TimeTimeline } from "../components/TimeTimeline";
import { useAuth } from "../context/AuthContext";
import { sendAppointmentNotification } from "../lib/api";
import { supabase } from "../lib/supabase";
import {
  useCalendarDays,
  useDateStrip,
  useGymAvailability,
} from "../hooks/useGymAvailability";
import type { HourSlot } from "../types";
import "./BookPage.css";

function rangeHasUnavailable(
  slots: HourSlot[],
  startHour: number,
  endHour: number,
): boolean {
  return slots.some(
    (s) =>
      s.hour >= startHour &&
      s.hour < endHour &&
      (s.isBlocked || s.isPast || s.occupancy >= s.maxCapacity),
  );
}

export function BookPage() {
  const { member, profile } = useAuth();
  const [selectedDate, setSelectedDate] = useState(startOfDay(new Date()));
  const [viewMonth, setViewMonth] = useState(startOfDay(new Date()));
  const [startHour, setStartHour] = useState<number | null>(null);
  const [endHour, setEndHour] = useState<number | null>(null);
  const [booking, setBooking] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const { hourSlots, loading, refetch } = useGymAvailability(selectedDate);
  const calendarDays = useCalendarDays(viewMonth, selectedDate);
  const stripDates = useDateStrip();

  const handleSelectDate = useCallback((date: Date) => {
    setSelectedDate(startOfDay(date));
    setViewMonth(startOfDay(date));
    setStartHour(null);
    setEndHour(null);
    setMessage(null);
  }, []);

  const handleHourTap = useCallback(
    (hour: number) => {
      setMessage(null);

      if (startHour === null) {
        setStartHour(hour);
        setEndHour(null);
        return;
      }

      if (endHour === null) {
        if (hour <= startHour) {
          setStartHour(hour);
          setEndHour(null);
          return;
        }
        const end = hour + 1;
        if (rangeHasUnavailable(hourSlots, startHour, end)) {
          setMessage({ text: "Selected range includes unavailable hours", type: "error" });
          return;
        }
        setEndHour(end);
        return;
      }

      setStartHour(hour);
      setEndHour(null);
    },
    [startHour, endHour, hourSlots],
  );

  const canReserve =
    startHour !== null &&
    endHour !== null &&
    endHour > startHour &&
    !rangeHasUnavailable(hourSlots, startHour, endHour);

  async function handleReserve() {
    if (!member || !canReserve || startHour === null || endHour === null) return;

    const startTime = setMinutes(setHours(selectedDate, startHour), 0);
    const endTime = setMinutes(setHours(selectedDate, endHour), 0);

    if (isBefore(endTime, new Date())) {
      setMessage({ text: "Cannot book in the past", type: "error" });
      return;
    }

    setBooking(true);
    setMessage(null);

    const { error } = await supabase.rpc("book_gym_session", {
      p_member_id: member.id,
      p_start_time: startTime.toISOString(),
      p_end_time: endTime.toISOString(),
    });

    if (error) {
      setMessage({ text: error.message, type: "error" });
    } else {
      setMessage({ text: "Reserved successfully!", type: "success" });
      setStartHour(null);
      setEndHour(null);
      refetch();

      if (profile) {
        try {
          await sendAppointmentNotification(
            profile.userId,
            `Gym reserved ${format(startTime, "MMM d")} ${format(startTime, "h:mm a")}–${format(endTime, "h:mm a")} 💪`,
          );
        } catch {
          // best-effort
        }
      }
    }

    setBooking(false);
  }

  return (
    <div className="book-page">
      <MonthCalendar
        viewMonth={viewMonth}
        days={calendarDays}
        onSelectDate={handleSelectDate}
        onPrevMonth={() => setViewMonth(subMonths(viewMonth, 1))}
        onNextMonth={() => setViewMonth(addMonths(viewMonth, 1))}
      />

      <DateStrip
        dates={stripDates}
        selectedDate={selectedDate}
        onSelectDate={handleSelectDate}
      />

      {message && (
        <div className={`book-page__toast book-page__toast--${message.type}`}>
          {message.text}
        </div>
      )}

      {loading ? (
        <div className="book-page__loading">
          <div className="book-page__spinner" />
          <span>Loading availability…</span>
        </div>
      ) : (
        <TimeTimeline
          slots={hourSlots}
          startHour={startHour}
          endHour={endHour}
          onHourTap={handleHourTap}
        />
      )}

      <div className="book-page__reserve-bar">
        <button
          type="button"
          className="book-page__reserve-btn"
          disabled={!canReserve || booking}
          onClick={handleReserve}
        >
          {booking
            ? "Reserving…"
            : canReserve && startHour !== null && endHour !== null
              ? `Reserve ${format(setHours(selectedDate, startHour), "h:mm a")} – ${format(setHours(selectedDate, endHour), "h:mm a")}`
              : "Select a time range"}
        </button>
      </div>
    </div>
  );
}
