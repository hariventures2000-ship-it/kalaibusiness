import { type NextRequest, NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

/**
 * Map tiles for the live tracking map, fetched by this server instead of the owner's browser.
 *
 * OpenStreetMap's volunteer tile servers refuse browsers that send no Referer, and privacy
 * settings or extensions often strip it, which left the map showing "Access blocked". Here the
 * server asks with an identifying User-Agent, as OSM's tile policy requires, and keeps each tile
 * for a week so the volunteer servers are asked as little as possible.
 *
 * Only a signed-in owner gets tiles, so the route cannot be used as a free public tile server.
 */
const WEEK = 60 * 60 * 24 * 7;
const USER_AGENT = "KalaiAgencyOwnerPortal/1.0 (+https://admin.kalaibusiness.com)";

const whole = (value: string) => (/^\d{1,7}$/.test(value) ? Number(value) : NaN);

export async function GET(_: NextRequest, { params }: { params: Promise<{ z: string; x: string; y: string }> }) {
  const { z: zText, x: xText, y: yText } = await params;
  const z = whole(zText), x = whole(xText), y = whole(yText);
  if (!(z >= 0 && z <= 19) || !(x >= 0 && x < 2 ** z) || !(y >= 0 && y < 2 ** z)) {
    return new NextResponse(null, { status: 404 });
  }

  if (!isSupabaseConfigured) return new NextResponse(null, { status: 401 });
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) return new NextResponse(null, { status: 401 });
  const { data: role } = await supabase.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
  if (role?.role !== "SUPER_ADMIN") return new NextResponse(null, { status: 403 });

  try {
    const upstream = await fetch(`https://tile.openstreetmap.org/${z}/${x}/${y}.png`, {
      headers: { "User-Agent": USER_AGENT, Referer: "https://admin.kalaibusiness.com/" },
      next: { revalidate: WEEK },
      signal: AbortSignal.timeout(8000),
    });
    const type = upstream.headers.get("content-type") ?? "";
    if (!upstream.ok || !type.startsWith("image/")) return new NextResponse(null, { status: 502 });
    return new NextResponse(await upstream.arrayBuffer(), {
      headers: {
        "Content-Type": type,
        // Kept by the owner's browser only; tiles are public, but the route is not.
        "Cache-Control": `private, max-age=${WEEK}`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse(null, { status: 504 });
  }
}
