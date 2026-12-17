import { getTranslations } from "next-intl/server";
import { inviteAdmin, removeAdmin, saveAdmin } from "@/actions/super";
import { ActionButton, Checkbox, Form, Input, Select } from "@/components/Form";
import { PageTitle, Panel, Pill } from "@/components/ui";
import { businessNames, businessSlugs, requireAccess } from "@/lib/access";
import { need } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

interface Access { role: string; is_active: boolean; can_manage_drivers: boolean; business_slugs: string[] }

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("admins") };
}

export default async function AdminsPage() {
  const account = await requireAccess("super");
  const t = await getTranslations("admin");
  const nav = await getTranslations("nav");
  const common = await getTranslations("common");
  const supabase = await createClient();
  const roles = need(await supabase.from("user_roles").select("user_id, role, admin_profiles(is_active, can_manage_drivers, business_slugs)").in("role", ["ADMIN", "SUPER_ADMIN"])) as unknown as
    { user_id: string; role: string; admin_profiles: Omit<Access, "role"> | null }[];
  const people = roles.length ? need(await supabase.from("profiles").select("id, full_name, email").in("id", roles.map((row) => row.user_id))) : [];

  const accessFields = (item?: Access) => (
    <>
      <Select label={t("role")} name="role" defaultValue={item?.role ?? "ADMIN"} hint={t("roleHint")} options={["ADMIN", "SUPER_ADMIN"].map((value) => ({ value, label: nav(`roles.${value}`) }))} />
      <fieldset>
        <legend className="mb-1 font-medium">{t("businesses")}</legend>
        {businessSlugs.map((slug) => <Checkbox key={slug} label={businessNames[slug]} name="businesses" value={slug} defaultChecked={item?.business_slugs.includes(slug)} />)}
      </fieldset>
      <Checkbox label={t("drivers")} name="drivers" hint={t("driversHint")} defaultChecked={item?.can_manage_drivers} />
    </>
  );

  return (
    <>
      <PageTitle title={nav("admins")} text={t("intro")} />
      <div className="grid gap-6">
        <Panel>
          <ul className="divide-y divide-line">
            {roles.map(({ user_id, role, admin_profiles }) => {
              const person = people.find((item) => item.id === user_id);
              const access: Access = { role, is_active: admin_profiles?.is_active ?? true, can_manage_drivers: admin_profiles?.can_manage_drivers ?? false, business_slugs: admin_profiles?.business_slugs ?? [] };
              const isSelf = user_id === account.id;
              const summary = (
                <>
                  <span className="min-w-0"><span className="font-semibold">{person?.full_name || person?.email}</span><span className="block text-sm break-all text-muted">{person?.email}</span></span>
                  <span className="flex flex-wrap items-center gap-3"><span className="text-muted">{nav(`roles.${role}`)}</span><Pill status={access.is_active ? "active" : "inactive"}>{common(access.is_active ? "active" : "inactive")}</Pill>{isSelf ? <span className="text-muted">{t("you")}</span> : <span className="link">{common("edit")}</span>}</span>
                </>
              );
              if (isSelf) return <li key={user_id} className="flex flex-wrap items-center justify-between gap-3 py-4">{summary}</li>;
              return (
                <li key={user_id}>
                  <details className="py-1">
                    <summary className="flex flex-wrap items-center justify-between gap-3 py-3">{summary}</summary>
                    <div className="grid gap-5 py-4">
                      <Form action={saveAdmin} submit={common("save")}>
                        <input type="hidden" name="user" value={user_id} />
                        {accessFields(access)}
                        <Checkbox label={t("isActive")} name="is_active" hint={t("isActiveHint")} defaultChecked={access.is_active} />
                      </Form>
                      <ActionButton action={removeAdmin} fields={{ user: user_id }} label={t("remove")} confirm={t("removeConfirm")} />
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel title={t("inviteTitle")}>
          <p className="mb-5 text-muted">{t("inviteText")}</p>
          <Form action={inviteAdmin} submit={t("invite")} success={t("invited")}>
            <Input label={t("name")} name="name" maxLength={80} autoComplete="off" />
            <Input label={t("email")} name="email" type="email" maxLength={254} autoComplete="off" />
            {accessFields()}
          </Form>
        </Panel>
      </div>
    </>
  );
}
