import { format, parseISO } from 'date-fns';
import type { Appointment } from '../types';
import './AppointmentCard.css';

interface AppointmentCardProps {
  appointment: Appointment;
  onCancel: (id: string) => void;
  isCancelling?: boolean;
}

export function AppointmentCard({ appointment, onCancel, isCancelling }: AppointmentCardProps) {
  const slot = appointment.slot;
  const start = slot ? parseISO(slot.start_time) : null;
  const end = slot ? parseISO(slot.end_time) : null;

  return (
    <div className="appt-card">
      <div className="appt-card__top">
        <span className="appt-card__class">{slot?.class_type?.name ?? 'Class'}</span>
        <span className={`appt-card__status appt-card__status--${appointment.status}`}>
          {appointment.status}
        </span>
      </div>

      {start && end && (
        <div className="appt-card__time">
          {format(start, 'EEE, MMM d · h:mm a')} – {format(end, 'h:mm a')}
        </div>
      )}

      {slot?.trainer && (
        <div className="appt-card__trainer">Trainer: {slot.trainer.name}</div>
      )}

      {appointment.status === 'confirmed' && (
        <button
          className="appt-card__cancel"
          disabled={isCancelling}
          onClick={() => onCancel(appointment.id)}
        >
          {isCancelling ? 'Cancelling…' : 'Cancel'}
        </button>
      )}
    </div>
  );
}
