/**
 * Fallback company details, used until Supabase is connected or a setting is filled in.
 * Once it is, edit these in the admin site under Settings instead.
 *
 * While a value is null the site shows a clear "to be added" note instead of a broken
 * link or invented detail.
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
  phone: "+91 78718 81188",
  whatsapp: "+91 78718 81188",
  email: "support@kalaibusiness.com",
  address: "Near Anbunagar, Chinnamuthalaipatty Main Road, Namakkal - 637001, Tamil Nadu",
  // The office's own Google Maps listing (Kalai Travels - Tours & Travels, Anbu Nagar).
  coordinates: { lat: 11.2403452, lng: 78.1738473 },
  businessHours: "9:00 AM – 9:00 PM",
  social: {
    facebook: "https://www.facebook.com/travelsbykalai",
    instagram: "https://www.instagram.com/travelsbykalai/",
    linkedin: null,
    youtube: null,
  },
};

const digits = (value: string) => value.replace(/\D/g, "");

/** Every link that can be built from the details; null where the detail is missing. */
export function companyLinks({ phone, email, whatsapp, coordinates, address }: CompanyDetails) {
  // The address alone: adding the company name can make Google match a different place.
  const mapQuery = coordinates ? `${coordinates.lat},${coordinates.lng}` : address;
  const query = mapQuery && encodeURIComponent(mapQuery);
  const embedKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY;
  return {
    tel: phone ? `tel:+${digits(phone)}` : null,
    mail: email ? `mailto:${email}` : null,
    whatsapp: whatsapp ? `https://wa.me/${digits(whatsapp)}` : null,
    directions: query ? `https://www.google.com/maps/dir/?api=1&destination=${query}` : null,
    mapEmbed: !query
      ? null
      : embedKey
        ? `https://www.google.com/maps/embed/v1/place?key=${embedKey}&q=${query}`
        : `https://www.google.com/maps?q=${query}&z=16&output=embed`,
  };
}
