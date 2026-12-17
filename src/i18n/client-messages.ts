import type { AbstractIntlMessages } from "next-intl";

const shared = ["common", "navigation", "hero", "reviews", "business", "enquiryForm", "errors", "errorPage"];

/** Only the text that interactive components need is sent to the browser. */
export function clientMessages(messages: AbstractIntlMessages, extra: string[] = []): AbstractIntlMessages {
  return Object.fromEntries([...shared, ...extra].map((name) => [name, messages[name]]));
}
