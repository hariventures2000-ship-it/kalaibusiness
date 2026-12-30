import { type NextRequest, NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

/**
 * Map tiles for the live tracking map, fetched by this server so the Google key never reaches a
 * browser. Google's Map Tiles API needs a session token; one is made on first use and reused
 * until shortly before it expires.
 *
 * Only a signed-in owner gets tiles, so the route cannot be used as a free tile server.
 */
const key = process.env.GOOGLE_MAPS_API_KEY?.trim() ?? "";

let session: { token: string; expires: number } | null = null;

async function googleSession(): Promise<string | null> {
  if (session && session.expires > Date.now()) return session.token;
  const response = await fetch(`https://tile.googleapis.com/v1/createSession?key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mapType: "roadmap", language: "en-IN", region: "IN" }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    console.error("[tiles] Google session refused:", response.status);
    return null;
  }
  const data = (await response.json()) as { session?: string; expiry?: string };
  if (!data.session) return null;
  // Renewed an hour early, and at least once a day.
  const expiry = Number(data.expiry) * 1000 || Date.now() + 86_400_000;
  session = { token: data.session, expires: Math.min(expiry - 3_600_000, Date.now() + 86_400_000) };
  return session.token;
}

const whole = (value: string) => (/^\d{1,7}$/.test(value) ? Number(value) : NaN);

export async function GET(_: NextRequest, { params }: { params: Promise<{ z: string; x: string; y: string }> }) {
  const { z: zText, x: xText, y: yText } = await params;
  const z = whole(zText), x = whole(xText), y = whole(yText);
  if (!(z >= 0 && z <= 20) || !(x >= 0 && x < 2 ** z) || !(y >= 0 && y < 2 ** z)) {
    return new NextResponse(null, { status: 404 });
  }

  if (!isSupabaseConfigured) return new NextResponse(null, { status: 401 });
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) return new NextResponse(null, { status: 401 });
  const { data: role } = await supabase.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
  if (role?.role !== "SUPER_ADMIN") return new NextResponse(null, { status: 403 });

  if (!key) return new NextResponse(null, { status: 503 });
  try {
    let token = await googleSession();
    if (!token) return new NextResponse(null, { status: 502 });
    const tileUrl = (value: string) =>
      `https://tile.googleapis.com/v1/2dtiles/${z}/${x}/${y}?session=${encodeURIComponent(value)}&key=${encodeURIComponent(key)}`;
    let upstream = await fetch(tileUrl(token), { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (upstream.status === 401 || upstream.status === 403) {
      // The session may have been withdrawn early: make a new one and try once more.
      session = null;
      token = await googleSession();
      if (!token) return new NextResponse(null, { status: 502 });
      upstream = await fetch(tileUrl(token), { cache: "no-store", signal: AbortSignal.timeout(8000) });
    }
    const type = upstream.headers.get("content-type") ?? "";
    if (!upstream.ok || !type.startsWith("image/")) return new NextResponse(null, { status: 502 });
    return new NextResponse(await upstream.arrayBuffer(), {
      headers: {
        "Content-Type": type,
        // Kept only by the owner's browser, for as long as Google allows.
        "Cache-Control": `private, ${(upstream.headers.get("cache-control") ?? "max-age=3600").replace(/\b(public|private),?\s*/g, "")}`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse(null, { status: 504 });
  }
}
