import type { StaticImageData } from "next/image";
import {
  Building2, CalendarCheck, Car, ClipboardCheck, Compass, Hammer, HardHat, House, Leaf, MapPinned, MessagesSquare,
  Package, PartyPopper, Plane, Recycle, Ruler, ShieldCheck, Sprout, Store, Users, Utensils, Wrench, type LucideIcon,
} from "lucide-react";
import travelRoad from "@/assets/images/travel-mountain-road.jpg";
import travelBackwaters from "@/assets/images/travel-backwaters.jpg";
import travelTaxi from "@/assets/images/travel-taxi.jpg";
import travelTaj from "@/assets/images/travel-taj-mahal.jpg";
import travelCoach from "@/assets/images/travel-coach.jpg";
import travelDriver from "@/assets/images/travel-driver.jpg";
import ecoTable from "@/assets/images/eco-plate-table.jpg";
import ecoPlateLeaf from "@/assets/images/eco-plate-leaf.jpg";
import ecoRound from "@/assets/images/eco-round-plates.jpg";
import ecoCake from "@/assets/images/eco-cake-plate.jpg";
import ecoPalm from "@/assets/images/eco-areca-palm.jpg";
import ecoLeaf from "@/assets/images/eco-leaf-texture.jpg";
import buildTowers from "@/assets/images/build-towers.jpg";
import buildSite from "@/assets/images/build-site.jpg";
import buildHouse from "@/assets/images/build-house-dusk.jpg";
import buildPlans from "@/assets/images/build-plans.jpg";
import buildHighrise from "@/assets/images/build-highrise.jpg";
import buildRebar from "@/assets/images/build-rebar.jpg";
import buildVilla from "@/assets/images/build-villa.jpg";

export type BusinessSlug = "kalai-travels" | "kalai-eco-plates" | "kalai-construction";

/**
 * Structure and pictures only. All wording is in messages/en.json and messages/ta.json
 * under "business", in the same order as the icons and gallery images here.
 */
export interface Business {
  slug: BusinessSlug;
  href: string;
  /** Business names are the same in every language. */
  name: string;
  icon: LucideIcon;
  /** Accent used on dark surfaces. */
  accent: string;
  /** Darker accent with readable contrast on light surfaces. */
  accentDeep: string;
  paneImage: StaticImageData;
  cardImage: StaticImageData;
  heroImage: StaticImageData;
  introImage: StaticImageData;
  serviceIcons: LucideIcon[];
  gallery: StaticImageData[];
  whyIcons: LucideIcon[];
}

export const businesses: Business[] = [
  {
    slug: "kalai-travels",
    href: "/businesses/kalai-travels",
    name: "Kalai Travels",
    icon: Compass,
    accent: "#38D9F8",
    accentDeep: "#0B6F86",
    paneImage: travelRoad,
    cardImage: travelRoad,
    heroImage: travelBackwaters,
    introImage: travelDriver,
    serviceIcons: [Car, Plane, MapPinned, Users],
    gallery: [travelBackwaters, travelTaxi, travelTaj, travelRoad, travelCoach],
    whyIcons: [ShieldCheck, CalendarCheck, MessagesSquare],
  },
  {
    slug: "kalai-eco-plates",
    href: "/businesses/kalai-eco-plates",
    name: "Kalai Eco Plates",
    icon: Leaf,
    accent: "#7BE8A4",
    accentDeep: "#18703F",
    paneImage: ecoTable,
    cardImage: ecoTable,
    heroImage: ecoTable,
    introImage: ecoPalm,
    serviceIcons: [Utensils, PartyPopper, Store, Package],
    gallery: [ecoTable, ecoRound, ecoPlateLeaf, ecoCake, ecoLeaf],
    whyIcons: [Sprout, Recycle, ClipboardCheck],
  },
  {
    slug: "kalai-construction",
    href: "/businesses/kalai-construction",
    name: "Kalai Construction",
    icon: HardHat,
    accent: "#FFB86B",
    accentDeep: "#8F4E0B",
    paneImage: buildTowers,
    cardImage: buildSite,
    heroImage: buildHouse,
    introImage: buildPlans,
    serviceIcons: [House, Building2, Wrench, Ruler],
    gallery: [buildHouse, buildHighrise, buildVilla, buildSite, buildRebar],
    whyIcons: [Hammer, ClipboardCheck, MessagesSquare],
  },
];

export function getBusiness(slug: BusinessSlug): Business {
  const business = businesses.find((item) => item.slug === slug);
  if (!business) throw new Error(`Unknown business: ${slug}`);
  return business;
}

export interface TitledText {
  title: string;
  text: string;
}
