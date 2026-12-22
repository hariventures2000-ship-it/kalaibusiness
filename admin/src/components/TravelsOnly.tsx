import { getTranslations } from "next-intl/server";
import { chooseBusiness } from "@/actions/auth";
import { businessNames, getBusiness } from "@/lib/access";
import { Submit } from "./Form";
import { PageTitle, Panel } from "./ui";

/** Vehicles, drivers, trips and payments exist only for Kalai Travels. Says so when another business is chosen. */
export async function travelsOnly(title: string) {
  const business = await getBusiness();
  if (!business || business === "kalai-travels") return null;
  const t = await getTranslations("common");
  return (
    <>
      <PageTitle title={title} />
      <Panel>
        <p className="mb-5">{t("travelsOnly", { business: businessNames[business] })}</p>
        <form action={chooseBusiness}>
          <input type="hidden" name="business" value="kalai-travels" />
          <Submit>{t("showTravels")}</Submit>
        </form>
      </Panel>
    </>
  );
}
