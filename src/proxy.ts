import { type NextRequest, NextResponse } from "next/server";
import {
  buildContentSecurityPolicy,
  createCspNonce,
} from "@/lib/server/content-security-policy";

/**
 * Gives every page a Content Security Policy with a per-request nonce. Next
 * reads the nonce from the request's policy header while rendering and puts
 * it on its scripts; `x-nonce` hands it to components that render their own.
 */
export function proxy(request: NextRequest) {
  const nonce = createCspNonce();
  const policy = buildContentSecurityPolicy({
    nonce,
    development: process.env.NODE_ENV === "development",
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", policy);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("content-security-policy", policy);
  return response;
}

export const config = {
  matcher: [
    {
      // Pages only: not API routes, build assets, or public files.
      source: "/((?!api/|_next/static|_next/image|_vercel/|.*\\.[^/]+$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
