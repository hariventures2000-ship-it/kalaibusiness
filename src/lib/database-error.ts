import "server-only";

/** Database rules raise short codes such as TOO_SOON. Anything else is logged and kept private. */
export function databaseCode(error: { message: string; code?: string }): string {
  if (/^[A-Z][A-Z_]{3,40}$/.test(error.message)) return error.message;
  console.error("[database]", error.code ?? "", error.message);
  return "GENERIC";
}
