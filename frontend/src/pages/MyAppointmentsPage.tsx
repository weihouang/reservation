import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { GymBookingCard } from "../components/GymBookingCard";
import type { GymBooking } from "../types";

export function MyAppointmentsPage() {
  const { member } = useAuth();
  const [bookings, setBookings] = useState<GymBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const fetchBookings = useCallback(async () => {
    if (!member) return;
    setLoading(true);

    const { data, error } = await supabase
      .from("gym_bookings")
      .select("*")
      .eq("member_id", member.id)
      .order("start_time", { ascending: false });

    if (!error && data) {
      setBookings(data as GymBooking[]);
    }
    setLoading(false);
  }, [member]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  useEffect(() => {
    if (!member) return;

    const channel = supabase
      .channel("my-gym-bookings")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "gym_bookings" },
        () => fetchBookings(),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [member, fetchBookings]);

  async function handleCancel(bookingId: string) {
    setCancellingId(bookingId);

    const { error } = await supabase.rpc("cancel_gym_booking", {
      p_booking_id: bookingId,
    });

    if (!error) {
      fetchBookings();
    }

    setCancellingId(null);
  }

  const upcoming = bookings.filter((b) => b.status === "confirmed");
  const past = bookings.filter((b) => b.status !== "confirmed");

  return (
    <div>
      <h2 className="page-heading">My Sessions</h2>

      {loading ? (
        <div className="empty-state">Loading…</div>
      ) : bookings.length === 0 ? (
        <div className="empty-state">No reservations yet. Book your first session!</div>
      ) : (
        <>
          {upcoming.length > 0 && (
            <section className="appt-section">
              <h3 className="appt-section__title">Upcoming</h3>
              <div className="slot-list">
                {upcoming.map((booking) => (
                  <GymBookingCard
                    key={booking.id}
                    booking={booking}
                    onCancel={handleCancel}
                    isCancelling={cancellingId === booking.id}
                  />
                ))}
              </div>
            </section>
          )}

          {past.length > 0 && (
            <section className="appt-section">
              <h3 className="appt-section__title">Past</h3>
              <div className="slot-list">
                {past.map((booking) => (
                  <GymBookingCard key={booking.id} booking={booking} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
