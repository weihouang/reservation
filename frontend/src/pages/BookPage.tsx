import { useCallback, useState } from "react";
import {
  addMonths,
  format,
  isBefore,
  startOfDay,
  subMonths,
} from "date-fns";
import { FeedbackModal } from "../components/FeedbackModal";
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

function isBlockAvailable(slots: TimeBlock[], index: number): boolean {
  const block = slots[index];
  if (!block) return false;
  return !block.isPast && !block.isBlocked && block.occupancy < block.maxCapacity;
}

function getSelectedBlocks(
  slots: TimeBlock[],
  selected: Set<number>,
): TimeBlock[] {
  return [...selected]
    .sort((a, b) => a - b)
    .map((i) => slots[i])
    .filter((b): b is TimeBlock => Boolean(b) && isBlockAvailable(slots, b.index));
}

export function BookPage() {
  const { member, profile } = useAuth();
  const [selectedDate, setSelectedDate] = useState(startOfDay(new Date()));
  const [viewMonth, setViewMonth] = useState(startOfDay(new Date()));
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [booking, setBooking] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    title: string;
    message: string;
  } | null>(null);

  const { timeBlocks, loading, refetch } = useGymAvailability(selectedDate);
  const calendarDays = useCalendarDays(viewMonth, selectedDate);
  const stripDates = useDateStrip();

  const selectedBlocks = getSelectedBlocks(timeBlocks, selectedIndices);
  const canReserve = selectedBlocks.length > 0;

  const handleSelectDate = useCallback((date: Date) => {
    setSelectedDate(startOfDay(date));
    setViewMonth(startOfDay(date));
    setSelectedIndices(new Set());
    setFeedback(null);
  }, []);

  const handleBlockTap = useCallback(
    (index: number) => {
      if (!isBlockAvailable(timeBlocks, index)) return;

      setSelectedIndices((prev) => {
        const next = new Set(prev);
        if (next.has(index)) {
          next.delete(index);
        } else {
          next.add(index);
        }
        return next;
      });
    },
    [timeBlocks],
  );

  async function handleReserve() {
    if (!member || !canReserve) return;

    const pastBlock = selectedBlocks.find((b) => isBefore(b.end, new Date()));
    if (pastBlock) {
      setFeedback({
        type: "error",
        title: "無法預約",
        message: "所選時段包含已過去的時間，請重新選擇。",
      });
      return;
    }

    setBooking(true);

    const failed: string[] = [];
    const succeeded: TimeBlock[] = [];

    for (const block of selectedBlocks) {
      const { error } = await supabase.rpc("book_gym_session", {
        p_member_id: member.id,
        p_start_time: block.start.toISOString(),
        p_end_time: block.end.toISOString(),
      });

      if (error) {
        failed.push(`${format(block.start, "h:mm a")} – ${format(block.end, "h:mm a")}`);
      } else {
        succeeded.push(block);
      }
    }

    if (succeeded.length > 0) {
      refetch();
      setSelectedIndices(new Set());

      if (profile && succeeded.length === 1) {
        const block = succeeded[0];
        try {
          await sendAppointmentNotification(
            profile.userId,
            `Gym reserved ${format(block.start, "MMM d")} ${format(block.start, "h:mm a")}–${format(block.end, "h:mm a")} 💪`,
          );
        } catch {
          // best-effort
        }
      }

      if (failed.length === 0) {
        setFeedback({
          type: "success",
          title: "預約成功！",
          message:
            succeeded.length === 1
              ? `已預約 ${format(succeeded[0].start, "M月d日")} ${format(succeeded[0].start, "h:mm a")} – ${format(succeeded[0].end, "h:mm a")}`
              : `已成功預約 ${succeeded.length} 個時段。`,
        });
      } else {
        setFeedback({
          type: "error",
          title: "部分預約失敗",
          message: `成功 ${succeeded.length} 個，失敗：${failed.join("、")}`,
        });
      }
    } else {
      setFeedback({
        type: "error",
        title: "預約失敗",
        message: failed.length > 0 ? "所選時段可能已額滿或不可預約，請重新選擇。" : "請稍後再試。",
      });
    }

    setBooking(false);
  }

  const reserveLabel = (() => {
    if (booking) return "預約中…";
    if (selectedBlocks.length === 0) return "選擇時段";
    if (selectedBlocks.length === 1) {
      const b = selectedBlocks[0];
      return `預約 ${format(b.start, "h:mm a")} – ${format(b.end, "h:mm a")}`;
    }
    return `預約 ${selectedBlocks.length} 個時段`;
  })();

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

      {loading ? (
        <div className="book-page__loading">
          <div className="book-page__spinner" />
          <span>Loading availability…</span>
        </div>
      ) : (
        <TimeTimeline
          slots={timeBlocks}
          selectedIndices={selectedIndices}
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
          {reserveLabel}
        </button>
      </div>

      <FeedbackModal
        open={feedback !== null}
        type={feedback?.type ?? "success"}
        title={feedback?.title ?? ""}
        message={feedback?.message ?? ""}
        onClose={() => setFeedback(null)}
      />
    </div>
  );
}
