import { BASE_PATH, company, stock } from "@/lib/mnm/content";
import { Button } from "./Button";
import { Heading } from "./Heading";
import { Photo } from "./Photo";

type Props = { title: string[]; text: string; action?: { label: string; href: string } };

/** A crane swings in and lowers the main button on its cable. */
export function CallToAction({ title, text, action = { label: "Get Free Consultation", href: `${BASE_PATH}/contact#enquiry-form` } }: Props) {
  return (
    <section className="mnm-cta" data-reveal="">
      <div className="mnm-cta-copy">
        <Heading lines={title} />
        <p>{text}</p>
        <Button href={company.whatsappHref} kind="line">
          Chat on WhatsApp
        </Button>
      </div>
      <div className="mnm-crane">
        <Photo picture={stock.jib} decorative sizes="(max-width: 860px) 130vw, 66vw" />
        <div className="mnm-load">
          <div>
            <i />
            <Button href={action.href} kind="dark">
              {action.label}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
