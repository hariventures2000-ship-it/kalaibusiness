import { company } from "@/lib/mnm/content";

export function OfficeMap() {
  return (
    <div className="mnm-map">
      <iframe src={company.mapEmbed} title="Map showing the KALAI CONSTRUCTION location" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
      <div className="mnm-map-bar">
        <a href={company.mapsHref} target="_blank" rel="noopener noreferrer">
          {company.address}
        </a>
        <a href={company.directionsHref} target="_blank" rel="noopener noreferrer">
          Open Directions in Google Maps
        </a>
      </div>
    </div>
  );
}
