export interface NavItem {
  label: string;
  href: string;
  /** Homepage section that marks this item as active while it is on screen. */
  section: string;
}

export const navItems: NavItem[] = [
  { label: "Home", href: "/", section: "home" },
  { label: "About Us", href: "/about", section: "about" },
  { label: "Our Businesses", href: "/#businesses", section: "businesses" },
  { label: "Why Choose Us", href: "/#why-choose-us", section: "why-choose-us" },
  { label: "Reviews", href: "/#reviews", section: "reviews" },
  { label: "Contact", href: "/contact", section: "contact" },
];

export const footerLinks = [
  { label: "Home", href: "/" },
  { label: "About Us", href: "/about" },
  { label: "Why Choose Us", href: "/#why-choose-us" },
  { label: "Customer Reviews", href: "/#reviews" },
  { label: "Contact Us", href: "/contact" },
];
