/** Vietnam's offset from UTC in milliseconds (UTC+7, no daylight saving), where every company works. */
export const VIETNAM_MS = 7 * 3_600_000;

/** The day a time falls on in Vietnam, `YYYY-MM-DD`. */
export const vietnamDay = (now: number) => new Date(now + VIETNAM_MS).toISOString().slice(0, 10);

/** The moment, in milliseconds since the epoch, of a time of day `HH:MM` on a Vietnam calendar day. */
export const vietnamAt = (day: string, time: string) => {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  const [hour, minute] = time.split(':').map(Number) as [number, number];
  return Date.UTC(year, month - 1, date, hour, minute) - VIETNAM_MS;
};
