"use client";

import type { ComponentProps } from "react";
import { useRouter } from "@/i18n/navigation";
import { ContactForm } from "../ContactForm";

/** The public enquiry form, pre-filled, which also refreshes the history beside it. */
export function AccountEnquiry(props: Omit<ComponentProps<typeof ContactForm>, "onSent">) {
  const router = useRouter();
  return <ContactForm {...props} onSent={() => router.refresh()} />;
}
