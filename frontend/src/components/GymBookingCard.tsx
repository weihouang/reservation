import { format, parseISO } from "date-fns";
import type { GymBooking } from "../types";
import "./GymBookingCard.css";

interface GymBookingCardProps {
  booking: GymBooking;
  onCancel?: (id: string) => void;
  isCancelling?: boolean;
}

export function GymBookingCard({
  booking,
  onCancel,
  isCancelling,
}: GymBookingCardProps) {
  const start = parseISO(booking.start_time);
  const end = parseISO(booking.end_time);
  const isConfirmed = booking.status === "confirmed";

  return (
    <article className="gym-booking-card">
      <div className="gym-booking-card__header">
        <span className="gym-booking-card__title">Gym Session</span>
        <span className={`gym-booking-card__status gym-booking-card__status--${booking.status}`}>
          {booking.status}
        </span>
      </div>

      <p className="gym-booking-card__date">{format(start, "EEEE, MMM d, yyyy")}</p>
      <p className="gym-booking-card__time">
        {format(start, "h:mm a")} – {format(end, "h:mm a")}
      </p>

      {isConfirmed && onCancel && (
        <button
          type="button"
          className="gym-booking-card__cancel"
          disabled={isCancelling}
          onClick={() => onCancel(booking.id)}
        >
          {isCancelling ? "Cancelling…" : "Cancel"}
        </button>
      )}
    </article>
  );
}
