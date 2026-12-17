import { z } from "zod";

/** What a form action reports back. Codes are keys in the "errors" dictionary. */
export interface FormState {
  ok?: boolean;
  code?: string;
  errors?: Record<string, string>;
  /** Echoed so a failed submission keeps what was typed. Never contains passwords. */
  values?: Record<string, string>;
}

export type FormAction = (state: FormState, form: FormData) => Promise<FormState>;

export const EMAIL = /^[^\s@<>(),;:"[\]\\]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

export function isPhone(value: string): boolean {
  const digits = value.replace(/\D/g, "").length;
  return /^\+?[0-9 ().-]{7,24}$/.test(value) && digits >= 7 && digits <= 15;
}

/** Long passwords are refused rather than cut: the auth server only compares the first 72 bytes. */
export const isStrongPassword = (value: string) =>
  value.length >= 10 && new TextEncoder().encode(value).length <= 72 && /\p{L}/u.test(value) && /\d/.test(value);

export function toValues(form: FormData): Record<string, string> {
  return Object.fromEntries(
    [...form.entries()].filter((entry): entry is [string, string] =>
      typeof entry[1] === "string" && !entry[0].startsWith("$") && !/password|confirm|current/.test(entry[0])),
  );
}

export const failed = (form: FormData, code: string): FormState => ({ code, values: toValues(form) });

/** Checks a form against a schema. Field problems use dictionary keys as their messages. */
export function parseForm<T extends z.ZodType>(schema: T, form: FormData): { data: z.output<T>; state?: never } | { data?: never; state: FormState } {
  const input: Record<string, FormDataEntryValue | FormDataEntryValue[]> = {};
  for (const key of new Set(form.keys())) {
    const all = form.getAll(key);
    input[key] = all.length > 1 ? all : all[0];
  }
  const result = schema.safeParse(input);
  if (result.success) return { data: result.data };
  const errors: Record<string, string> = {};
  for (const { path, message } of result.error.issues) errors[String(path[0])] ??= message;
  return { state: { errors, code: "CHECK_FIELDS", values: toValues(form) } };
}

const clean = (value: string) => value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();

/** Building blocks for schemas. Everything arrives from a form as text. */
export const field = {
  text: (min: number, max: number) => z.string("required").transform(clean).pipe(z.string().min(min, min ? "required" : "tooLong").max(max, "tooLong")),
  /** Empty becomes null. */
  optional: (max: number) => z.string().optional().transform((value) => clean(value ?? "") || null).pipe(z.string().max(max, "tooLong").nullable()),
  number: (min: number, max: number) => z.string("number").trim().regex(/^-?\d+(\.\d+)?$/, "number").transform(Number).pipe(z.number().min(min, "number").max(max, "number")),
  whole: (min: number, max: number) => z.string("number").trim().regex(/^\d+$/, "number").transform(Number).pipe(z.number().min(min, "number").max(max, "number")),
  optionalNumber: (min: number, max: number) =>
    z.string().optional().transform((value, context) => {
      const text = (value ?? "").trim();
      if (!text) return null;
      const number = Number(text);
      if (/^-?\d+(\.\d+)?$/.test(text) && number >= min && number <= max) return number;
      context.addIssue("number");
      return z.NEVER;
    }),
  checkbox: z.string().optional().transform((value) => value === "on"),
  phone: z.string("phone").trim().refine(isPhone, "phone"),
  optionalPhone: z.string().optional().transform((value) => value?.trim() || null).refine((value) => !value || isPhone(value), "phone"),
  email: z.string("email").trim().toLowerCase().max(254, "email").regex(EMAIL, "email"),
  optionalEmail: z.string().optional().transform((value) => value?.trim().toLowerCase() || null).refine((value) => !value || EMAIL.test(value), "email"),
  uuid: z.uuid("required"),
  optionalUuid: z.string().optional().transform((value) => value || null).pipe(z.uuid("required").nullable()),
  /** A date and time typed in India time. */
  moment: z.string("date").transform((value, context) => {
    const date = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? new Date(`${value}:00+05:30`) : null;
    if (date && !Number.isNaN(date.getTime())) return date.toISOString();
    context.addIssue("date");
    return z.NEVER;
  }),
};
