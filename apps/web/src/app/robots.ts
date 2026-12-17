import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  // Staging and PR previews share a non-production database; keep them out of search results.
  if (process.env.VERCEL_ENV !== "production") {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/admin", "/dashboard", "/settings", "/tickets", "/notifications"],
    },
    sitemap: `${appUrl()}/sitemap.xml`,
  };
}
