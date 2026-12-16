/**
 * lib/seo.ts — Server-only SEO settings utility.
 *
 * Fetches site_settings from the FastAPI backend at server render time so that
 * canonical_base_url and enable_indexing stored in PostgreSQL actually control
 * the HTML metadata emitted by Next.js pages.
 *
 * Uses next: { revalidate: 60 } so changes in Admin SEO Settings propagate
 * within 60 seconds without a full rebuild.
 *
 * NEVER import this module in browser-side code.
 */

import { getBackendInternalUrl } from "@/lib/server-backend";

export interface SiteSettingsData {
  /** Normalised production base URL, e.g. https://panjtanpakauto.com */
  baseUrl: string;
  /** Whether public pages should be indexed by search engines. */
  enableIndexing: boolean;
}

/** Fallback used when the DB is unreachable or the env var is absent. */
function getFallbackBaseUrl(): string {
  const env = process.env.NEXT_PUBLIC_SITE_URL;
  if (env && env.trim()) return env.trim().replace(/\/+$/, "");
  return "http://localhost:3000";
}

/**
 * Fetch site SEO settings from PostgreSQL via the internal backend URL.
 *
 * Always returns a usable object — if the backend is unreachable the env-var
 * fallback is used and indexing defaults to true so the site stays visible.
 */
export async function getSiteSettings(): Promise<SiteSettingsData> {
  try {
    const backendUrl = getBackendInternalUrl();
    const res = await fetch(
      `${backendUrl}/api/v1/content/site-settings`,
      { next: { revalidate: 60 } }
    );
    if (!res.ok) throw new Error(`site-settings responded ${res.status}`);

    const data = await res.json();

    // Prefer canonical_base_url from DB; fall back to env var.
    const rawUrl: string =
      data.canonical_base_url?.trim() || getFallbackBaseUrl();

    return {
      baseUrl: rawUrl.replace(/\/+$/, ""),
      enableIndexing: typeof data.enable_indexing === "boolean"
        ? data.enable_indexing
        : true,
    };
  } catch {
    // Backend unreachable at render time — use safe env fallback.
    return {
      baseUrl: getFallbackBaseUrl(),
      enableIndexing: true,
    };
  }
}

/**
 * Build an absolute URL from a relative path and a base URL.
 * Safe to call with an already-absolute URL — returns it unchanged.
 */
export function absoluteUrl(baseUrl: string, path: string): string {
  if (!path) return baseUrl;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const slash = path.startsWith("/") ? "" : "/";
  return `${baseUrl}${slash}${path}`;
}

