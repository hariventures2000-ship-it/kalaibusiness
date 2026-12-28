import "server-only";

/** PostgREST and Postgres codes for a table or function the database does not have yet. */
const MISSING = new Set(["PGRST205", "PGRST202", "42P01", "42883"]);
let warned = false;

/** True when a migration has not been applied yet. Warns once on the server instead of logging an error per request. */
export function missingSchema(error: { message: string; code?: string }): boolean {
  if (!MISSING.has(error.code ?? "")) return false;
  if (!warned) {
    warned = true;
    console.warn("[database] Some tables or functions are not in the database yet. Apply the latest migration in supabase/migrations.", error.message);
  }
  return true;
}

/** Logs a database problem, unless it only means a migration is pending. */
export function logDatabase(label: string, error: { message: string; code?: string }) {
  if (!missingSchema(error)) console.error(label, error.message);
}

/** Database rules raise short codes such as TOO_SOON. Anything else is logged and kept private. */
export function databaseCode(error: { message: string; code?: string }): string {
  if (/^[A-Z][A-Z_]{3,40}$/.test(error.message)) return error.message;
  if (!missingSchema(error)) console.error("[database]", error.code ?? "", error.message);
  return "GENERIC";
}
