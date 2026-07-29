import { format, parseISO } from 'date-fns';
import type { TimeSlot } from '../types';
import './SlotCard.css';

interface SlotCardProps {
  slot: TimeSlot;
  onBook: (slotId: string) => void;
  isBooking?: boolean;
}

export function SlotCard({ slot, onBook, isBooking }: SlotCardProps) {
  const start = parseISO(slot.start_time);
  const end = parseISO(slot.end_time);
  const spotsLeft = slot.capacity - slot.booked_count;
  const isFull = spotsLeft <= 0;

  return (
    <div className="slot-card" style={{ borderLeftColor: slot.class_type?.color ?? '#6366f1' }}>
      <div className="slot-card__header">
        <span className="slot-card__class">{slot.class_type?.name ?? 'Class'}</span>
        <span className={`slot-card__badge ${isFull ? 'slot-card__badge--full' : ''}`}>
          {isFull ? 'Full' : `${spotsLeft} left`}
        </span>
      </div>

      <div className="slot-card__time">
        {format(start, 'h:mm a')} – {format(end, 'h:mm a')}
      </div>

      {slot.trainer && (
        <div className="slot-card__trainer">
          with {slot.trainer.name}
          {slot.trainer.specialty && (
            <span className="slot-card__specialty"> · {slot.trainer.specialty}</span>
          )}
        </div>
      )}

      <button
        className="slot-card__btn"
        disabled={isFull || isBooking}
        onClick={() => onBook(slot.id)}
      >
        {isBooking ? 'Booking…' : isFull ? 'Full' : 'Book Now'}
      </button>
    </div>
  );
}
