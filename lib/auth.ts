/**
 * Authentication and Session State Utilities
 *
 * Provides real token & session management with cookie and sessionStorage storage.
 * Synchronizes with backend HttpOnly and bearer authentication.
 */

export interface AuthUser {
  id: number;
  email: string;
  full_name: string;
  phone?: string;
  role: "admin" | "customer" | "staff" | string;
  is_active: boolean;
  created_at?: string;
}

export interface UserSession {
  email?: string;
  name?: string;
  role?: string;
}

const TOKEN_KEY = "auth_token";
const USER_KEY = "auth_user";

/**
 * Returns the current JWT access token if available and not expired.
 * Rejects tokens that are falsy, sentinel strings ("undefined", "null"),
 * or whose JWT `exp` claim is in the past — without a network call.
 */
export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;

  try {
    // Helper: validate a candidate token string
    const validate = (raw: string | null | undefined): string | null => {
      if (!raw || raw === "undefined" || raw === "null" || raw === "") return null;
      if (isTokenExpired(raw)) {
        // Eagerly remove the stale entry so it doesn't linger
        try {
          sessionStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(TOKEN_KEY);
        } catch { /* ignore */ }
        return null;
      }
      return raw;
    };

    // 1. Try sessionStorage first
    const sessionToken = validate(sessionStorage.getItem(TOKEN_KEY));
    if (sessionToken) return sessionToken;

    // 2. Try localStorage
    const localToken = validate(localStorage.getItem(TOKEN_KEY));
    if (localToken) return localToken;

    // 3. Try cookies
    const cookieString = document.cookie || "";
    if (!cookieString) return null;

    const cookies = cookieString.split(";").reduce((acc, c) => {
      const parts = c.trim().split("=");
      if (parts[0]) {
        acc[parts[0]] = decodeURIComponent(parts.slice(1).join("="));
      }
      return acc;
    }, {} as Record<string, string>);

    return validate(cookies[TOKEN_KEY]) || validate(cookies["access_token"]) || null;
  } catch {
    return null;
  }
}

/**
 * Performs a lightweight client-side check on the JWT's expiry claim (no network).
 * Returns true if the token appears valid (not expired), false otherwise.
 */
export function isTokenExpired(token: string): boolean {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return true;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
    const exp: number | undefined = payload.exp;
    if (typeof exp !== "number") return false; // No expiry claim — assume valid
    return Date.now() / 1000 > exp;
  } catch {
    return true; // Cannot decode → treat as expired
  }
}

/**
 * Stores the authentication session metadata and token, synchronizing both
 * sessionStorage and localStorage for seamless persistence across page refreshes.
 */
export function setAuthSession(
  userOrToken: AuthUser | string,
  maybeUser?: AuthUser,
  options?: { silent?: boolean }
): void {
  if (typeof window === "undefined") return;

  try {
    let token: string | null = null;
    let user: AuthUser | undefined;

    if (typeof userOrToken === "string") {
      token = userOrToken;
      user = maybeUser;
    } else {
      user = userOrToken;
    }

    if (token) {
      sessionStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(TOKEN_KEY, token);
    }

    if (user) {
      sessionStorage.setItem(USER_KEY, JSON.stringify(user));
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    }
  } catch (err) {
    console.error("Failed to store auth session:", err);
  }

  if (!options?.silent) {
    notifyAuthChange();
  }
}

/**
 * Returns the currently cached user from sessionStorage or localStorage.
 */
export function getStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = sessionStorage.getItem(USER_KEY) || localStorage.getItem(USER_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Clears authentication state from every client-side store:
 *  - sessionStorage (both token and user)
 *  - localStorage (auth keys + cached profile)
 *  - All client-writable auth cookies (both with `expires` and `max-age=0`)
 *
 * Pass `{ silent: true }` to suppress the `auth-updated` event (e.g. during
 * logout to avoid the circular refreshUser() re-trigger loop).
 */
export function clearAuthSession(options?: { silent?: boolean }): void {
  if (typeof window === "undefined") return;

  try {
    // ── sessionStorage ──────────────────────────────────────────────────────
    const sessionKeys = [TOKEN_KEY, USER_KEY, "access_token", "token", "user"];
    sessionKeys.forEach((k) => {
      try { sessionStorage.removeItem(k); } catch { /* ignore */ }
    });

    // ── localStorage ────────────────────────────────────────────────────────
    // Remove auth tokens AND the cached profile/orders that ProfilePage reads on mount.
    // NOTE: We intentionally do NOT remove cart keys (they are email-scoped).
    const localKeys = [
      TOKEN_KEY,
      USER_KEY,
      "access_token",
      "token",
      "user",
      "autopro-profile",   // ProfilePage cached display name/phone
      "autopro-orders",    // Cached orders from previous user
    ];
    localKeys.forEach((k) => {
      try { localStorage.removeItem(k); } catch { /* ignore */ }
    });

    // ── Client-writable cookies ─────────────────────────────────────────────
    // Use BOTH `expires` (past date) and `max-age=0` so Chromium/Firefox/Safari
    // all honour the deletion regardless of which attribute they prioritise.
    const cookieNames = [TOKEN_KEY, "access_token", "auth_role", "session"];
    const hostname =
      typeof window !== "undefined" ? window.location.hostname : "";

    cookieNames.forEach((name) => {
      // host-only path (no domain attribute)
      document.cookie = `${name}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax`;
      // also with explicit domain (covers cookies written with domain attribute)
      if (hostname) {
        document.cookie = `${name}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax; domain=${hostname}`;
      }
    });
  } catch (err) {
    console.error("Failed to clear auth session:", err);
  }

  if (!options?.silent) {
    notifyAuthChange();
  }
}

/**
 * Dispatches an event notifying reactive components that the authentication state has changed.
 */
export function notifyAuthChange(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("auth-updated"));
  }
}

/**
 * Dispatches an event notifying AuthContext that the session has expired/cleared
 * after a failed token refresh, without re-triggering refreshUser() / /auth/me.
 */
export function notifyAuthExpired(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("auth-session-expired"));
  }
}

/**
 * Checks whether an active, authenticated session exists.
 * Returns null if the user is unauthenticated or the token is expired.
 */
export function getActiveSession(): UserSession | null {
  const user = getStoredUser();

  if (!user) {
    return null;
  }

  return {
    email: user.email,
    name: user.full_name,
    role: user.role,
  };
}

/**
 * Terminates the current session.
 */
export function logoutSession(): void {
  clearAuthSession();
}
