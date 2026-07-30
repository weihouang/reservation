import { useCallback, useEffect, useState } from "react";
import {
  addDays,
  addMinutes,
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
import type { BlockedTime, GymBooking, GymSettings, TimeBlock } from "../types";

const BLOCK_MINUTES = 30;

const DEFAULT_SETTINGS: GymSettings = {
  max_capacity: 99,
  open_hour: 8,
  close_hour: 19,
};

function blockStartTime(date: Date, openHour: number, index: number): Date {
  const totalMinutes = openHour * 60 + index * BLOCK_MINUTES;
  return setMinutes(
    setHours(startOfDay(date), Math.floor(totalMinutes / 60)),
    totalMinutes % 60,
  );
}

function blockCount(settings: GymSettings): number {
  return (settings.close_hour - settings.open_hour) * (60 / BLOCK_MINUTES);
}

function buildTimeBlocks(
  date: Date,
  bookings: GymBooking[],
  blocked: BlockedTime[],
  settings: GymSettings,
): TimeBlock[] {
  const now = new Date();
  const slots: TimeBlock[] = [];

  for (let index = 0; index < blockCount(settings); index++) {
    const start = blockStartTime(date, settings.open_hour, index);
    const end = addMinutes(start, BLOCK_MINUTES);

    const occupancy = bookings.filter(
      (b) =>
        b.status === "confirmed" &&
        new Date(b.start_time) < end &&
        new Date(b.end_time) > start,
    ).length;

    const isBlocked = blocked.some(
      (bt) =>
        new Date(bt.start_time) < end &&
        new Date(bt.end_time) > start,
    );

    const isPast = isBefore(end, now);

    slots.push({
      index,
      start,
      end,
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
  const [timeBlocks, setTimeBlocks] = useState<TimeBlock[]>([]);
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
    setTimeBlocks(
      buildTimeBlocks(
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

  return { settings, timeBlocks, loading, refetch: fetchAvailability };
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
