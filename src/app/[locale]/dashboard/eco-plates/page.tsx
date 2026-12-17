import type { Metadata } from "next";
import { BusinessModule } from "@/components/account/BusinessModule";

export const metadata: Metadata = { title: "Kalai Eco Plates" };

export default function EcoPlatesPage() {
  return <BusinessModule slug="kalai-eco-plates" path="/dashboard/eco-plates" kind="enquiry" />;
}
