/** One visit as an iCalendar file (RFC 5545), so the customer can add it to any phone calendar. */

export interface CalendarVisit {
  id: string;
  /** Seoul calendar day and minutes from midnight. */
  date: string;
  startMinute: number;
  durationMinutes: number;
  confirmed: boolean;
  summary: string;
  location: string;
  description: string;
  createdAt: Date;
  updatedAt: Date;
}

export function visitCalendar(visit: CalendarVisit, now: Date): string {
  const start = seoulInstant(visit.date, visit.startMinute);
  const end = new Date(start.getTime() + visit.durationMinutes * 60_000);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//YeyakItda//Booking//KO",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${visit.id}@yeyakitda`,
    `DTSTAMP:${utcStamp(now)}`,
    `LAST-MODIFIED:${utcStamp(visit.updatedAt)}`,
    // Grows with every change, so a calendar replaces the event it already has under this UID.
    `SEQUENCE:${Math.max(0, Math.floor((visit.updatedAt.getTime() - visit.createdAt.getTime()) / 1000))}`,
    `DTSTART:${utcStamp(start)}`,
    `DTEND:${utcStamp(end)}`,
    `STATUS:${visit.confirmed ? "CONFIRMED" : "TENTATIVE"}`,
    `SUMMARY:${escapeText(visit.summary)}`,
    `LOCATION:${escapeText(visit.location)}`,
    `DESCRIPTION:${escapeText(visit.description)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .map(foldLine)
    .join("\r\n")
    .concat("\r\n");
}

/** Korea has no daylight saving time: Seoul is always UTC+9. */
function seoulInstant(date: string, minute: number): Date {
  return new Date(new Date(`${date}T00:00:00+09:00`).getTime() + minute * 60_000);
}

const utcStamp = (instant: Date) => `${instant.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;

const escapeText = (text: string) =>
  text.replace(/[\\;,]/g, (char) => `\\${char}`).replace(/\r\n|\r|\n/g, "\\n");

/** Lines may hold 75 octets; longer ones continue after a line break and a space. */
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  let folded = "";
  let octets = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (octets + size > 74) {
      folded += "\r\n ";
      octets = 1;
    }
    folded += char;
    octets += size;
  }
  return folded;
}
