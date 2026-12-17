/** Homepage scenes in scrolling order. "label" is a key in the "navigation" dictionary. */
export const scenes = [
  { id: "home", label: "home" },
  { id: "businesses", label: "businesses" },
  { id: "why-choose-us", label: "why" },
  { id: "about", label: "about" },
  { id: "reviews", label: "reviews" },
  { id: "contact", label: "contact" },
  { id: "location", label: "location" },
  { id: "together", label: "together" },
] as const;

/** Main menu. "section" marks the item as active while that homepage scene is on screen. */
export const navItems = [
  { label: "home", href: "/", section: "home" },
  { label: "about", href: "/about", section: "about" },
  { label: "businesses", href: "/#businesses", section: "businesses" },
  { label: "why", href: "/#why-choose-us", section: "why-choose-us" },
  { label: "reviews", href: "/#reviews", section: "reviews" },
  { label: "contact", href: "/contact", section: "contact" },
] as const;
