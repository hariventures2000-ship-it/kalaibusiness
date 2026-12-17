import type { Metadata } from "next";
import { BusinessModule } from "@/components/account/BusinessModule";

export const metadata: Metadata = { title: "Kalai Construction" };

export default function ConstructionPage() {
  return <BusinessModule slug="kalai-construction" path="/dashboard/construction" kind="quotation" />;
}
