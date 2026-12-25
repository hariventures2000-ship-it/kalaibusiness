import { Link } from "@/i18n/navigation";
import { BASE_PATH, services } from "@/lib/mnm/content";
import { Icon } from "./Icon";
import { Photo } from "./Photo";

/** The four photo edges line up into one slope across the row; the card under the pointer widens and its photo fills it. */
export function ServiceCards() {
  return (
    <ul className="mnm-cards" data-reveal="">
      {services.map((service, index) => (
        <li key={service.id} style={{ "--i": index } as React.CSSProperties}>
          <Link href={`${BASE_PATH}/services#${service.id}`}>
            <span className="mnm-card-photo">
              <Photo picture={service.picture} decorative sizes="(max-width: 860px) 40vw, 45vw" />
            </span>
            <h3>{service.title}</h3>
            <p>{service.summary}</p>
            <span className="mnm-card-plus">
              <Icon name="plus" size={26} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
