import { notFound } from "next/navigation";

/** Sends unknown addresses to the translated "page not found" screen. */
export default function MissingPage() {
  notFound();
}
