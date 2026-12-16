"use client";

import React, { useState } from 'react';
import { usePathname } from 'next/navigation';
import AdminSidebar from '../components/admin/AdminSidebar';
import AdminHeader from '../components/admin/AdminHeader';

/**
 * AdminLayout — Persistent parent layout for the /admin route segment.
 * 
 * NEXT.JS INSTANT-NAVIGATION / PPR COMPLIANCE:
 * Layouts must ALWAYS render `{children}` in every branch of execution.
 * Conditional authentication guards have been moved to the page-level `<AdminGuard />`
 * component to prevent Next.js from dropping child segments during static prerendering
 * (https://nextjs.org/docs/messages/instant-unrendered-segment).
 */
export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  const isLoginPage = Boolean(pathname && pathname.startsWith("/admin/login"));

  // Admin login page — render children directly without the dashboard shell
  if (isLoginPage) {
    return <>{children}</>;
  }

  // Admin Dashboard Shell — unconditionally renders {children} inside the content container
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-slate-800 antialiased selection:bg-slate-200">
      <div className="flex flex-1 min-h-screen overflow-hidden">
        {/* Admin Sidebar */}
        <AdminSidebar
          collapsed={collapsed}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
          onToggleCollapse={() => setCollapsed(!collapsed)}
        />

        {/* Content Area */}
        <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
          <AdminHeader
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed(!collapsed)}
            onToggleMobile={() => setMobileOpen(true)}
          />

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
