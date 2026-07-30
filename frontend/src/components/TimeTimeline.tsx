import type { HourSlot } from "../types";
import "./TimeTimeline.css";

interface TimeTimelineProps {
  slots: HourSlot[];
  startHour: number | null;
  endHour: number | null;
  onHourTap: (hour: number) => void;
}

function formatHour(hour: number): string {
  const period = hour >= 12 ? "PM" : "AM";
  const h = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
  return `${h}:00 ${period}`;
}

function occupancyLevel(slot: HourSlot): "low" | "medium" | "high" | "full" {
  const ratio = slot.occupancy / slot.maxCapacity;
  if (slot.isBlocked) return "full";
  if (ratio >= 1) return "full";
  if (ratio >= 0.7) return "high";
  if (ratio >= 0.4) return "medium";
  return "low";
}

function isInRange(hour: number, start: number | null, end: number | null): boolean {
  if (start === null || end === null) return hour === start;
  return hour >= start && hour < end;
}

export function TimeTimeline({
  slots,
  startHour,
  endHour,
  onHourTap,
}: TimeTimelineProps) {
  return (
    <section className="time-timeline">
      <header className="time-timeline__header">
        <h3 className="time-timeline__title">Available Times</h3>
        <p className="time-timeline__hint">
          {startHour === null
            ? "Tap a time to set start"
            : endHour === null
              ? "Tap again to set end"
              : `${formatHour(startHour)} – ${formatHour(endHour)}`}
        </p>
      </header>

      <div className="time-timeline__list">
        {slots.map((slot) => {
          const unavailable =
            slot.isPast || slot.isBlocked || slot.occupancy >= slot.maxCapacity;
          const selected = isInRange(slot.hour, startHour, endHour);
          const isStart = slot.hour === startHour;
          const isEnd = endHour !== null && slot.hour === endHour - 1;
          const level = occupancyLevel(slot);

          return (
            <button
              key={slot.hour}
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
              onClick={() => onHourTap(slot.hour)}
            >
              <span className="time-timeline__label">{formatHour(slot.hour)}</span>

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
                      : `${slot.occupancy}/${slot.maxCapacity}`}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
