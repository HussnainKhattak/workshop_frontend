/**
 * lib/server-backend.ts — Centralized server-only backend configuration.
 *
 * This module is strictly server-side. It validates and returns the
 * BACKEND_INTERNAL_URL environment variable.
 *
 * Requirements:
 * - There are NO hardcoded fallback URLs (no ??, ||, or ternary defaults).
 * - If BACKEND_INTERNAL_URL is missing or empty, an explicit error is thrown.
 * - This module must NEVER be executed in browser-side JavaScript.
 */

export function getBackendInternalUrl(): string {
  if (typeof window !== "undefined") {
    throw new Error(
      "Backend server configuration cannot be accessed in browser code."
    );
  }

  const backendUrl = process.env.BACKEND_INTERNAL_URL;
  if (!backendUrl || !backendUrl.trim()) {
    throw new Error("Backend server configuration is missing.");
  }

  return backendUrl.trim().replace(/\/+$/, "");
}

