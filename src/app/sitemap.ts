import type { MetadataRoute } from "next";
import { businesses } from "@/data/businesses";
import { siteUrl } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["/", "/about", ...businesses.map(({ href }) => href), "/contact", "/privacy-policy", "/terms"];
  return paths.map((path) => ({ url: `${siteUrl}${path}` }));
}
