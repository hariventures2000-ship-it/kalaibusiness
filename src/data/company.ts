/**
 * Company details shown across the whole site.
 *
 * Every `null` below is waiting for a real value. While a value is null the site
 * shows a clear "to be added" note instead of a broken link or invented detail.
 */
export interface CompanyDetails {
  name: string;
  /** As it should be displayed, with country code, e.g. "+91 90000 00000" */
  phone: string | null;
  /** With country code; separators are stripped automatically. */
  whatsapp: string | null;
  email: string | null;
  /** Complete postal address on one line. */
  address: string | null;
  /** Optional exact pin. Without it the map searches for the address. */
  coordinates: { lat: number; lng: number } | null;
  businessHours: string | null;
  social: {
    facebook: string | null;
    instagram: string | null;
    linkedin: string | null;
    youtube: string | null;
  };
}

export const company: CompanyDetails = {
  name: "Kalai Agency",
  phone: null,
  whatsapp: null,
  email: null,
  address: null,
  coordinates: null,
  businessHours: null,
  social: { facebook: null, instagram: null, linkedin: null, youtube: null },
};

const digits = (value: string) => value.replace(/\D/g, "");

export const telHref = company.phone ? `tel:+${digits(company.phone)}` : null;
export const mailHref = company.email ? `mailto:${company.email}` : null;
export const whatsappHref = company.whatsapp
  ? `https://wa.me/${digits(company.whatsapp)}?text=${encodeURIComponent("Hello Kalai Agency, I have an enquiry.")}`
  : null;

// The address alone: adding the company name can make Google match a different place.
const mapQuery = company.coordinates
  ? `${company.coordinates.lat},${company.coordinates.lng}`
  : company.address;

const embedKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY;

export const mapEmbedSrc = !mapQuery
  ? null
  : embedKey
    ? `https://www.google.com/maps/embed/v1/place?key=${embedKey}&q=${encodeURIComponent(mapQuery)}`
    : `https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=16&output=embed`;

export const directionsHref = mapQuery
  ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(mapQuery)}`
  : null;
