/** All KALAI CONSTRUCTION website content lives here, so text can change without touching layout. */

export const BASE_PATH = "/businesses/kalai-construction";

export const company = {
  name: "KALAI CONSTRUCTION",
  tagline: "Built on trust. Made to last.",
  brandLine: "Built on trust. Made to last.",
  footerLine: "Building with quality and delivering with pride, from concept to handover.",
  address: "Kalai Constructions, Namakkal",
  phone: "+91 77088 11449",
  phoneHref: "tel:+917708811449",
  email: "support@kalaibusiness.com",
  whatsappHref: "https://wa.me/917708811449",
  /** Every quotation request is emailed here and can be sent to this WhatsApp number. */
  quotationEmail: "support@kalaibusiness.com",
  whatsappNumber: "917708811449",
  website: "www.kalaibusiness.com",
  websiteHref: "https://www.kalaibusiness.com",
  mapsHref: "https://www.google.com/maps?q=11.2402175,78.1740265",
  directionsHref: "https://www.google.com/maps/dir/?api=1&destination=11.2402175,78.1740265",
  mapEmbed: "https://www.google.com/maps?q=11.2402175,78.1740265&z=16&output=embed",
};

export const socials: { name: "Facebook" | "Instagram" | "YouTube"; href?: string }[] = [
  { name: "Facebook" },
  { name: "Instagram" },
  { name: "YouTube" },
];

/** Connected to the dedicated Kalai Construction enquiry API route. */
export const enquiryEndpoint = "/api/construction-enquiry";

export const nav = [
  { href: BASE_PATH, label: "Home" },
  { href: `${BASE_PATH}/services`, label: "Services" },
  { href: `${BASE_PATH}/contact`, label: "Contact" },
  { href: "/", label: "Kalai Business" }, // the header and footer send signed-in people to their dashboard instead
];

export type Stat = { value: number; label: string };

/**
 * CONFIRM BEFORE LAUNCH: the current MNM site says 14+ years, "6+ Years of Proven Excellence"
 * and "over two decades" in different places. Only the 14+ figure is used here.
 */
export const stats: Stat[] = [
  { value: 14, label: "Years of experience" },
  { value: 50, label: "Projects completed" },
  { value: 40, label: "Happy clients" },
  { value: 15, label: "Expert team" },
];

export type Picture = {
  src: string;
  alt: string;
  width: number;
  height: number;
  position?: string;
  mobileSrc?: string;
  mobileWidth?: number;
  mobileHeight?: number;
};

/** Licensed photographs from Unsplash, Wikimedia Commons, and Openverse. They set the mood and must never be labelled as MNM projects. */
export const stock = {
  dusk: {
    src: "/mnm/photos/dusk-tower-v2.webp",
    alt: "Modern stepped skyscraper illuminated with warm amber light at dusk",
    width: 3840,
    height: 2160,
    mobileSrc: "/mnm/photos/dusk-tower-mobile-v2.webp",
    mobileWidth: 1500,
    mobileHeight: 2000,
  },
  nightfall: { src: "/mnm/photos/nightfall.webp", alt: "Dark modern building against a deep blue evening sky", width: 2000, height: 1123 },
  pier: {
    src: "/mnm/photos/contact-building.webp",
    alt: "Clean modern white and glass building against a pale blue sky",
    width: 3840,
    height: 2560,
    mobileSrc: "/mnm/photos/contact-building-mobile.webp",
    mobileWidth: 1350,
    mobileHeight: 1688,
  },
  lift: { src: "/mnm/photos/bridge-lift.webp", alt: "Red crane lowering a bridge section towards a waiting crew", width: 3000, height: 1242 },
  rebar: {
    src: "/mnm/photos/rebar-site.webp",
    alt: "Modern concrete foundation construction site with formwork and crew",
    width: 3840,
    height: 2563,
    mobileSrc: "/mnm/photos/rebar-site-mobile.webp",
    mobileWidth: 1350,
    mobileHeight: 1688,
  },
  hook: { src: "/mnm/photos/hook-crane.webp", alt: "Clean red tower crane against a clear blue sky", width: 2400, height: 1600 },
  canopy: { src: "/mnm/photos/canopy-modern.webp", alt: "Clean modern white and glass architecture against a blue sky", width: 2400, height: 1595 },
  hallway: { src: "/mnm/photos/glass-office.webp", alt: "Office hallway with black-framed glass doors", width: 1400, height: 700 },
  bridge: { src: "/mnm/photos/bridge.webp", alt: "Cable-stayed bridge over deep blue water", width: 1300, height: 973 },
  trusses: { src: "/mnm/photos/trusses-warehouse.webp", alt: "Bright modern industrial warehouse interior with tall steel racking", width: 2400, height: 1687 },
  roof: { src: "/mnm/photos/moon-roof.webp", alt: "Angular dark house roof with the moon behind it", width: 1600, height: 1196 },
  jib: { src: "/mnm/photos/jib.webp", alt: "", width: 1600, height: 897 },
} satisfies Record<string, Picture>;

/** Real photographs from the MNM Construction website gallery. */
export const photos = {
  foundation: { src: "/mnm/photos/foundation.webp", alt: "Concrete foundation walls with steel reinforcement standing up from them", width: 1251, height: 930 },
  shell: { src: "/mnm/photos/shell.webp", alt: "Plastered building with a stack of bricks in front", width: 1251, height: 930 },
  shutter: { src: "/mnm/photos/shutter.webp", alt: "Red shuttering on a concrete wall beside new brickwork", width: 1251, height: 930 },
  aerial: { src: "/mnm/photos/aerial.webp", alt: "Finished white and blue building and forecourt seen from the air", width: 1251, height: 930 },
  drone: { src: "/mnm/photos/drone.webp", alt: "Finished white and blue building seen from above the forecourt", width: 1251, height: 930 },
  civic: { src: "/mnm/photos/civic.webp", alt: "Large cream two-storey building on a city road, seen from the air", width: 1251, height: 930, position: "50% 55%" },
  redroof: { src: "/mnm/photos/redroof.webp", alt: "Cream building with red roofs and a wide concrete yard, seen from the air", width: 1251, height: 930 },
  campus: { src: "/mnm/photos/campus.webp", alt: "Low white building around a courtyard, seen from the air", width: 1251, height: 930 },
  police: { src: "/mnm/photos/police.webp", alt: "Red and white C5 Kothavalchavadi Police Station building", width: 1251, height: 930, position: "40% 80%" },
  facility: { src: "/mnm/photos/facility.webp", alt: "White single-storey building with grey bands", width: 1251, height: 930 },
  housing: { src: "/mnm/photos/housing.webp", alt: "Rows of new houses with red roofs beside a water tank", width: 1251, height: 930 },
  homes: { src: "/mnm/photos/homes.webp", alt: "New housing colony of white and red homes, seen from the air", width: 1251, height: 930 },
  opening: { src: "/mnm/photos/opening.webp", alt: "Street of new homes decorated with garlands and a red carpet", width: 1251, height: 930 },
  excavator: { src: "/mnm/photos/excavator.webp", alt: "Orange excavator digging dark soil", width: 1251, height: 930 },
  brickwork: { src: "/mnm/photos/brickwork.webp", alt: "Masons building brick foundations for houses", width: 1251, height: 930 },
  formwork: { src: "/mnm/photos/formwork.webp", alt: "Workers fixing red shuttering around a reinforced concrete base", width: 1251, height: 930 },
  paver: { src: "/mnm/photos/paver.webp", alt: "Crew laying asphalt behind a yellow paver", width: 1251, height: 930, position: "50% 60%" },
  road: { src: "/mnm/photos/road.webp", alt: "Roller compacting a fresh asphalt road", width: 1251, height: 930, position: "40% 40%" },
  floor: { src: "/mnm/photos/floor.webp", alt: "Worker smoothing a new concrete floor with a power trowel", width: 1251, height: 930, position: "60% 35%" },
  hall: { src: "/mnm/photos/hall.webp", alt: "Reception hall with rows of steel seats", width: 1251, height: 930 },
  theatre: { src: "/mnm/photos/theatre.webp", alt: "Treatment room with radiotherapy equipment and blue flooring", width: 1251, height: 930 },
  desks: { src: "/mnm/photos/desks.webp", alt: "Office with wood panelling, desks and visitor chairs", width: 1251, height: 930 },
  cabin: { src: "/mnm/photos/cabin.webp", alt: "Office cabin with a large desk beside tall windows", width: 1251, height: 930 },
  cabin2: { src: "/mnm/photos/cabin2.webp", alt: "Office cabin with panelled wall and wall-mounted screen", width: 1251, height: 930 },
} satisfies Record<string, Picture>;

/** Headlines and sentences use wording from the MNM website. */
export const slides = [
  {
    id: "home",
    title: ["We build", "your dream", "home"],
    text: "Building with quality and delivering with pride — from concept to handover, KALAI CONSTRUCTION turns your vision into a home you'll love for generations.",
  },
  {
    id: "bridge",
    title: ["Built for", "generations"],
    text: "From roads and bridges to public facilities, we prioritize durability, safety, and cost-efficiency at every stage.",
  },
  {
    id: "foundation",
    title: ["Your vision.", "Our", "foundation."],
    text: "Our team manages every phase — planning, permitting, and construction — with precision and efficiency.",
  },
] as const;

export const about = {
  title: ["We build trust", "with quality"],
  text: "KALAI CONSTRUCTION delivers high-performance civil engineering, commercial developments, and public infrastructure across Tamil Nadu.",
};

export type Service = { id: string; title: string; summary: string; text: string; picture: Picture };

/** Wording from the Services page of the MNM website. */
export const services: Service[] = [
  {
    id: "commercial",
    title: "Commercial Construction",
    summary: "Commercial spaces that balance functionality, aesthetics, and long-term durability.",
    text: "KALAI CONSTRUCTION designs and builds commercial spaces that balance functionality, aesthetics, and long-term durability. From office complexes to retail centers, our team manages every phase — planning, permitting, and construction — with precision and efficiency. We work closely with business owners and developers to ensure spaces are optimized for operations, foot traffic, and brand identity, all while adhering to strict budgets and timelines. Our commercial projects are engineered to perform reliably for decades, supporting growth and adapting to evolving business needs.",
    picture: { ...stock.hallway, position: "14% 60%" },
  },
  {
    id: "government",
    title: "Government Infrastructure",
    summary: "From roads and bridges to public facilities, built for durability, safety, and cost-efficiency.",
    text: "Our team has extensive experience delivering public infrastructure projects that meet stringent government standards and regulatory requirements. From roads and bridges to public facilities, we prioritize durability, safety, and cost-efficiency at every stage. We understand the complexities of public sector procurement, compliance, and community impact, and work transparently with agencies and stakeholders. Our infrastructure solutions are built to serve communities reliably for generations, combining engineering excellence with responsible resource management.",
    picture: { ...stock.bridge, position: "55% 60%" },
  },
  {
    id: "industrial",
    title: "Industrial Facilities",
    summary: "Warehouses, manufacturing plants, and processing centers engineered for heavy operational demands.",
    text: "KALAI CONSTRUCTION specializes in constructing industrial facilities engineered for heavy operational demands: warehouses, manufacturing plants, and processing centers. Our designs prioritize structural integrity, workflow efficiency, and compliance with industry-specific safety codes. We collaborate closely with operators to understand equipment loads, utility needs, and future scalability, delivering facilities that support seamless operations from day one. With a focus on durability and performance, our industrial builds are designed to withstand demanding environments while minimizing downtime and maintenance costs.",
    picture: stock.trusses,
  },
  {
    id: "urban-residential",
    title: "Urban & Residential Projects",
    summary: "Spaces that are comfortable, safe, and built to last, from single complexes to whole communities.",
    text: "From high-density housing to community developments, KALAI CONSTRUCTION brings thoughtful design and quality craftsmanship to every residential project. We balance aesthetic appeal with practical liveability, ensuring spaces are comfortable, safe, and built to last. Our team navigates zoning, urban planning regulations, and community considerations to deliver developments that enhance neighborhoods. Whether it's a single residential complex or a larger urban development, we focus on creating spaces where people can live, connect, and thrive for years to come.",
    picture: { ...stock.dusk, position: "74% 50%" },
  },
];

export const reasons = [
  "Quality Construction",
  "On-Time Delivery",
  "Transparent Pricing",
  "Experienced Team",
  "Smart Work & Innovation",
  "End-to-End Solution",
];

/** CONFIRM BEFORE LAUNCH: both amounts come from the current MNM site, which titles the first one "6+ Years of Proven Excellence". */
export const highlights = [
  {
    amount: "35 Cr",
    title: "Proven Excellence",
    text: "Delivering reliable construction solutions with professional expertise, quality workmanship, and disciplined project execution.",
  },
  {
    amount: "20 Cr",
    title: "Public Works & Infrastructure Contractor",
    text: "Executing government and infrastructure projects with strong quality standards, safety practices, and transparent project management.",
  },
];

export const strengths = [
  { title: "Precision Civil Engineering", text: "From site surveys to structural design, our engineers combine advanced technology with hands-on experience." },
  { title: "Strict Safety & Compliance Standards", text: "Safety isn't a checkbox for us — it's woven into every phase of our work." },
  { title: "100% On-Time Project Delivery", text: "Projects on or ahead of deadline, without compromising on quality or safety." },
  { title: "Sustainable & Eco-Friendly Construction", text: "Building for today shouldn't mean compromising tomorrow." },
];

/** Logos as shown on the MNM website. Ask MNM for original logo files before launch. */
export const clients = [
  { short: "Indian Railways", name: "Indian Railways", logo: "railways" },
  { short: "TNPHC", name: "Tamil Nadu Police Housing Corporation Ltd (TNPHC)", logo: "tnphc" },
  { short: "NLC", name: "Neyveli Lignite Corporation Limited (NLC)", logo: "nlc" },
  { short: "PWD", name: "Public Works Department (PWD)", logo: "pwd" },
  { short: "CMWSSB", name: "Chennai Metropolitan Water Supply and Sewerage Board (CMWSSB)", logo: "cmwssb" },
  { short: "ELCOT", name: "Electronics Corporation of Tamil Nadu (ELCOT)", logo: "elcot" },
  { short: "HR&CE", name: "Hindu Religious and Charitable Endowments Department (HR&CE)", logo: "hrce" },
  { short: "Yokogawa", name: "Yokogawa", logo: "yokogawa" },
  { short: "GC", name: "GC", logo: "gc" },
];

export const projectCategories = [
  "Commercial Projects",
  "Government Infrastructure",
  "Roads",
  "Modern Office",
] as const;

export type Project = {
  id: string;
  category: (typeof projectCategories)[number];
  picture: Picture;
  /** Describes what the photo shows. Replace with the real project name when MNM supplies it. */
  title: string;
  location?: string;
  year?: string;
};

/** Photos and categories as shown in the MNM website gallery. */
export const projects: Project[] = [
  { id: "civic", category: "Commercial Projects", picture: photos.civic, title: "Two-storey building on a city road" },
  { id: "redroof", category: "Government Infrastructure", picture: photos.redroof, title: "Building with red roofs and concrete yard" },
  { id: "homes", category: "Government Infrastructure", picture: photos.homes, title: "Housing colony from the air" },
  { id: "drone", category: "Government Infrastructure", picture: photos.drone, title: "White and blue building, handed over" },
  { id: "road", category: "Roads", picture: photos.road, title: "Fresh asphalt under the roller" },
  { id: "cabin2", category: "Modern Office", picture: photos.cabin2, title: "Panelled office cabin" },
  { id: "police", category: "Government Infrastructure", picture: photos.police, title: "C5 Kothavalchavadi Police Station" },
  { id: "formwork", category: "Government Infrastructure", picture: photos.formwork, title: "Shuttering a reinforced base" },
  { id: "campus", category: "Government Infrastructure", picture: photos.campus, title: "Courtyard building from the air" },
  { id: "shell", category: "Commercial Projects", picture: photos.shell, title: "Plastered shell with bricks ready" },
  { id: "paver", category: "Roads", picture: photos.paver, title: "Laying asphalt" },
  { id: "housing", category: "Government Infrastructure", picture: photos.housing, title: "New homes and water tank" },
  { id: "foundation", category: "Commercial Projects", picture: photos.foundation, title: "Foundation and steel" },
  { id: "facility", category: "Government Infrastructure", picture: photos.facility, title: "Single-storey facility" },
  { id: "desks", category: "Modern Office", picture: photos.desks, title: "Office fit-out" },
  { id: "aerial", category: "Commercial Projects", picture: photos.aerial, title: "White and blue building from the air" },
  { id: "brickwork", category: "Government Infrastructure", picture: photos.brickwork, title: "Brick foundations for housing" },
  { id: "opening", category: "Government Infrastructure", picture: photos.opening, title: "Opening day" },
  { id: "floor", category: "Roads", picture: photos.floor, title: "Finishing a concrete floor" },
  { id: "theatre", category: "Modern Office", picture: photos.theatre, title: "Treatment room" },
  { id: "shutter", category: "Commercial Projects", picture: photos.shutter, title: "Shuttering beside new brickwork" },
  { id: "cabin", category: "Modern Office", picture: photos.cabin, title: "Office cabin with tall windows" },
  { id: "hall", category: "Government Infrastructure", picture: photos.hall, title: "Reception hall" },
  { id: "excavator", category: "Government Infrastructure", picture: photos.excavator, title: "First dig" },
];

export type Testimonial = { quote: string; name: string; location: string };

/** Exact wording from the MNM website. */
export const testimonials: Testimonial[] = [
  {
    name: "Ramesh Kumar",
    location: "Coimbatore",
    quote: "KALAI CONSTRUCTION exceeded our expectations with excellent workmanship and on-time delivery. The entire project was handled professionally from start to finish.",
  },
  {
    name: "Sneha Priya",
    location: "Tirupur",
    quote: "Very professional team and transparent in every stage of construction. We are extremely happy with the quality, finishing, and overall execution of our dream home.",
  },
  {
    name: "Arun Prakash",
    location: "Erode",
    quote: "Excellent construction quality and strong support even after project completion. The KALAI CONSTRUCTION team was responsive, reliable, and committed throughout the project.",
  },
  {
    name: "Suresh V",
    location: "Chennai",
    quote: "We appreciated the team's attention to detail and their commitment to safety and quality. Every stage was completed in an organized and professional manner.",
  },
  {
    name: "Manoj Kumar",
    location: "Salem",
    quote: "KALAI CONSTRUCTION delivered exactly what they promised. Their planning, material quality, workmanship, and project coordination were impressive.",
  },
  {
    name: "Vignesh Kumar",
    location: "Madurai",
    quote: "Working with KALAI CONSTRUCTION was a smooth experience. Their experienced team understood our requirements clearly and completed the project with excellent quality.",
  },
  {
    name: "Rajesh S",
    location: "Trichy",
    quote: "A dependable construction company with a strong focus on quality and timely completion. We are very satisfied with the final result and would gladly recommend KALAI CONSTRUCTION.",
  },
];

/** Exact wording from the MNM website. */
export const faqs = [
  { question: "How soon can you start my project?", answer: "Most projects begin site work within 2–3 weeks of final approval, depending on permits and current site load." },
  { question: "Do you provide free site visits?", answer: "Yes — an initial site visit and consultation is free for all enquiries within our service area." },
  { question: "Can you handle both construction and interiors?", answer: "Yes, our turnkey package covers design, structural work, finishing and interiors under one contract." },
  { question: "What areas do you serve?", answer: "We take on residential, commercial, industrial, and public infrastructure projects across Tamil Nadu." },
];
