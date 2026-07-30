import { format } from "date-fns";
import type { TimeBlock } from "../types";
import "./TimeTimeline.css";

interface TimeTimelineProps {
  slots: TimeBlock[];
  startIndex: number | null;
  endIndex: number | null;
  onBlockTap: (index: number) => void;
}

function formatBlockRange(start: Date, end: Date): string {
  return `${format(start, "h:mm a")} – ${format(end, "h:mm a")}`;
}

function occupancyLevel(slot: TimeBlock): "low" | "medium" | "high" | "full" {
  const ratio = slot.occupancy / slot.maxCapacity;
  if (slot.isBlocked) return "full";
  if (ratio >= 1) return "full";
  if (ratio >= 0.7) return "high";
  if (ratio >= 0.4) return "medium";
  return "low";
}

function isInRange(
  index: number,
  start: number | null,
  end: number | null,
): boolean {
  if (start === null) return false;
  if (end === null) return index === start;
  return index >= start && index < end;
}

export function TimeTimeline({
  slots,
  startIndex,
  endIndex,
  onBlockTap,
}: TimeTimelineProps) {
  const selectionHint = (() => {
    if (startIndex === null) return "Tap a time to set start";
    const startBlock = slots[startIndex];
    if (!startBlock) return "Tap a time to set start";

    if (endIndex === null) {
      return `${formatBlockRange(startBlock.start, startBlock.end)}`;
    }

    const endBlock = slots[endIndex - 1];
    if (!endBlock) return formatBlockRange(startBlock.start, startBlock.end);

    return formatBlockRange(startBlock.start, endBlock.end);
  })();

  return (
    <section className="time-timeline">
      <header className="time-timeline__header">
        <h3 className="time-timeline__title">Available Times</h3>
        <p className="time-timeline__hint">{selectionHint}</p>
      </header>

      <div className="time-timeline__list">
        {slots.map((slot) => {
          const unavailable =
            slot.isPast || slot.isBlocked || slot.occupancy >= slot.maxCapacity;
          const selected = isInRange(slot.index, startIndex, endIndex);
          const isStart = slot.index === startIndex;
          const isEnd = endIndex !== null && slot.index === endIndex - 1;
          const level = occupancyLevel(slot);

          return (
            <button
              key={slot.index}
              type="button"
              disabled={unavailable}
              className={[
                "time-timeline__row",
                selected && "time-timeline__row--selected",
                isStart && "time-timeline__row--start",
                isEnd && "time-timeline__row--end",
                unavailable && "time-timeline__row--disabled",
                slot.isBlocked && "time-timeline__row--blocked",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => onBlockTap(slot.index)}
            >
              <span className="time-timeline__label">
                {formatBlockRange(slot.start, slot.end)}
              </span>

              <div className="time-timeline__track">
                
                <div
                  className={`time-timeline__occupancy time-timeline__occupancy--${level}`}
                  style={{
                    width: `${Math.min(100, (slot.occupancy / slot.maxCapacity) * 100)}%`,
                  }}
                />
              </div>

              <span className="time-timeline__meta">
                {slot.isBlocked
                  ? "Closed"
                  : slot.isPast
                    ? "Past"
                    : slot.occupancy >= slot.maxCapacity
                      ? "Full"
                      : `目前人數：${slot.occupancy}`}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
