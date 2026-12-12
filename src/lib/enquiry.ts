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
export type EnquiryErrors = Partial<Record<EnquiryField, string>>;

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

const EMAIL = /^[^\s@<>(),;:"[\]\\]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
const PHONE = /^\+?[\d\s().-]+$/;

export function validateEnquiry(values: Enquiry): EnquiryErrors {
  const errors: EnquiryErrors = {};

  if (values.name.length < 2) errors.name = "Enter your full name.";

  if (!values.email) errors.email = "Enter your email address.";
  else if (!EMAIL.test(values.email)) errors.email = "Enter a valid email, like name@example.com.";

  const digitCount = values.phone.replace(/\D/g, "").length;
  if (!values.phone) errors.phone = "Enter your phone number.";
  else if (!PHONE.test(values.phone) || digitCount < 7 || digitCount > 15)
    errors.phone = "Enter a valid phone number with 7 to 15 digits.";

  if (!enquiryTopics.some((topic) => topic.value === values.business))
    errors.business = "Choose which business this is about.";

  if (values.subject.length < 3) errors.subject = "Add a short subject.";
  if (values.message.length < 10) errors.message = "Tell us a little more, at least 10 characters.";

  for (const field of enquiryFields) {
    if (!errors[field] && values[field].length > fieldLimits[field])
      errors[field] = `Keep this under ${fieldLimits[field]} characters.`;
  }
  return errors;
}
