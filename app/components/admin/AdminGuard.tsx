"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";

interface AdminGuardProps {
  children: React.ReactNode;
}

/**
 * Page-level authentication and authorization guard for Admin Portal routes.
 * 
 * Ensures that the parent layout (`app/admin/layout.tsx`) can always render its `{children}`
 * unconditionally (preventing the Next.js `instant-unrendered-segment` prerender drop),
 * while strictly restricting access to verified administrators at the component level.
 */
export default function AdminGuard({ children }: AdminGuardProps) {
  const { isLoading, isAuthenticated, isAdmin } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    // Once auth loading check resolves, redirect unauthorized visitors
    if (!isLoading) {
      if (!isAuthenticated || !isAdmin) {
        const redirectTarget = pathname || "/admin";
        router.replace(`/admin/login?redirect=${encodeURIComponent(redirectTarget)}`);
      }
    }
  }, [isLoading, isAuthenticated, isAdmin, pathname, router]);

  // Loading state: display spinner within the page body while verifying session
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-slate-500">
        <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs font-medium text-slate-500">Verifying administrator authorization…</p>
      </div>
    );
  }

  // Not authorized: display restricted access banner and login shortcut
  if (!isAuthenticated || !isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center bg-white rounded-2xl border border-slate-200 shadow-xs max-w-md mx-auto my-12">
        <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center mb-4 border border-rose-200">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
            />
          </svg>
        </div>
        <h2 className="text-lg font-bold text-slate-900 mb-1">Administrator Access Required</h2>
        <p className="text-xs text-slate-500 mb-6 leading-relaxed">
          This portal section requires verified administrator privileges. Please sign in with your workshop admin credentials.
        </p>
        <button
          onClick={() =>
            router.replace(`/admin/login?redirect=${encodeURIComponent(pathname || "/admin")}`)
          }
          className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-lg transition-colors cursor-pointer shadow-xs"
        >
          Sign In to Admin Portal
        </button>
      </div>
    );
  }

  // Verified administrator: render protected page content
  return <>{children}</>;
}

