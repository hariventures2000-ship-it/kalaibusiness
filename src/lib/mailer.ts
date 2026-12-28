import "server-only";
import { getTranslations } from "next-intl/server";
import nodemailer from "nodemailer";
import { topicLabel, type Enquiry } from "./enquiry";

export function isMailConfigured(): boolean {
  return isSmtpConfigured() && Boolean(process.env.CONTACT_TO_EMAIL);
}

/** Whether a mail server is set up, for forms that name their own inbox. */
export function isSmtpConfigured(): boolean {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
  return Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS);
}

interface Mail {
  to: string | string[];
  subject: string;
  // Plain text only, so nothing a visitor types can act as markup in the inbox.
  text: string;
  replyTo?: { name: string; address: string };
}

async function send(mail: Mail): Promise<void> {
  const port = Number(process.env.SMTP_PORT || 465);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    // On other ports, refuse to send credentials or customer details unencrypted.
    requireTLS: port !== 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  });
  await transport.sendMail({
    from: { name: "Kalai Agency", address: process.env.CONTACT_FROM_EMAIL || process.env.SMTP_USER! },
    ...mail,
  });
}

/** Emails one enquiry to the company inbox, or to the inboxes given. Throws if the mail server does not accept it. */
export async function sendEnquiryEmail(enquiry: Enquiry, isQuotation: boolean, to?: string[]): Promise<void> {
  const business = topicLabel(enquiry.business);
  await send({
    to: to?.length ? to : process.env.CONTACT_TO_EMAIL!,
    replyTo: { name: enquiry.name, address: enquiry.email },
    subject: `[${business}] ${enquiry.subject}`,
    text: [
      `New ${isQuotation ? "quotation request" : "enquiry"} for ${business}`,
      "",
      `Name:    ${enquiry.name}`,
      `Email:   ${enquiry.email}`,
      `Phone:   ${enquiry.phone}`,
      `Subject: ${enquiry.subject}`,
      "",
      enquiry.message,
      "",
      "Reply to this email to answer the customer directly.",
    ].join("\n"),
  });
}

interface BookingMail {
  locale: "en" | "ta";
  name: string;
  email: string;
  reference: string;
  vehicle: string;
  pickup: string;
  drop: string;
  start: string;
  url: string;
}

/** Tells the customer and the company about a new request. Never throws: the booking is already saved. */
export async function sendBookingEmails({ locale, email, ...booking }: BookingMail): Promise<void> {
  if (!isMailConfigured()) return;
  const t = await getTranslations({ locale, namespace: "email" });
  const results = await Promise.allSettled([
    send({ to: email, subject: t("bookingSubject", booking), text: t("bookingBody", booking) }),
    send({
      to: process.env.CONTACT_TO_EMAIL!,
      subject: `New booking request ${booking.reference}`,
      text: `${booking.name} requested ${booking.vehicle}.\n${booking.pickup} to ${booking.drop}\nPickup: ${booking.start}\n\nOpen the admin site to confirm it.`,
    }),
  ]);
  results.forEach((result) => {
    if (result.status === "rejected") console.error("[mail] Booking email failed:", (result.reason as Error)?.message ?? "unknown");
  });
}

interface EcoOrderMail {
  locale: "en" | "ta";
  kind: "placed" | "paid";
  name: string;
  email: string;
  number: string;
  total: number;
  method: "online" | "cod";
  url: string;
}

/** Order confirmation for the customer and a note for the company inbox. Never throws. */
export async function sendEcoOrderEmails({ locale, kind, email, ...order }: EcoOrderMail): Promise<void> {
  if (!isMailConfigured()) return;
  const t = await getTranslations({ locale, namespace: "email" });
  const total = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(order.total);
  const values = { name: order.name || "", number: order.number, total, url: order.url };
  const results = await Promise.allSettled([
    send({ to: email, subject: t("ecoOrderSubject", values), text: t(kind === "paid" ? "ecoPaidBody" : "ecoPlacedBody", values) }),
    send({
      to: process.env.CONTACT_TO_EMAIL!,
      subject: `New Eco Plates order ${order.number}`,
      text: `${order.name} placed order ${order.number} for ${total} (${order.method === "cod" ? "cash on delivery" : "paid online"}).\n\nOpen the admin site to process it.`,
    }),
  ]);
  results.forEach((result) => {
    if (result.status === "rejected") console.error("[mail] Order email failed:", (result.reason as Error)?.message ?? "unknown");
  });
}
