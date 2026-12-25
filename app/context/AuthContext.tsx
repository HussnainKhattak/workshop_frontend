"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from "react";
import {
  type AuthUser,
  getAuthToken,
  getStoredUser,
  setAuthSession,
  clearAuthSession,
} from "@/lib/auth";
import {
  loginUser,
  registerUser,
  verifySignupOtp,
  getCurrentUser,
  logoutUser,
  logoutAllDevices,
  ApiError,
  type LoginPayload,
  type RegisterPayload,
  type VerifyOtpPayload,
} from "@/lib/api";

interface RequireAuthOptions {
  mode?: "login" | "signup";
  message?: string;
}

export interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isAuthModalOpen: boolean;
  authModalMode: "login" | "signup";
  authPromptMessage: string | null;
  openLogin: (pendingAction?: () => void, message?: string) => void;
  openSignup: (pendingAction?: () => void, message?: string) => void;
  closeAuthModal: () => void;
  login: (payload: LoginPayload) => Promise<{ success: boolean; error?: string; role?: string }>;
  register: (payload: RegisterPayload) => Promise<{ success: boolean; error?: string; resend_after_seconds?: number }>;
  verifyOtp: (payload: VerifyOtpPayload) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  logoutAll?: () => Promise<void>;
  refreshUser?: () => Promise<void>;
  requireAuth: (action: () => void, options?: RequireAuthOptions) => boolean;
}

export const AuthContext = createContext<AuthContextType>({
  user: null,
  isLoading: true,
  isAuthenticated: false,
  isAdmin: false,
  isAuthModalOpen: false,
  authModalMode: "login",
  authPromptMessage: null,
  openLogin: () => {},
  openSignup: () => {},
  closeAuthModal: () => {},
  login: async () => ({ success: false }),
  register: async () => ({ success: false }),
  verifyOtp: async () => ({ success: false }),
  logout: async () => {},
  logoutAll: async () => {},
  refreshUser: async () => {},
  requireAuth: () => false,
});

/** Maximum milliseconds to wait for backend /auth/me before giving up */
const AUTH_VERIFY_TIMEOUT_MS = 6000;

export function AuthProvider({ children }: { children: ReactNode }) {
  // Initialize to null on both server and client so initial hydration HTML matches SSR;
  // cached storage state is restored post-hydration inside refreshUser() useEffect.
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<"login" | "signup">("login");
  const [authPromptMessage, setAuthPromptMessage] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  /**
   * Monotonic counter that increments every time we want to cancel all
   * in-flight refreshUser() calls. Each call captures its own snapshot of
   * this counter; before writing any state it checks that the counter
   * hasn't been bumped — if it has, the call is stale and silently discards
   * its results.  This eliminates the race where a concurrent refreshUser()
   * completes AFTER logout() has already cleared state, and blindly calls
   * setUser(oldUser) / setAuthSession(oldToken) to restore the logged-out user.
   */
  const refreshGenRef = useRef(0);

  /**
   * Verify the stored token against the backend.
   *
   * Uses a generation counter (refreshGenRef) to make every call cancellable.
   * Before writing any state back, the call checks that the generation counter
   * hasn't been incremented by logout().  If it has, the call is stale and
   * silently drops its results — preventing a resolved-after-logout network
   * request from calling setUser(oldUser) and restoring the session.
   *
   * - No token  →  guest immediately (no loading)
   * - Cached user present  →  optimistically shown while backend verifies
   * - Backend confirms  →  update stored user with fresh profile
   * - Backend rejects 401/403  →  clear session, force guest state
   * - Network error  →  keep cached session (avoids flash-logout on slow start)
   * - Timeout  →  keep cached session, mark loading done
   */
  const refreshUser = useCallback(async () => {
    // Capture the generation at call time. If logout() increments it while
    // this function is awaiting a network response, the captured value will
    // no longer match refreshGenRef.current and we bail out.
    const myGen = refreshGenRef.current;

    // Show cached non-sensitive user metadata immediately so UI is responsive
    const cached = getStoredUser();
    const token = getAuthToken();
    if (myGen !== refreshGenRef.current) return;

    // No cached user and no valid client token → guest immediately (prevents needless 401s on public pages)
    if (!cached && !token) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    if (cached) {
      setUser(cached);
      setIsLoading(false); // Unblock render instantly from cache
    }

    // Race the backend call against a timeout so loading never hangs indefinitely
    let timedOut = false;
    const timeoutHandle = setTimeout(() => {
      timedOut = true;
      if (myGen !== refreshGenRef.current) return; // stale — bail
      // If we had a cached user, keep it shown; otherwise treat as guest
      if (!cached) {
        clearAuthSession({ silent: true });
        setUser(null);
      }
      setIsLoading(false);
    }, AUTH_VERIFY_TIMEOUT_MS);

    try {
      const profile = await getCurrentUser();
      clearTimeout(timeoutHandle);

      // RACE-CONDITION GUARD: If logout() ran while we were awaiting the
      // network request, the generation counter will have been incremented.
      // Discard the result — do NOT restore the logged-out user.
      if (myGen !== refreshGenRef.current) return;
      if (timedOut) return; // Timeout already handled state, discard

      const updatedUser: AuthUser = {
        id: profile.id,
        email: profile.email,
        full_name: profile.full_name,
        phone: profile.phone,
        role: profile.role,
        is_active: profile.is_active,
        created_at: profile.created_at,
      };

      // Persist the verified user metadata silently — do NOT dispatch
      // auth-updated here, or we'd cause another refreshUser() re-trigger.
      setAuthSession(updatedUser, undefined, { silent: true });
      setUser(updatedUser);
    } catch (err) {
      clearTimeout(timeoutHandle);
      if (myGen !== refreshGenRef.current) return; // stale — bail
      if (timedOut) return;

      if (err instanceof ApiError && err.isNetworkError) {
        // Backend temporarily down — keep cached session, don't log the user out
        console.warn("[AuthContext] Backend unreachable; retaining cached session.");
      } else if (err instanceof ApiError && err.status === 401) {
        // Token explicitly rejected (expired, revoked, invalid) → clear everything
        clearAuthSession({ silent: true });
        setUser(null);
      } else {
        // Temporary errors (429 rate-limit, 503 service unavailable, etc.)
        // must NOT wipe a valid session — the token is still good.
        console.warn("[AuthContext] Temporary profile check error; retaining session:", err);
      }
    } finally {
      if (myGen === refreshGenRef.current && !timedOut) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    refreshUser();

    const handleAuthEvent = () => {
      if (!getStoredUser() && !getAuthToken()) {
        refreshGenRef.current += 1;
        setUser(null);
        setIsLoading(false);
        return;
      }
      refreshUser();
    };

    const handleAuthExpired = () => {
      refreshGenRef.current += 1;
      setUser(null);
      setIsLoading(false);
    };

    window.addEventListener("auth-updated", handleAuthEvent);
    window.addEventListener("auth-session-expired", handleAuthExpired);
    return () => {
      window.removeEventListener("auth-updated", handleAuthEvent);
      window.removeEventListener("auth-session-expired", handleAuthExpired);
    };
  }, [refreshUser]);

  const openLogin = useCallback((action?: () => void, message?: string) => {
    if (action) setPendingAction(() => action);
    setAuthPromptMessage(message || null);
    setAuthModalMode("login");
    setIsAuthModalOpen(true);
  }, []);

  const openSignup = useCallback((action?: () => void, message?: string) => {
    if (action) setPendingAction(() => action);
    setAuthPromptMessage(message || null);
    setAuthModalMode("signup");
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
    setPendingAction(null);
    setAuthPromptMessage(null);
  }, []);

  const login = async (
    payload: LoginPayload
  ): Promise<{ success: boolean; error?: string; role?: string }> => {
    try {
      const res = await loginUser(payload);
      const authUser: AuthUser = {
        id: res.user_id,
        email: res.email,
        full_name: res.full_name,
        role: res.role,
        is_active: true,
      };

      // Store the access token AND user metadata so apiFetch can attach
      // the Authorization: Bearer header on subsequent requests.
      setAuthSession(res.access_token, authUser);
      setUser(authUser);
      setIsAuthModalOpen(false);
      setAuthPromptMessage(null);

      // Execute pending action if any
      if (pendingAction) {
        const actionToRun = pendingAction;
        setPendingAction(null);
        setTimeout(() => {
          actionToRun();
        }, 50);
      }

      return { success: true, role: res.role };
    } catch (err: unknown) {
      let message = "Invalid email or password. Please try again.";
      if (err instanceof ApiError) {
        if (err.isNetworkError) {
          message = "Could not connect to the server. Please check your connection and try again.";
        } else if (err.isUnauthorized || err.message.toLowerCase().includes("invalid")) {
          message = "Invalid email or password. Please check your credentials.";
        } else if (err.message.toLowerCase().includes("not verified")) {
          message = "Your email address is not verified. Please verify your email before logging in.";
        } else if (err.isForbidden || err.message.toLowerCase().includes("deactivated")) {
          message = "This account has been deactivated. Please contact support.";
        } else {
          message = err.message;
        }
      } else if (err instanceof Error) {
        if (err.message.includes("401") || err.message.toLowerCase().includes("invalid")) {
          message = "Invalid email or password. Please check your credentials.";
        } else if (err.message.toLowerCase().includes("not verified")) {
          message = "Your email address is not verified. Please verify your email before logging in.";
        } else if (err.message.includes("403") || err.message.toLowerCase().includes("deactivated")) {
          message = "This account has been deactivated. Please contact support.";
        } else {
          message = err.message;
        }
      }
      return { success: false, error: message };
    }
  };

  const register = async (
    payload: RegisterPayload
  ): Promise<{ success: boolean; error?: string; resend_after_seconds?: number }> => {
    try {
      const res = await registerUser(payload);
      return { success: true, resend_after_seconds: res.resend_after_seconds };
    } catch (err: unknown) {
      let message = "Could not complete registration. Please try again.";
      if (err instanceof ApiError) {
        if (err.isNetworkError) {
          message = "Could not connect to the server. Please check your internet connection.";
        } else if (err.message.toLowerCase().includes("already exists")) {
          message = "An account with this email address already exists. Please log in.";
        } else if (err.message.toLowerCase().includes("cannot be registered")) {
          message = "This email address cannot be registered as a standard customer.";
        } else {
          message = err.message;
        }
      } else if (err instanceof Error) {
        if (err.message.toLowerCase().includes("already exists")) {
          message = "An account with this email address already exists. Please log in.";
        } else if (err.message.toLowerCase().includes("cannot be registered")) {
          message = "This email address cannot be registered as a standard customer.";
        } else {
          message = err.message;
        }
      }
      return { success: false, error: message };
    }
  };

  const verifyOtp = async (
    payload: VerifyOtpPayload
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      await verifySignupOtp(payload);
      // Note: Do NOT automatically log the user in here.
      // Customer is redirected to the login form with pre-filled email to enter their password.
      return { success: true };
    } catch (err: unknown) {
      let message = "Invalid verification code. Please try again.";
      if (err instanceof ApiError) {
        message = err.message;
      } else if (err instanceof Error) {
        message = err.message;
      }
      return { success: false, error: message };
    }
  };

  const logout = async (): Promise<void> => {
    // Atomically invalidate every in-flight refreshUser() call by bumping the
    // generation counter.  Any concurrent refreshUser() that captured an older
    // generation value will see the mismatch and discard its network response
    // without calling setUser() or setAuthSession() — preventing it from
    // restoring the user that was just logged out.
    refreshGenRef.current += 1;

    try {
      await logoutUser();
    } catch {
      // Ignore server-side logout errors; clear client-side state regardless
    } finally {
      // Use { silent: true } so clearAuthSession does NOT fire auth-updated,
      // which would trigger a new refreshUser() that would immediately see
      // no token and correctly stay as Guest anyway — but silent is cleaner.
      clearAuthSession({ silent: true });
      setUser(null);
      setIsAuthModalOpen(false);
      setAuthPromptMessage(null);
    }
  };

  const logoutAll = async (): Promise<void> => {
    refreshGenRef.current += 1;
    try {
      await logoutAllDevices();
    } catch {
      // Ignore errors; clear client-side state regardless
    } finally {
      clearAuthSession({ silent: true });
      setUser(null);
      setIsAuthModalOpen(false);
      setAuthPromptMessage(null);
    }
  };

  /**
   * Guards an action requiring authentication.
   * If authenticated: runs action immediately and returns true.
   * If unauthenticated: prompts auth modal, stores pending action, and returns false.
   */
  const requireAuth = (action: () => void, options?: RequireAuthOptions): boolean => {
    // Check React state first; fall back to storage for the race where state
    // hasn't populated yet (e.g. the component rendered before the first
    // setState() from getStoredUser completed).
    const activeUser = user || getStoredUser();
    if (activeUser && activeUser.is_active) {
      // Sync React state if it was behind storage (eliminates future races)
      if (!user) setUser(activeUser);
      action();
      return true;
    }

    if (options?.mode === "signup") {
      openSignup(action, options.message);
    } else {
      openLogin(action, options?.message);
    }
    return false;
  };

  const isAuthenticated = Boolean(user?.is_active);
  const isAdmin = Boolean(user?.is_active && user?.role === "admin");

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated,
        isAdmin,
        isAuthModalOpen,
        authModalMode,
        authPromptMessage,
        openLogin,
        openSignup,
        closeAuthModal,
        login,
        register,
        verifyOtp,
        logout,
        logoutAll,
        refreshUser,
        requireAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
