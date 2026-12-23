import { visitCalendar } from "@/pocs/micro-saas/domain/ics";
import { getGuestBooking } from "@/pocs/micro-saas/server/queries";

/** The booking as an .ics file for the customer's own calendar. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { booking, shop } = await getGuestBooking((await params).id);
  if (booking.status === "cancelled") return new Response("취소된 예약이에요.", { status: 410 });
  const ics = visitCalendar(
    {
      id: booking.id,
      date: booking.date,
      startMinute: booking.startMinute,
      durationMinutes: booking.durationMinutes,
      confirmed: booking.status === "confirmed",
      summary: `${booking.serviceName} · ${shop.name}`,
      location: shop.address,
      description: [`전화 ${shop.phone}`, shop.cancelPolicy, "예약잇다 데모 예약이에요. 실제 매장 예약이 아니에요."]
        .filter(Boolean)
        .join("\n"),
      createdAt: booking.createdAt,
      updatedAt: booking.updatedAt,
    },
    new Date(),
  );
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="booking-${booking.date}.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
