import "server-only";

/** Database rules raise short codes such as DRIVER_UNAVAILABLE. Anything else is logged and kept private. */
export function databaseCode(error: { message: string; code?: string }): string {
  if (/^[A-Z][A-Z_]{3,40}$/.test(error.message)) return error.message;
  if (error.code === "23505") return "ALREADY_EXISTS";
  if (error.code === "23503") return "IN_USE";
  if (error.code === "23P01") return "PERIOD_OVERLAP";
  if (error.code === "23514") return "INVALID_INPUT";
  if (error.code === "42501") return "NOT_ALLOWED";
  console.error("[database]", error.code ?? "", error.message);
  return "GENERIC";
}
