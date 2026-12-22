import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountEnquiry } from "@/components/account/AccountEnquiry";
import { PageTitle } from "@/components/account/Panel";
import { BookingWizard } from "@/components/booking/BookingWizard";
import { requireAccount } from "@/lib/auth";
import { toIndiaTime } from "@/lib/booking";
import { getCompany } from "@/lib/content";
import { getVehicles } from "@/lib/customer";
import { isMapsConfigured } from "@/lib/maps";
import { isRazorpayConfigured } from "@/lib/razorpay";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("booking"))("book") };
}

const hoursFromNow = (hours: number) => toIndiaTime(new Date(Date.now() + hours * 3600_000));

export default async function BookPage() {
  const { profile } = await requireAccount("/dashboard/travels/book");
  const t = await getTranslations("booking");
  const [vehicles, company] = await Promise.all([getVehicles(), getCompany()]);
  const person = { name: profile.full_name, phone: profile.phone ?? "", email: profile.email ?? "" };

  return (
    <>
      <PageTitle title={t("book")} text={vehicles.length === 0 ? t("vehicle.empty") : undefined} />
      {vehicles.length === 0 ? <AccountEnquiry defaultTopic="kalai-travels" person={person} /> : (
        <BookingWizard
          vehicles={vehicles}
          person={person}
          cashEnabled={company.cashEnabled}
          onlineEnabled={company.onlinePaymentEnabled && isRazorpayConfigured}
          airportEnabled={company.airportEnabled}
          disabledTripTypes={company.disabledTripTypes}
          policy={{
            payment: company.paymentPolicy,
            advancePercent: company.advancePercent,
            cutoffHours: company.cancellationCutoffHours,
            cancellationFeePercent: company.cancellationFeePercent,
          }}
          mapsEnabled={isMapsConfigured}
          earliest={hoursFromNow(company.minimumNoticeHours)}
          latest={hoursFromNow(24 * 365)}
        />
      )}
    </>
  );
}
