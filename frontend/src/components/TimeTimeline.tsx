import { format } from "date-fns";
import type { TimeBlock } from "../types";
import "./TimeTimeline.css";

interface TimeTimelineProps {
  slots: TimeBlock[];
  selectedIndices: Set<number>;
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

function formatSelectionHint(slots: TimeBlock[], selected: Set<number>): string {
  if (selected.size === 0) return "點選時段（可多選）";

  const sorted = [...selected].sort((a, b) => a - b);
  const labels = sorted
    .map((i) => slots[i])
    .filter(Boolean)
    .map((s) => formatBlockRange(s.start, s.end));

  if (labels.length <= 2) return labels.join("、");
  return `已選 ${labels.length} 個時段`;
}

export function TimeTimeline({
  slots,
  selectedIndices,
  onBlockTap,
}: TimeTimelineProps) {
  return (
    <section className="time-timeline">
      <header className="time-timeline__header">
        <h3 className="time-timeline__title">Available Times</h3>
        <p className="time-timeline__hint">
          {formatSelectionHint(slots, selectedIndices)}
        </p>
      </header>

      <div className="time-timeline__list">
        {slots.map((slot) => {
          const unavailable =
            slot.isPast || slot.isBlocked || slot.occupancy >= slot.maxCapacity;
          const selected = selectedIndices.has(slot.index);
          const level = occupancyLevel(slot);

          return (
            <button
              key={slot.index}
              type="button"
              disabled={unavailable}
              aria-pressed={selected}
              className={[
                "time-timeline__row",
                selected && "time-timeline__row--selected",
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
