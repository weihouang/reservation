import { format } from "date-fns";
import "./MonthCalendar.css";

interface MonthCalendarProps {
  viewMonth: Date;
  days: Array<{
    date: Date;
    isCurrentMonth: boolean;
    isSelected: boolean;
    isToday: boolean;
  }>;
  onSelectDate: (date: Date) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
}

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

export function MonthCalendar({
  viewMonth,
  days,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
}: MonthCalendarProps) {
  return (
    <section className="month-calendar">
      <header className="month-calendar__header">
        <button
          type="button"
          className="month-calendar__nav"
          onClick={onPrevMonth}
          aria-label="Previous month"
        >
          ‹
        </button>
        <h2 className="month-calendar__title">
          {format(viewMonth, "MMMM yyyy")}
        </h2>
        <button
          type="button"
          className="month-calendar__nav"
          onClick={onNextMonth}
          aria-label="Next month"
        >
          ›
        </button>
      </header>

      <div className="month-calendar__weekdays">
        {WEEKDAYS.map((day, i) => (
          <span key={`${day}-${i}`} className="month-calendar__weekday">
            {day}
          </span>
        ))}
      </div>

      <div className="month-calendar__grid">
        {days.map(({ date, isCurrentMonth, isSelected, isToday }) => (
          <button
            key={date.toISOString()}
            type="button"
            className={[
              "month-calendar__day",
              !isCurrentMonth && "month-calendar__day--outside",
              isSelected && "month-calendar__day--selected",
              isToday && "month-calendar__day--today",
            ]
              .filter(Boolean)
              .join(" ")}
            onClick={() => onSelectDate(date)}
          >
            {format(date, "d")}
          </button>
        ))}
      </div>
    </section>
  );
}
