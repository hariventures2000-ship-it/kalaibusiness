import "server-only";
import { cache } from "react";
import { createClient } from "./supabase/server";

/** Office contacts and the location interval. Missing contacts stay empty: nothing is made up. */
export const getSettings = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("company_settings").select("phone, whatsapp, email, business_hours_en, business_hours_ta, location_interval_seconds").maybeSingle();
  return {
    phone: (data?.phone as string | null) ?? null,
    whatsapp: (data?.whatsapp as string | null) ?? null,
    email: (data?.email as string | null) ?? null,
    hoursEn: (data?.business_hours_en as string | null) ?? null,
    hoursTa: (data?.business_hours_ta as string | null) ?? null,
    locationEvery: Number(data?.location_interval_seconds ?? 10),
  };
});
