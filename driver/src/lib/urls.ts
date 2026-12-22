const driverUrl = (process.env.NEXT_PUBLIC_DRIVER_URL || "http://localhost:3002").replace(/\/$/, "");

/** Where Supabase sends drivers back after Google, an invitation, or a password link. */
export const callbackUrl = (next: string) => `${driverUrl}/auth/callback?next=${encodeURIComponent(next)}`;
