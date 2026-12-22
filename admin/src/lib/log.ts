import "server-only";
import { getTranslations } from "next-intl/server";

/** Puts an audit entry into words, such as "Changed · vehicle". */
export async function describeLog() {
  const t = await getTranslations("log");
  return ({ action, entity }: { action: string; entity: string }) => {
    const label = (group: "actions" | "entities", key: string) => (t.has(`${group}.${key}`) ? t(`${group}.${key}`) : key);
    return entity === "security" ? label("actions", action) : `${label("actions", action)} · ${label("entities", entity)}`;
  };
}
