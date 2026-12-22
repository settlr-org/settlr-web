import type { MetadataRoute } from "next";

// Only the public landing and auth pages are worth indexing; everything else is
// behind a session, and the API proxy must never be crawled.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/login", "/register"],
        disallow: [
          "/api-proxy/",
          "/invite/",
          "/verify-email",
          "/reset-password",
        ],
      },
    ],
  };
}
