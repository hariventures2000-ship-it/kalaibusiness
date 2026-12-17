/** Enquiry rules shared by the browser form and the API, so both always agree. */

export const enquiryTopics = [
  { value: "kalai-travels", label: "Kalai Travels" },
  { value: "kalai-eco-plates", label: "Kalai Eco Plates" },
  { value: "kalai-construction", label: "Kalai Construction" },
  { value: "general", label: "General Enquiry" },
] as const;

export type EnquiryTopic = (typeof enquiryTopics)[number]["value"];

export const fieldLimits = { name: 80, email: 254, phone: 24, business: 32, subject: 120, message: 3000 } as const;

export type EnquiryField = keyof typeof fieldLimits;
export type Enquiry = Record<EnquiryField, string>;
export type EnquiryError = EnquiryField | "tooLong";
export type EnquiryErrors = Partial<Record<EnquiryField, EnquiryError>>;

export const enquiryFields = Object.keys(fieldLimits) as EnquiryField[];

export const topicLabel = (value: string) =>
  enquiryTopics.find((topic) => topic.value === value)?.label ?? "General Enquiry";

// Everything below space except tab and newline, plus DEL.
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Turns unknown input into trimmed strings. Missing or non-text values become empty.
 * Line breaks are removed from single-line fields, where they could inject email headers.
 */
export function normaliseEnquiry(input: Record<string, unknown>): Enquiry {
  const result = {} as Enquiry;
  for (const field of enquiryFields) {
    const value = input[field];
    const raw = typeof value === "string" ? value : "";
    const clean = raw.replace(/\r\n?/g, "\n").replace(CONTROL_CHARS, "");
    result[field] = (field === "message" ? clean : clean.replace(/\s+/g, " ")).trim();
  }
  return result;
}

export const EMAIL = /^[^\s@<>(),;:"[\]\\]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

export function isPhone(value: string): boolean {
  const digits = value.replace(/\D/g, "").length;
  return /^\+?[0-9 ().-]{7,24}$/.test(value) && digits >= 7 && digits <= 15;
}

/** Each problem is a key in the "errors" dictionary, so it can be shown in either language. */
export function validateEnquiry(values: Enquiry): EnquiryErrors {
  const errors: EnquiryErrors = {};
  if (values.name.length < 2) errors.name = "name";
  if (!EMAIL.test(values.email)) errors.email = "email";
  if (!isPhone(values.phone)) errors.phone = "phone";
  if (!enquiryTopics.some((topic) => topic.value === values.business)) errors.business = "business";
  if (values.subject.length < 3) errors.subject = "subject";
  if (values.message.length < 10) errors.message = "message";
  for (const field of enquiryFields) {
    if (!errors[field] && values[field].length > fieldLimits[field]) errors[field] = "tooLong";
  }
  return errors;
}
