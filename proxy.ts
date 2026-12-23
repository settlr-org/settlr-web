import { NextRequest, NextResponse } from "next/server";

/**
 * Content Security Policy with a per-request nonce. Next.js reads the policy
 * from the forwarded request headers and stamps the nonce on every script it
 * emits, so no 'unsafe-inline' is needed for scripts. Styles keep
 * 'unsafe-inline' because the icon set and the few style attributes in the
 * app would otherwise break; everything else is same-origin (fonts are
 * self-hosted by next/font and the API is reached through /api-proxy), apart
 * from Google sign-in, which gets exactly the hosts Google lists.
 */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  // Google Identity Services, used by the sign-in button when a client id is
  // configured; the hosts are the ones Google documents for its CSP.
  const gsi = "https://accounts.google.com/gsi/";
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' ${gsi}client${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'unsafe-inline' ${gsi}style`,
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    `connect-src 'self' ${gsi}`,
    `frame-src ${gsi}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: [
    {
      // Pages only: static assets, the API proxy and robots.txt carry no HTML.
      source:
        "/((?!api-proxy|_next/static|_next/image|favicon.ico|robots.txt).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
