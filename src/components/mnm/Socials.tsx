import { socials } from "@/lib/mnm/content";
import { Icon } from "./Icon";

export function Socials() {
  return (
    <ul className="mnm-socials">
      {socials.map(({ name, href }) => (
        <li key={name}>
          {href ? (
            <a href={href} aria-label={name} target="_blank" rel="noopener noreferrer">
              <Icon name={name} />
            </a>
          ) : (
            <span role="img" aria-label={name}>
              <Icon name={name} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
