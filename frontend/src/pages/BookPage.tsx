import { useCallback, useState } from "react";
import {
  addMonths,
  format,
  isBefore,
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
import type { TimeBlock } from "../types";
import "./BookPage.css";

function rangeHasUnavailable(
  slots: TimeBlock[],
  startIndex: number,
  endIndex: number,
): boolean {
  return slots.some(
    (s) =>
      s.index >= startIndex &&
      s.index < endIndex &&
      (s.isBlocked || s.isPast || s.occupancy >= s.maxCapacity),
  );
}

function getSelectionRange(
  slots: TimeBlock[],
  startIndex: number | null,
  endIndex: number | null,
): { start: Date; end: Date } | null {
  if (startIndex === null) return null;

  const startBlock = slots[startIndex];
  if (!startBlock) return null;

  if (endIndex === null) {
    return { start: startBlock.start, end: startBlock.end };
  }

  const lastBlock = slots[endIndex - 1];
  if (!lastBlock) return null;

  return { start: startBlock.start, end: lastBlock.end };
}

export function BookPage() {
  const { member, profile } = useAuth();
  const [selectedDate, setSelectedDate] = useState(startOfDay(new Date()));
  const [viewMonth, setViewMonth] = useState(startOfDay(new Date()));
  const [startIndex, setStartIndex] = useState<number | null>(null);
  const [endIndex, setEndIndex] = useState<number | null>(null);
  const [booking, setBooking] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const { timeBlocks, loading, refetch } = useGymAvailability(selectedDate);
  const calendarDays = useCalendarDays(viewMonth, selectedDate);
  const stripDates = useDateStrip();

  const selection = getSelectionRange(timeBlocks, startIndex, endIndex);

  const handleSelectDate = useCallback((date: Date) => {
    setSelectedDate(startOfDay(date));
    setViewMonth(startOfDay(date));
    setStartIndex(null);
    setEndIndex(null);
    setMessage(null);
  }, []);

  const handleBlockTap = useCallback(
    (index: number) => {
      setMessage(null);

      if (startIndex === null) {
        setStartIndex(index);
        setEndIndex(null);
        return;
      }

      if (endIndex === null) {
        if (index < startIndex) {
          setStartIndex(index);
          setEndIndex(null);
          return;
        }

        const end = index + 1;
        if (rangeHasUnavailable(timeBlocks, startIndex, end)) {
          setMessage({ text: "選中的時間包含不開放時間", type: "error" });
          return;
        }

        setEndIndex(end);
        return;
      }

      setStartIndex(index);
      setEndIndex(null);
    },
    [startIndex, endIndex, timeBlocks],
  );

  const effectiveEndIndex =
    startIndex !== null ? (endIndex ?? startIndex + 1) : null;

  const canReserve =
    startIndex !== null &&
    effectiveEndIndex !== null &&
    effectiveEndIndex > startIndex &&
    !rangeHasUnavailable(timeBlocks, startIndex, effectiveEndIndex);

  async function handleReserve() {
    if (!member || !canReserve || !selection) return;

    const { start: startTime, end: endTime } = selection;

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
      setMessage({ text: "成功預約！", type: "success" });
      setStartIndex(null);
      setEndIndex(null);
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
          slots={timeBlocks}
          startIndex={startIndex}
          endIndex={endIndex}
          onBlockTap={handleBlockTap}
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
            : selection
              ? `預約 ${format(selection.start, "h:mm a")} – ${format(selection.end, "h:mm a")}`
              : "選擇一個時間段"}
        </button>
      </div>
    </div>
  );
}
