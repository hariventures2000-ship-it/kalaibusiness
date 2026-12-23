import type { NextRequest } from "next/server";
import { getAccount } from "@/lib/auth";
import { fetchStaticMap, isMapsConfigured } from "@/lib/maps";
import { takeRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

// Google gives up to about 15 decimal places; anything finer than 6 (10 cm) is rounded off below.
const POINT = /^-?\d{1,2}(\.\d{1,20})?,-?\d{1,3}(\.\d{1,20})?$/;
// The booking form sends the shortened line (at most 6000 characters); older open forms may send more.
const POLYLINE = /^[\x3f-\x7e]{1,12000}$/;

function point(value: string | null): [number, number] | null {
  if (!value || !POINT.test(value)) return null;
  const [lat, lng] = value.split(",").map((part) => Math.round(Number(part) * 1e6) / 1e6);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lat, lng] : null;
}

/** The route preview in the booking form. Signed-in customers only, and counted. */
export async function GET(request: NextRequest) {
  const account = await getAccount();
  if (!isMapsConfigured || !account || account.profile.status !== "active") return new Response(null, { status: 404 });
  const query = request.nextUrl.searchParams;
  const polyline = query.get("p");
  const pickup = point(query.get("a"));
  const drop = point(query.get("b"));
  if (!pickup || !drop || (polyline && !POLYLINE.test(polyline))) return new Response(null, { status: 400 });
  if (!(await takeRateLimit("map-preview", 60, 600, account.profile.id))) return new Response(null, { status: 429 });
  const image = await fetchStaticMap({ polyline, pickup, drop }).catch(() => null);
  if (!image?.ok || !image.headers.get("content-type")?.startsWith("image/")) return new Response(null, { status: 502 });
  return new Response(image.body, {
    headers: { "Content-Type": image.headers.get("content-type")!, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}
