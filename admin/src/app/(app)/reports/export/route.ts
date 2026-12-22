import type { NextRequest } from "next/server";
import { checkOwner } from "@/lib/access";
import { takeRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

const isDate = (value: string | null): value is string => Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)));
const MAX_ROWS = 5000;

/** Quotes a value for CSV, and stops spreadsheet programs from treating text as a formula. */
function cell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Bookings made in a date range, as a spreadsheet file. Read with the signed-in person's own
 * database permissions, so it contains exactly what they could already see.
 */
export async function GET(request: NextRequest) {
  const account = await checkOwner();
  if (!account) return new Response("Not allowed", { status: 403 });
  if (!(await takeRateLimit("export", 20, 3600, account.id))) return new Response("Too many exports. Try again later.", { status: 429 });
  const query = request.nextUrl.searchParams;
  const from = isDate(query.get("from")) ? query.get("from")! : null;
  const to = isDate(query.get("to")) ? query.get("to")! : null;
  if (!from || !to || to < from) return new Response("Choose a valid date range.", { status: 400 });

  const supabase = await createClient();
  const { data, error } = await supabase.from("bookings")
    .select("reference, created_at, status, payment_status, payment_method, contact_name, contact_phone, contact_email, trip_type, pickup_location, drop_location, starts_at, ends_at, distance_km, passenger_count, vehicle_name, estimated_total, final_fare, cancellation_fee, payments(amount)")
    .gte("created_at", `${from}T00:00:00+05:30`)
    .lt("created_at", new Date(Date.parse(`${to}T00:00:00+05:30`) + 86_400_000).toISOString())
    .order("created_at").limit(MAX_ROWS);
  if (error) return new Response("The report could not be created.", { status: 500 });

  const head = ["Reference", "Created", "Status", "Payment status", "Payment method", "Customer", "Phone", "Email", "Trip type", "Pickup", "Destination",
    "Pickup time", "End time", "Distance km", "Passengers", "Vehicle", "Estimated fare", "Final fare", "Paid", "Cancellation fee"];
  const rows = (data ?? []).map((row) => [
    row.reference, row.created_at, row.status, row.payment_status, row.payment_method, row.contact_name, row.contact_phone, row.contact_email,
    row.trip_type, row.pickup_location, row.drop_location, row.starts_at, row.ends_at, row.distance_km, row.passenger_count, row.vehicle_name,
    row.estimated_total, row.final_fare, (row.payments as { amount: number }[]).reduce((sum, item) => sum + Number(item.amount), 0), row.cancellation_fee,
  ]);
  const csv = "\uFEFF" + [head, ...rows].map((line) => line.map(cell).join(",")).join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="kalai-travels-bookings-${from}-to-${to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
