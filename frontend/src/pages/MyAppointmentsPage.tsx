import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { AppointmentCard } from '../components/AppointmentCard';
import type { Appointment } from '../types';

export function MyAppointmentsPage() {
  const { member } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const fetchAppointments = useCallback(async () => {
    if (!member) return;
    setLoading(true);

    const { data, error } = await supabase
      .from('appointments')
      .select('*, slot:time_slots(*, trainer:trainers(*), class_type:class_types(*))')
      .eq('member_id', member.id)
      .order('created_at', { ascending: false });

    if (!error && data) {
      setAppointments(data as Appointment[]);
    }
    setLoading(false);
  }, [member]);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  async function handleCancel(appointmentId: string) {
    setCancellingId(appointmentId);

    const { error } = await supabase.rpc('cancel_appointment', {
      p_appointment_id: appointmentId,
    });

    if (!error) {
      fetchAppointments();
    }

    setCancellingId(null);
  }

  const upcoming = appointments.filter((a) => a.status === 'confirmed');
  const past = appointments.filter((a) => a.status !== 'confirmed');

  return (
    <div>
      <h2 className="page-heading">My Sessions</h2>

      {loading ? (
        <div className="empty-state">Loading…</div>
      ) : appointments.length === 0 ? (
        <div className="empty-state">No appointments yet. Book your first session!</div>
      ) : (
        <>
          {upcoming.length > 0 && (
            <section className="appt-section">
              <h3 className="appt-section__title">Upcoming</h3>
              <div className="slot-list">
                {upcoming.map((appt) => (
                  <AppointmentCard
                    key={appt.id}
                    appointment={appt}
                    onCancel={handleCancel}
                    isCancelling={cancellingId === appt.id}
                  />
                ))}
              </div>
            </section>
          )}

          {past.length > 0 && (
            <section className="appt-section">
              <h3 className="appt-section__title">Past</h3>
              <div className="slot-list">
                {past.map((appt) => (
                  <AppointmentCard key={appt.id} appointment={appt} onCancel={() => {}} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
