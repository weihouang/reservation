import { useCallback, useEffect, useState } from "react";
import { isPast, parseISO } from "date-fns";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { FeedbackModal } from "../components/FeedbackModal";
import { GymBookingCard } from "../components/GymBookingCard";
import type { GymBooking } from "../types";

export function MyAppointmentsPage() {
  const { member } = useAuth();
  const [bookings, setBookings] = useState<GymBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    title: string;
    message: string;
  } | null>(null);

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

    if (error) {
      setFeedback({
        type: "error",
        title: "取消失敗",
        message: error.message,
      });
    } else {
      setFeedback({
        type: "success",
        title: "已取消預約",
        message: "您的預約已成功取消。",
      });
      fetchBookings();
    }

    setCancellingId(null);
  }

  async function handleDelete(bookingId: string) {
    if (!member) return;
    setDeletingId(bookingId);

    const { error } = await supabase.rpc("delete_gym_booking", {
      p_booking_id: bookingId,
      p_member_id: member.id,
    });

    if (error) {
      setFeedback({
        type: "error",
        title: "刪除失敗",
        message: error.message,
      });
    } else {
      setFeedback({
        type: "success",
        title: "已刪除",
        message: "預約紀錄已從列表中移除。",
      });
      fetchBookings();
    }

    setDeletingId(null);
  }

  const upcoming = bookings.filter(
    (b) => b.status === "confirmed" && !isPast(parseISO(b.end_time)),
  );
  const past = bookings.filter(
    (b) => b.status !== "confirmed" || isPast(parseISO(b.end_time)),
  );

  return (
    <div>
      <h2 className="page-heading">預約紀錄</h2>

      {loading ? (
        <div className="empty-state">Loading…</div>
      ) : bookings.length === 0 ? (
        <div className="empty-state">No reservations yet. Book your first session!</div>
      ) : (
        <>
          {upcoming.length > 0 && (
            <section className="appt-section">
              <h3 className="appt-section__title">即將到來</h3>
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
              <h3 className="appt-section__title">過期 / 已取消</h3>
              <div className="slot-list">
                {past.map((booking) => (
                  <GymBookingCard
                    key={booking.id}
                    booking={booking}
                    onDelete={handleDelete}
                    isDeleting={deletingId === booking.id}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <FeedbackModal
        open={feedback !== null}
        type={feedback?.type ?? "success"}
        title={feedback?.title ?? ""}
        message={feedback?.message ?? ""}
        onClose={() => setFeedback(null)}
      />
    </div>
  );
}
