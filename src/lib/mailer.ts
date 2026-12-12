import "server-only";
import nodemailer from "nodemailer";
import { topicLabel, type Enquiry } from "./enquiry";

export function isMailConfigured(): boolean {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS, CONTACT_TO_EMAIL } = process.env;
  return Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS && CONTACT_TO_EMAIL);
}

/** Emails one enquiry to the company inbox. Throws if the mail server does not accept it. */
export async function sendEnquiryEmail(enquiry: Enquiry): Promise<void> {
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

  const business = topicLabel(enquiry.business);
  // Plain text only, so nothing a visitor types can act as markup in the inbox.
  await transport.sendMail({
    from: { name: "Kalai Agency website", address: process.env.CONTACT_FROM_EMAIL || process.env.SMTP_USER! },
    to: process.env.CONTACT_TO_EMAIL,
    replyTo: { name: enquiry.name, address: enquiry.email },
    subject: `[${business}] ${enquiry.subject}`,
    text: [
      `New enquiry for ${business}`,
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
