import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountEnquiry } from "@/components/account/AccountEnquiry";
import { EnquiryHistory } from "@/components/account/EnquiryHistory";
import { PageTitle, Panel } from "@/components/account/Panel";
import { ContactInfo } from "@/components/ContactInfo";
import { requireAccount } from "@/lib/auth";
import { getEnquiries } from "@/lib/customer";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("dashboard.help"))("title") };
}

export default async function HelpPage() {
  const { profile } = await requireAccount("/dashboard/help");
  const t = await getTranslations("dashboard.help");
  return (
    <>
      <PageTitle title={t("title")} text={t("text")} />
      <div className="grid gap-6">
        <AccountEnquiry defaultTopic="general" person={{ name: profile.full_name, email: profile.email ?? "", phone: profile.phone ?? "" }} />
        <Panel title={t("enquiries")}>
          <EnquiryHistory enquiries={await getEnquiries(profile.id)} showBusiness />
        </Panel>
        <Panel>
          <ContactInfo />
        </Panel>
      </div>
    </>
  );
}
