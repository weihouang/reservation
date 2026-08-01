export interface Member {
  id: string;
  line_user_id: string;
  display_name: string;
  picture_url: string | null;
  created_at: string;
}

export interface Trainer {
  id: string;
  name: string;
  specialty: string;
  bio: string | null;
  avatar_url: string | null;
}

export interface ClassType {
  id: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  max_capacity: number;
  color: string;
}

export interface TimeSlot {
  id: string;
  trainer_id: string;
  class_type_id: string;
  start_time: string;
  end_time: string;
  capacity: number;
  booked_count: number;
  trainer?: Trainer;
  class_type?: ClassType;
}

export interface Appointment {
  id: string;
  member_id: string;
  slot_id: string;
  status: "confirmed" | "cancelled" | "completed";
  notes: string | null;
  created_at: string;
  slot?: TimeSlot;
}

export interface LiffProfile {
  userId: string;
  displayName: string;
  pictureUrl?: string;
}

export interface GymSettings {
  max_capacity: number;
  open_hour: number;
  close_hour: number;
}

export interface BlockedTime {
  id: string;
  start_time: string;
  end_time: string;
  reason: string | null;
}

export interface GymBooking {
  id: string;
  member_id: string;
  start_time: string;
  end_time: string;
  status: "confirmed" | "cancelled" | "completed";
  google_calendar_event_id?: string | null;
  created_at: string;
}

export interface TimeBlock {
  index: number;
  start: Date;
  end: Date;
  occupancy: number;
  maxCapacity: number;
  isBlocked: boolean;
  isPast: boolean;
}
