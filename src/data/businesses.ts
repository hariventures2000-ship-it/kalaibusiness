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

export interface IconText {
  icon: LucideIcon;
  title: string;
  text: string;
}

export interface GalleryImage {
  src: StaticImageData;
  alt: string;
}

export interface Business {
  slug: BusinessSlug;
  href: string;
  name: string;
  sector: string;
  icon: LucideIcon;
  /** Accent used on dark surfaces. */
  accent: string;
  /** Darker accent with readable contrast on light surfaces. */
  accentDeep: string;
  description: string;
  paneImage: StaticImageData;
  cardImage: StaticImageData;
  heroImage: StaticImageData;
  heroTitle: string;
  heroText: string;
  introTitle: string;
  intro: string[];
  introImage: GalleryImage;
  servicesTitle: string;
  services: IconText[];
  gallery: GalleryImage[];
  whyTitle: string;
  why: IconText[];
  enquiryTitle: string;
  enquiryText: string;
}

// NOTE: the service lists describe what businesses of this kind usually offer.
// Confirm them with each division and edit them here before launch.
export const businesses: Business[] = [
  {
    slug: "kalai-travels",
    href: "/businesses/kalai-travels",
    name: "Kalai Travels",
    sector: "Travel",
    icon: Compass,
    accent: "#38D9F8",
    accentDeep: "#0B6F86",
    description:
      "Discover comfortable and reliable travel solutions with Kalai Travels. We focus on making every journey convenient, safe, and memorable through dependable travel services.",
    paneImage: travelRoad,
    cardImage: travelRoad,
    heroImage: travelBackwaters,
    heroTitle: "Every journey, well looked after.",
    heroText: "Comfortable, reliable travel with people who plan the details so you can enjoy the road.",
    introTitle: "Travel that feels easy from the first call",
    intro: [
      "Kalai Travels is the travel division of Kalai Agency. We help individuals, families, and groups get where they are going in comfort, with clear communication at every step.",
      "Tell us where you want to go, when, and who is coming along. We will work out the practical details with you and agree everything before you set off.",
    ],
    introImage: { src: travelDriver, alt: "Driver at the wheel of a car at dusk" },
    servicesTitle: "Travel services",
    services: [
      { icon: Car, title: "Local and outstation trips", text: "Car travel within the city or across states, planned around your schedule and stops." },
      { icon: Plane, title: "Airport and station transfers", text: "Pick-ups and drops arranged around your flight or train time." },
      { icon: MapPinned, title: "Tour planning", text: "Help choosing destinations, routes, and stays for a holiday that suits your pace." },
      { icon: Users, title: "Family and group travel", text: "Suitable vehicles and coordinated plans for larger families, friends, and events." },
    ],
    gallery: [
      { src: travelBackwaters, alt: "Houseboat on palm-lined backwaters" },
      { src: travelTaxi, alt: "Classic yellow taxi on a city street" },
      { src: travelTaj, alt: "The Taj Mahal reflected in its long pool at dawn" },
      { src: travelRoad, alt: "Open highway leading towards snow-capped mountains" },
      { src: travelCoach, alt: "Touring coach parked below mountains at nightfall" },
    ],
    whyTitle: "Why travel with us",
    why: [
      { icon: ShieldCheck, title: "Safety comes first", text: "Your safety guides how each journey is planned and carried out." },
      { icon: CalendarCheck, title: "Plans made around you", text: "Dates, stops, and timing are shaped by what your trip needs." },
      { icon: MessagesSquare, title: "Clear communication", text: "You know what has been arranged before the journey begins." },
    ],
    enquiryTitle: "Plan your journey",
    enquiryText: "Share your destination, dates, and number of travellers. We will take it from there.",
  },
  {
    slug: "kalai-eco-plates",
    href: "/businesses/kalai-eco-plates",
    name: "Kalai Eco Plates",
    sector: "Sustainable products",
    icon: Leaf,
    accent: "#7BE8A4",
    accentDeep: "#18703F",
    description:
      "Choose a more sustainable future with Kalai Eco Plates. We offer eco-friendly plate solutions that encourage responsible consumption and environmentally conscious choices.",
    paneImage: ecoTable,
    cardImage: ecoTable,
    heroImage: ecoTable,
    heroTitle: "Serve well. Waste less.",
    heroText: "Eco-friendly plates for homes, events, and food businesses that care about what is left behind.",
    introTitle: "A better plate for every gathering",
    intro: [
      "Kalai Eco Plates is the sustainable products division of Kalai Agency. We supply eco-friendly plates as a considered alternative to conventional disposables.",
      "Whether you are hosting at home, catering a wedding, or stocking a shop, tell us the quantity and size you have in mind and we will help you choose.",
    ],
    introImage: { src: ecoPalm, alt: "Young palm leaves in a green plantation" },
    servicesTitle: "Products and supply",
    services: [
      { icon: Utensils, title: "Plates for everyday use", text: "Eco-friendly plates for home meals, picnics, and small get-togethers." },
      { icon: PartyPopper, title: "Event and catering supply", text: "Quantities planned for weddings, functions, and community meals." },
      { icon: Store, title: "Retail and wholesale", text: "Supply enquiries from shops, distributors, and food businesses are welcome." },
      { icon: Package, title: "Bulk orders", text: "Share your quantity, size, and date, and we will confirm what is possible." },
    ],
    gallery: [
      { src: ecoTable, alt: "Square natural plate with wooden cutlery on a dark table" },
      { src: ecoRound, alt: "Round disposable plates laid side by side" },
      { src: ecoPlateLeaf, alt: "Natural plate with a single green leaf resting on its edge" },
      { src: ecoCake, alt: "Cake served on round white disposable plates" },
      { src: ecoLeaf, alt: "Close view of the veins in a green leaf" },
    ],
    whyTitle: "Why choose our plates",
    why: [
      { icon: Sprout, title: "A conscious choice", text: "Products chosen to support more responsible consumption." },
      { icon: Recycle, title: "Less to leave behind", text: "A practical step away from conventional disposable plates." },
      { icon: ClipboardCheck, title: "Help with your order", text: "Guidance on size and quantity, from one table to a full hall." },
    ],
    enquiryTitle: "Ask about plates",
    enquiryText: "Tell us the plate size, quantity, and date you need. We will reply with the options.",
  },
  {
    slug: "kalai-construction",
    href: "/businesses/kalai-construction",
    name: "Kalai Construction",
    sector: "Construction",
    icon: HardHat,
    accent: "#FFB86B",
    accentDeep: "#8F4E0B",
    description:
      "Build your vision with Kalai Construction. We are committed to quality, dependable workmanship, and creating spaces that bring ideas to life.",
    paneImage: buildTowers,
    cardImage: buildSite,
    heroImage: buildHouse,
    heroTitle: "Drawn with care. Built to last.",
    heroText: "Construction services for homes and workplaces, carried from first drawing to finished space.",
    introTitle: "From an idea on paper to a place you can walk into",
    intro: [
      "Kalai Construction is the building division of Kalai Agency. We work with homeowners and businesses who want dependable workmanship and straightforward answers.",
      "Every project starts with listening: what the space is for, what the site allows, and what the budget needs to achieve. From there we plan the work and keep you informed as it moves forward.",
    ],
    introImage: { src: buildPlans, alt: "Hands marking up architectural drawings on a desk" },
    servicesTitle: "Construction services",
    services: [
      { icon: House, title: "Residential construction", text: "New homes built around how you and your family plan to live." },
      { icon: Building2, title: "Commercial construction", text: "Shops, offices, and working spaces planned for daily use." },
      { icon: Wrench, title: "Renovation and extension", text: "Improving, repairing, or adding to a building you already have." },
      { icon: Ruler, title: "Planning and coordination", text: "Bringing drawings, materials, and site work together in the right order." },
    ],
    gallery: [
      { src: buildHouse, alt: "Contemporary house lit from within at dusk" },
      { src: buildHighrise, alt: "Apartment towers under construction" },
      { src: buildVilla, alt: "White modern villa beside a pool" },
      { src: buildSite, alt: "Workers preparing reinforcement on a concrete slab" },
      { src: buildRebar, alt: "Crew assembling tall steel reinforcement columns" },
    ],
    whyTitle: "Why build with us",
    why: [
      { icon: Hammer, title: "Dependable workmanship", text: "Care in the parts you see and in the parts you do not." },
      { icon: ClipboardCheck, title: "Planned before it starts", text: "Scope and sequence are agreed before work begins on site." },
      { icon: MessagesSquare, title: "Kept in the picture", text: "Regular updates, so decisions are made with you and on time." },
    ],
    enquiryTitle: "Start your project",
    enquiryText: "Tell us about your site, the type of building, and your timeline. We will arrange the next step.",
  },
];

export function getBusiness(slug: BusinessSlug): Business {
  const business = businesses.find((item) => item.slug === slug);
  if (!business) throw new Error(`Unknown business: ${slug}`);
  return business;
}
