import { EMAIL, fieldLimits, isPhone } from "@/lib/enquiry";

export const PROJECT_TYPES = [
  "House or villa",
  "Apartments",
  "Office or workplace",
  "Shop or showroom",
  "Factory or warehouse",
  "School, hospital or institution",
  "Government or infrastructure",
  "Other",
] as const;

export const WORK_NEEDED = [
  "New construction",
  "Renovation or extension",
  "Interior work",
  "Design and planning only",
  "Complete work from design to handover",
] as const;

export const BEDROOM_OPTIONS = ["1", "2", "3", "4", "5+"] as const;
export const LAND_OPTIONS = ["Yes", "No", "Buying soon"] as const;
export const PLOT_UNITS = ["sq ft", "cents", "acres"] as const;
export const FLOOR_OPTIONS = ["Ground only", "G+1", "G+2", "G+3 or more", "Not sure"] as const;
export const PLAN_OPTIONS = ["Approved", "Plan ready", "Not started", "Need help"] as const;
export const START_OPTIONS = ["Immediately", "1 to 3 months", "3 to 6 months", "Later"] as const;
export const BUDGET_OPTIONS = [
  "Below 25 lakh",
  "25 to 50 lakh",
  "50 lakh to 1 crore",
  "1 to 5 crore",
  "Above 5 crore",
  "Not decided yet",
] as const;
export const REACH_OPTIONS = ["Call", "WhatsApp", "Email"] as const;
export const CALL_TIME_OPTIONS = ["Morning", "Afternoon", "Evening"] as const;

export const DESCRIPTION_LIMIT = 1500;

export type ConstructionEnquiryValues = {
  projectType: string;
  workNeeded: string;
  bedrooms: string;
  peopleCount: string;
  buildingUse: string;
  otherBuild: string;
  siteLocation: string;
  hasLand: string;
  plotSize: string;
  plotUnit: string;
  builtUpArea: string;
  floors: string;
  planStatus: string;
  startTime: string;
  budget: string;
  name: string;
  mobile: string;
  email: string;
  reachBy: string;
  bestTime: string;
  freeSiteVisit: boolean;
  description: string;
};

export const EMPTY_CONSTRUCTION_ENQUIRY: ConstructionEnquiryValues = {
  projectType: "",
  workNeeded: "",
  bedrooms: "",
  peopleCount: "",
  buildingUse: "",
  otherBuild: "",
  siteLocation: "",
  hasLand: "",
  plotSize: "",
  plotUnit: "sq ft",
  builtUpArea: "",
  floors: "",
  planStatus: "",
  startTime: "",
  budget: "",
  name: "",
  mobile: "",
  email: "",
  reachBy: "",
  bestTime: "",
  freeSiteVisit: false,
  description: "",
};

export type ConstructionEnquiryErrors = Partial<Record<keyof ConstructionEnquiryValues | "captcha", string>>;

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

function cleanLine(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n?/g, " ").replace(CONTROL_CHARS, "").replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n?/g, "\n").replace(CONTROL_CHARS, "").trim().slice(0, maxLen);
}

function pick(value: unknown, allowed: readonly string[]): string {
  const s = cleanLine(value, 80);
  return allowed.includes(s) ? s : "";
}

export function normaliseConstructionEnquiry(input: Record<string, unknown>): ConstructionEnquiryValues {
  const projectType = pick(input.projectType, PROJECT_TYPES);
  return {
    projectType,
    workNeeded: pick(input.workNeeded, WORK_NEEDED),
    bedrooms: projectType === "House or villa" ? pick(input.bedrooms, BEDROOM_OPTIONS) : "",
    peopleCount: projectType === "Office or workplace" ? cleanLine(input.peopleCount, 40) : "",
    buildingUse:
      projectType === "Shop or showroom" ||
      projectType === "Factory or warehouse" ||
      projectType === "School, hospital or institution"
        ? cleanLine(input.buildingUse, 160)
        : "",
    otherBuild: projectType === "Other" ? cleanLine(input.otherBuild, 160) : "",
    siteLocation: cleanLine(input.siteLocation, 120),
    hasLand: pick(input.hasLand, LAND_OPTIONS),
    plotSize: cleanLine(input.plotSize, 40),
    plotUnit: pick(input.plotUnit, PLOT_UNITS) || "sq ft",
    builtUpArea: cleanLine(input.builtUpArea, 40),
    floors: pick(input.floors, FLOOR_OPTIONS),
    planStatus: pick(input.planStatus, PLAN_OPTIONS),
    startTime: pick(input.startTime, START_OPTIONS),
    budget: pick(input.budget, BUDGET_OPTIONS),
    name: cleanLine(input.name, fieldLimits.name),
    mobile: cleanLine(input.mobile, fieldLimits.phone),
    email: cleanLine(input.email, fieldLimits.email),
    reachBy: pick(input.reachBy, REACH_OPTIONS),
    bestTime: pick(input.bestTime, CALL_TIME_OPTIONS),
    freeSiteVisit: Boolean(input.freeSiteVisit),
    description: cleanText(input.description, DESCRIPTION_LIMIT),
  };
}

export function validateStep1(v: ConstructionEnquiryValues): ConstructionEnquiryErrors {
  const errors: ConstructionEnquiryErrors = {};
  if (!v.projectType) errors.projectType = "Choose a project type";
  if (!v.workNeeded) errors.workNeeded = "Choose the work needed";
  return errors;
}

export function validateStep2(v: ConstructionEnquiryValues): ConstructionEnquiryErrors {
  const errors: ConstructionEnquiryErrors = {};
  if (v.siteLocation.length < 2) errors.siteLocation = "Enter the site town or area";
  return errors;
}

export function validateStep3(v: ConstructionEnquiryValues): ConstructionEnquiryErrors {
  const errors: ConstructionEnquiryErrors = {};
  if (v.name.length < 2) errors.name = "Enter your name";
  if (!isPhone(v.mobile)) errors.mobile = "Enter a valid mobile number";
  if (!EMAIL.test(v.email)) errors.email = "Enter an email address, such as name@example.com";
  if (v.description.length > DESCRIPTION_LIMIT) errors.description = `Keep description under ${DESCRIPTION_LIMIT} characters`;
  return errors;
}

export function validateConstructionEnquiry(v: ConstructionEnquiryValues): ConstructionEnquiryErrors {
  return {
    ...validateStep1(v),
    ...validateStep2(v),
    ...validateStep3(v),
  };
}

export function buildConstructionSubject(v: ConstructionEnquiryValues): string {
  const base = `Construction: ${v.projectType} - ${v.siteLocation}`;
  return base.slice(0, fieldLimits.subject);
}

/** Formats all answers with clear labels, prioritizing key project details and truncating only description if needed. */
export function formatConstructionMessage(v: ConstructionEnquiryValues): string {
  const lines: string[] = [
    `Project Type: ${v.projectType}`,
    `Work Needed: ${v.workNeeded}`,
    `Site Location: ${v.siteLocation}`,
  ];
  if (v.budget) lines.push(`Budget: ${v.budget}`);
  if (v.startTime) lines.push(`Start Time: ${v.startTime}`);

  if (v.bedrooms) lines.push(`Bedrooms: ${v.bedrooms}`);
  if (v.peopleCount) lines.push(`Approximate People: ${v.peopleCount}`);
  if (v.buildingUse) lines.push(`Building Use: ${v.buildingUse}`);
  if (v.otherBuild) lines.push(`What to Build: ${v.otherBuild}`);

  if (v.hasLand) lines.push(`Land Available: ${v.hasLand}`);
  if (v.plotSize) lines.push(`Plot Size: ${v.plotSize} ${v.plotUnit}`);
  if (v.builtUpArea) lines.push(`Built-up Area: ${v.builtUpArea} sq ft`);
  if (v.floors) lines.push(`Floors: ${v.floors}`);
  if (v.planStatus) lines.push(`Plan / Approval: ${v.planStatus}`);

  if (v.reachBy) lines.push(`Preferred Contact: ${v.reachBy}`);
  if (v.bestTime) lines.push(`Best Time to Call: ${v.bestTime}`);
  if (v.freeSiteVisit) lines.push(`Free Site Visit: Yes`);

  const header = lines.join("\n");
  if (!v.description) return header.slice(0, fieldLimits.message);

  const prefix = `${header}\n\nDescription:\n`;
  const remaining = fieldLimits.message - prefix.length;
  if (remaining <= 0) return header.slice(0, fieldLimits.message);

  if (v.description.length <= remaining) return `${prefix}${v.description}`;
  if (remaining <= 3) return `${prefix}${v.description.slice(0, remaining)}`;
  return `${prefix}${v.description.slice(0, remaining - 3)}...`;
}
