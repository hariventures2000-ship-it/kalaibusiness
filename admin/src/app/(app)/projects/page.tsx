import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { deleteProject, deleteProjectImage, saveProject, uploadProjectImage } from "@/actions/content";
import { ActionButton, Area, Checkbox, Form, Input, Select, UploadButton } from "@/components/Form";
import { Empty, PageTitle, Panel, Pill, Tabs } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { need } from "@/lib/data";
import { mediaUrl } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

interface Project {
  id: string; title_en: string; title_ta: string | null; description_en: string | null; description_ta: string | null; category: string | null;
  location: string | null; status: string; started_on: string | null; completed_on: string | null; is_published: boolean; sort_order: number;
  project_images: { id: string; path: string }[];
}
const statuses = ["planned", "in_progress", "on_hold", "completed"];

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("projects") };
}

/** Kalai Construction's projects. Nothing is public until "Show to customers" is ticked. */
export default async function ProjectsPage() {
  await requireOwner();
  const t = await getTranslations("project");
  const nav = await getTranslations("nav");
  const common = await getTranslations("common");
  const supabase = await createClient();
  const projects = (await supabase.from("projects").select("*, project_images(id, path)").order("sort_order").order("created_at", { ascending: false }).then(need)) as Project[];

  const fields = (item?: Project) => (
    <>
      {item && <input type="hidden" name="id" value={item.id} />}
      <Input label={common("nameEn")} name="title_en" maxLength={120} defaultValue={item?.title_en} />
      <Input label={common("nameTa")} name="title_ta" lang="ta" maxLength={160} defaultValue={item?.title_ta ?? ""} />
      <Input label={t("category")} name="category" maxLength={80} defaultValue={item?.category ?? ""} />
      <Input label={t("location")} name="location" maxLength={120} defaultValue={item?.location ?? ""} />
      <Select label={common("status")} name="status" defaultValue={item?.status ?? "planned"} options={statuses.map((value) => ({ value, label: t(`status.${value}`) }))} />
      <Input label={common("order")} name="sort_order" inputMode="numeric" defaultValue={item?.sort_order ?? 0} />
      <Input label={t("started")} name="started_on" type="date" defaultValue={item?.started_on ?? ""} />
      <Input label={t("completed")} name="completed_on" type="date" defaultValue={item?.completed_on ?? ""} />
      <Area label={common("descriptionEn")} name="description_en" maxLength={2000} defaultValue={item?.description_en ?? ""} />
      <Area label={common("descriptionTa")} name="description_ta" lang="ta" maxLength={3000} defaultValue={item?.description_ta ?? ""} />
      <Checkbox label={common("visible")} name="is_published" hint={t("publishHint")} defaultChecked={item?.is_published ?? false} />
    </>
  );

  return (
    <>
      <PageTitle title={nav("projects")} text={t("intro")} />
      <Tabs label={nav("services")} items={[{ href: "/services", label: nav("services") }, { href: "/projects", label: nav("projects"), current: true }]} />
      <Panel>
        {projects.length === 0 ? <Empty>{t("empty")}</Empty> : (
          <ul className="divide-y divide-line">
            {projects.map((item) => (
              <li key={item.id}>
                <details className="py-1">
                  <summary className="flex min-h-12 flex-wrap items-center justify-between gap-3 py-2">
                    <span><span className="font-semibold">{item.title_en}</span><span className="block text-sm text-muted">{[item.category, item.location].filter(Boolean).join(" · ")}</span></span>
                    <span className="flex flex-wrap items-center gap-3"><Pill status={item.status}>{t(`status.${item.status}`)}</Pill>{!item.is_published && <Pill status="inactive">{common("hidden")}</Pill>}<span className="link">{common("edit")}</span></span>
                  </summary>
                  <div className="grid gap-5 py-4">
                    {item.project_images.length > 0 && (
                      <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-4">
                        {item.project_images.map((image) => (
                          <li key={image.id} className="grid gap-2">
                            <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-navy"><Image src={mediaUrl(image.path)} alt={item.title_en} fill sizes="14rem" className="object-cover" /></div>
                            <ActionButton action={deleteProjectImage} fields={{ image: image.id }} label={common("delete")} confirm={common("sure")} />
                          </li>
                        ))}
                      </ul>
                    )}
                    <UploadButton action={uploadProjectImage} fields={{ id: item.id }} label={t("photo")} accept="image/jpeg,image/png,image/webp" />
                    <Form action={saveProject} submit={common("save")}>{fields(item)}</Form>
                    <ActionButton action={deleteProject} fields={{ id: item.id }} label={common("delete")} confirm={common("sure")} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
        <details className="mt-5 rounded-xl border border-dashed border-line p-4">
          <summary className="link">{t("add")}</summary>
          <div className="mt-4"><Form action={saveProject} submit={common("add")}>{fields()}</Form></div>
        </details>
      </Panel>
    </>
  );
}
