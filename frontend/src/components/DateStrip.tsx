import { format, isSameDay } from "date-fns";
import "./DateStrip.css";

interface DateStripProps {
  dates: Date[];
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
}

export function DateStrip({ dates, selectedDate, onSelectDate }: DateStripProps) {
  return (
    <div className="date-strip" role="listbox" aria-label="Select date">
      {dates.map((date) => {
        const selected = isSameDay(date, selectedDate);
        return (
          <button
            key={date.toISOString()}
            type="button"
            role="option"
            aria-selected={selected}
            className={`date-strip__item${selected ? " date-strip__item--active" : ""}`}
            onClick={() => onSelectDate(date)}
          >
            <span className="date-strip__weekday">{format(date, "EEE")}</span>
            <span className="date-strip__day">{format(date, "d")}</span>
          </button>
        );
      })}
    </div>
  );
}
