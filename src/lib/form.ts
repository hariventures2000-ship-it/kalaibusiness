/** What a form action reports back. Codes are keys in the "errors" dictionary. */
export interface FormState {
  ok?: boolean;
  code?: string;
  errors?: Record<string, string>;
  /** Echoed so a failed submission keeps what was typed. Never contains passwords. */
  values?: Record<string, string>;
}

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** One trimmed, single-line text value from a form. */
export function readText(form: FormData, name: string, max = 500): string {
  const value = form.get(name);
  return typeof value === "string" ? value.replace(CONTROL_CHARS, "").replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/** A password exactly as typed. */
export function readSecret(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

/** Long passwords are refused rather than cut: the auth server only compares the first 72 bytes. */
export const isStrongPassword = (value: string) =>
  value.length >= 10 && new TextEncoder().encode(value).length <= 72 && /\p{L}/u.test(value) && /\d/.test(value);
