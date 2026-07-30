import { useCallback, useEffect, useState } from "react";
import {
  addDays,
  addHours,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isBefore,
  isSameDay,
  isSameMonth,
  setHours,
  setMinutes,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { supabase } from "../lib/supabase";
import type { BlockedTime, GymBooking, GymSettings, HourSlot } from "../types";

const DEFAULT_SETTINGS: GymSettings = {
  max_capacity: 20,
  open_hour: 8,
  close_hour: 19,
};

function buildHourSlots(
  date: Date,
  bookings: GymBooking[],
  blocked: BlockedTime[],
  settings: GymSettings,
): HourSlot[] {
  const now = new Date();
  const dayStart = startOfDay(date);
  const slots: HourSlot[] = [];

  for (let hour = settings.open_hour; hour < settings.close_hour; hour++) {
    const hourStart = setMinutes(setHours(dayStart, hour), 0);
    const hourEnd = addHours(hourStart, 1);

    const occupancy = bookings.filter(
      (b) =>
        b.status === "confirmed" &&
        new Date(b.start_time) < hourEnd &&
        new Date(b.end_time) > hourStart,
    ).length;

    const isBlocked = blocked.some(
      (bt) =>
        new Date(bt.start_time) < hourEnd &&
        new Date(bt.end_time) > hourStart,
    );

    const isPast = isBefore(hourEnd, now);

    slots.push({
      hour,
      occupancy,
      maxCapacity: settings.max_capacity,
      isBlocked,
      isPast,
    });
  }

  return slots;
}

export function useGymAvailability(selectedDate: Date) {
  const [settings, setSettings] = useState<GymSettings>(DEFAULT_SETTINGS);
  const [hourSlots, setHourSlots] = useState<HourSlot[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAvailability = useCallback(async () => {
    const dayStart = startOfDay(selectedDate);
    const dayEnd = addDays(dayStart, 1);

    const [settingsRes, bookingsRes, blockedRes] = await Promise.all([
      supabase.from("gym_settings").select("max_capacity, open_hour, close_hour").single(),
      supabase
        .from("gym_bookings")
        .select("*")
        .eq("status", "confirmed")
        .lt("start_time", dayEnd.toISOString())
        .gt("end_time", dayStart.toISOString()),
      supabase
        .from("blocked_times")
        .select("*")
        .lt("start_time", dayEnd.toISOString())
        .gt("end_time", dayStart.toISOString()),
    ]);

    const gymSettings = settingsRes.data ?? DEFAULT_SETTINGS;
    setSettings(gymSettings);
    setHourSlots(
      buildHourSlots(
        selectedDate,
        (bookingsRes.data as GymBooking[]) ?? [],
        (blockedRes.data as BlockedTime[]) ?? [],
        gymSettings,
      ),
    );
    setLoading(false);
  }, [selectedDate]);

  useEffect(() => {
    setLoading(true);
    fetchAvailability();
  }, [fetchAvailability]);

  useEffect(() => {
    const channel = supabase
      .channel(`gym-availability-${format(selectedDate, "yyyy-MM-dd")}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "gym_bookings" },
        () => fetchAvailability(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "blocked_times" },
        () => fetchAvailability(),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedDate, fetchAvailability]);

  return { settings, hourSlots, loading, refetch: fetchAvailability };
}

export function useCalendarDays(viewMonth: Date, selectedDate: Date) {
  const monthStart = startOfMonth(viewMonth);
  const monthEnd = endOfMonth(viewMonth);
  const calStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const calEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });

  return eachDayOfInterval({ start: calStart, end: calEnd }).map((day) => ({
    date: day,
    isCurrentMonth: isSameMonth(day, viewMonth),
    isSelected: isSameDay(day, selectedDate),
    isToday: isSameDay(day, new Date()),
  }));
}

export function useDateStrip(daysAhead = 14) {
  const today = startOfDay(new Date());
  return Array.from({ length: daysAhead }, (_, i) => addDays(today, i));
}

export { subMonths, addMonths, format, isSameDay, startOfDay, setHours, setMinutes };
