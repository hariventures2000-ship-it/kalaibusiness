import { getTranslations } from "next-intl/server";
import { Empty, PageTitle, Panel, Pill, Table } from "@/components/ui";
import { requireDriver } from "@/lib/access";
import { getShow, indiaDate } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("documents") };
}

/**
 * The papers the office holds for this driver and their review status. Files open through
 * short-lived links that the storage rules allow only for the driver's own folder.
 */
export default async function DocumentsPage() {
  const { driver } = await requireDriver();
  const t = await getTranslations("pages.documents");
  const show = await getShow();
  const supabase = await createClient();
  const { data } = await supabase.from("driver_documents").select("id, kind, file_path, expires_on, status, review_note, created_at").order("created_at", { ascending: false });
  const documents = data ?? [];
  const signed = documents.length
    ? (await supabase.storage.from("driver-documents").createSignedUrls(documents.map((item) => item.file_path), 300)).data ?? []
    : [];
  const links = new Map(signed.map((item) => [item.path, item.signedUrl]));
  const today = indiaDate(new Date());

  return (
    <>
      <PageTitle title={t("title")} text={t("text")} />
      <Panel title={t("licence")} className="mb-6">
        <dl className="grid gap-3 sm:grid-cols-2">
          <div><dt className="text-sm text-muted">{t("licenceNumber")}</dt><dd>{driver.licence_number ?? t("missing")}</dd></div>
          <div>
            <dt className="text-sm text-muted">{t("licenceExpiry")}</dt>
            <dd>{driver.licence_expiry ? show.date(driver.licence_expiry) : t("missing")}
              {driver.licence_expiry && driver.licence_expiry < today && <> · <Pill status="rejected">{t("expired")}</Pill></>}
            </dd>
          </div>
        </dl>
      </Panel>
      <Panel title={t("files")}>
        {documents.length === 0 ? <Empty>{t("empty")}</Empty> : (
          <Table head={[t("kind"), t("expires"), t("status"), ""]}>
            {documents.map((item) => {
              const url = links.get(item.file_path);
              return (
                <tr key={item.id}>
                  <td>{t(`kinds.${item.kind}`)}</td>
                  <td>{item.expires_on ? show.date(item.expires_on) : "—"}{item.expires_on && item.expires_on < today && <span className="block text-sm text-danger">{t("expired")}</span>}</td>
                  <td><Pill status={item.status}>{t(`statuses.${item.status}`)}</Pill>{item.review_note && <span className="block text-sm text-muted">{item.review_note}</span>}</td>
                  <td>{url && <a href={url} target="_blank" rel="noopener noreferrer" className="link">{t("view")}</a>}</td>
                </tr>
              );
            })}
          </Table>
        )}
        <p className="mt-4 text-sm text-muted">{t("howToUpdate")}</p>
      </Panel>
    </>
  );
}
