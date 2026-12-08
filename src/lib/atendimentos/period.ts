export type AttendanceDateRange = { start: string; end: string };

function calendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T12:00:00Z");
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

export function attendanceDateRange(start: unknown, end: unknown): AttendanceDateRange | undefined {
  return calendarDate(start) && calendarDate(end) && start <= end ? { start, end } : undefined;
}

const saoPauloDate = new Intl.DateTimeFormat("sv-SE", {
  dateStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export function matchesAttendanceDateRange(createdAt: string, range: AttendanceDateRange): boolean {
  const instant = new Date(createdAt);
  if (!Number.isFinite(instant.valueOf())) return false;
  const date = saoPauloDate.format(instant);
  return date >= range.start && date <= range.end;
}
