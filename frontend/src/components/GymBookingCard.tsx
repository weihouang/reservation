import { format, isPast, parseISO } from "date-fns";
import type { GymBooking } from "../types";
import "./GymBookingCard.css";

interface GymBookingCardProps {
  booking: GymBooking;
  onCancel?: (id: string) => void;
  onDelete?: (id: string) => void;
  isCancelling?: boolean;
  isDeleting?: boolean;
}

export function GymBookingCard({
  booking,
  onCancel,
  onDelete,
  isCancelling,
  isDeleting,
}: GymBookingCardProps) {
  const start = parseISO(booking.start_time);
  const end = parseISO(booking.end_time);
  const isConfirmed = booking.status === "confirmed";
  const isUpcoming = isConfirmed && !isPast(end);
  const canDelete =
    !isUpcoming && (booking.status === "cancelled" || booking.status === "completed" || isPast(end));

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

      <div className="gym-booking-card__actions">
        {isUpcoming && onCancel && (
          <button
            type="button"
            className="gym-booking-card__cancel"
            disabled={isCancelling}
            onClick={() => onCancel(booking.id)}
          >
            {isCancelling ? "正在取消…" : "取消預約"}
          </button>
        )}

        {canDelete && onDelete && (
          <button
            type="button"
            className="gym-booking-card__delete"
            disabled={isDeleting}
            onClick={() => onDelete(booking.id)}
          >
            {isDeleting ? "刪除中…" : "刪除紀錄"}
          </button>
        )}
      </div>
    </article>
  );
}
