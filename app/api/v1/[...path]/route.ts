/**
 * app/api/v1/[...path]/route.ts
 *
 * Next.js server-side API proxy.
 *
 * All browser requests to /api/v1/* are forwarded here on the server.
 * The actual FastAPI backend address is read from BACKEND_INTERNAL_URL —
 * a server-only env variable that is never sent to the browser.
 *
 * Architecture:
 *   Browser → Next.js (same-origin /api/v1/...) → FastAPI backend
 *
 * This file must NEVER be imported by client components.
 */

import { type NextRequest, NextResponse } from "next/server";
import { getBackendInternalUrl } from "@/lib/server-backend";

/** Headers that must not be forwarded to the upstream server. */
const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailers",
  "transfer-encoding",
  "upgrade",
  // Next.js internal
  "x-middleware-subrequest",
  "x-middleware-invoke",
  "x-invoke-path",
  "x-invoke-query",
]);

function buildUpstreamHeaders(req: NextRequest): Headers {
  const headers = new Headers();

  for (const [key, value] of req.headers.entries()) {
    if (HOP_BY_HOP.has(key.toLowerCase())) continue;
    // Replace the host with the upstream host so FastAPI routing works correctly
    if (key.toLowerCase() === "host") continue;
    headers.set(key, value);
  }

  return headers;
}

async function proxyRequest(req: NextRequest, segments: string[]): Promise<NextResponse> {
  let backendUrl: string;
  try {
    backendUrl = getBackendInternalUrl();
  } catch (err) {
    console.error("[proxy] Configuration error:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { detail: "Backend server configuration is missing or invalid." },
      { status: 500 }
    );
  }

  const path = "/" + segments.join("/");
  const search = req.nextUrl.search ?? "";
  const upstreamUrl = `${backendUrl}${path}${search}`;

  const isFormData =
    req.headers.get("content-type")?.includes("multipart/form-data") ?? false;

  let body: BodyInit | null = null;

  if (req.method !== "GET" && req.method !== "HEAD") {
    if (isFormData) {
      // Forward raw multipart body as Buffer preserving exact binary content
      body = Buffer.from(await req.arrayBuffer());
    } else {
      const text = await req.text();
      body = text || null;
    }
  }

  const upstreamHeaders = buildUpstreamHeaders(req);
  // Request uncompressed upstream payloads so Node fetch does not expose decoded bodies with stale encoding headers
  upstreamHeaders.set("accept-encoding", "identity");

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(upstreamUrl, {
      method: req.method,
      headers: upstreamHeaders,
      body,
      // Required for Node.js ≥ 18 fetch to stream large uploads correctly
      // @ts-expect-error – Node.js-specific
      duplex: "half",
      redirect: "manual",
      cache: "no-store",
    });
  } catch (err) {
    console.error(`[proxy] upstream fetch failed for ${path}:`, err instanceof Error ? err.message : "Network error");
    return NextResponse.json(
      { detail: "The service is temporarily unavailable. Please try again." },
      { status: 503 }
    );
  }

  // Build the response — forward all upstream headers except hop-by-hop and server identity
  const responseHeaders = new Headers();

  // Forward Set-Cookie headers accurately.
  // Using getSetCookie() prevents multiple Set-Cookie headers from being combined into one invalid header.
  if (typeof upstreamResponse.headers.getSetCookie === "function") {
    const cookies = upstreamResponse.headers.getSetCookie();
    for (const cookie of cookies) {
      responseHeaders.append("set-cookie", cookie);
    }
  }

  for (const [key, value] of upstreamResponse.headers.entries()) {
    const lowerKey = key.toLowerCase();
    if (HOP_BY_HOP.has(lowerKey)) continue;

    // Set-Cookie is already handled above via getSetCookie()
    if (lowerKey === "set-cookie") {
      if (typeof upstreamResponse.headers.getSetCookie !== "function") {
        responseHeaders.append("set-cookie", value);
      }
      continue;
    }

    // Strip internal server headers that might expose backend implementation details
    if (lowerKey === "server" || lowerKey.startsWith("x-powered-by")) {
      continue;
    }

    // Do not forward upstream content-encoding or content-length since fetch decodes compressed streams
    if (lowerKey === "content-encoding" || lowerKey === "content-length") {
      continue;
    }

    // Sanitize redirect Location headers so the backend address is never exposed to browsers
    if (lowerKey === "location") {
      let sanitizedLocation = value;
      if (sanitizedLocation.startsWith(backendUrl)) {
        sanitizedLocation = sanitizedLocation.slice(backendUrl.length) || "/";
      } else {
        try {
          const locUrl = new URL(sanitizedLocation);
          const backendParsed = new URL(backendUrl);
          if (locUrl.host === backendParsed.host) {
            sanitizedLocation = locUrl.pathname + locUrl.search + locUrl.hash;
          }
        } catch {
          // relative location or non-URL, keep as-is
        }
      }
      responseHeaders.set(key, sanitizedLocation);
      continue;
    }

    responseHeaders.set(key, value);
  }

  // Prevent browser & proxy caching for dynamic API responses
  responseHeaders.set("cache-control", "no-store, no-cache, must-revalidate, max-age=0");
  responseHeaders.set("pragma", "no-cache");

  const responseBody = upstreamResponse.body;

  return new NextResponse(responseBody, {
    status: upstreamResponse.status,
    statusText: upstreamResponse.statusText,
    headers: responseHeaders,
  });
}

// Export a handler for every HTTP method Next.js supports
export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return proxyRequest(req, ["api", "v1", ...path]);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return proxyRequest(req, ["api", "v1", ...path]);
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return proxyRequest(req, ["api", "v1", ...path]);
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return proxyRequest(req, ["api", "v1", ...path]);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return proxyRequest(req, ["api", "v1", ...path]);
}

export async function HEAD(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return proxyRequest(req, ["api", "v1", ...path]);
}

export async function OPTIONS(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return proxyRequest(req, ["api", "v1", ...path]);
}

