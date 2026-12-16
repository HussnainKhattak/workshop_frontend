"use client";

import React, { createContext, useContext, useState, useCallback, useEffect, ReactNode } from "react";

export type ToastType = "warning" | "error" | "success" | "info";

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextType {
  showToast: (message: string, type?: ToastType, duration?: number) => void;
  removeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextType>({
  showToast: () => {},
  removeToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

/**
 * Global helper to trigger toast from anywhere (including non-React modules).
 */
export function dispatchToast(
  message: string,
  type: ToastType = "warning",
  duration: number = 4500
) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("app-toast", {
        detail: { message, type, duration },
      })
    );
  }
}

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = "warning", duration: number = 4500) => {
      if (!message) return;
      const id = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      setToasts((prev) => [...prev, { id, message, type }]);

      if (duration > 0) {
        setTimeout(() => {
          removeToast(id);
        }, duration);
      }
    },
    [removeToast]
  );

  useEffect(() => {
    const handleCustomToast = (e: Event) => {
      const customEvent = e as CustomEvent<{ message: string; type?: ToastType; duration?: number }>;
      if (customEvent.detail && customEvent.detail.message) {
        showToast(
          customEvent.detail.message,
          customEvent.detail.type || "warning",
          customEvent.detail.duration || 4500
        );
      }
    };

    window.addEventListener("app-toast", handleCustomToast);
    return () => window.removeEventListener("app-toast", handleCustomToast);
  }, [showToast]);

  return (
    <ToastContext.Provider value={{ showToast, removeToast }}>
      {children}
      {/* Toast Notification Container */}
      <div
        className="fixed bottom-5 right-5 z-[99999] flex flex-col gap-2.5 max-w-md w-full px-4 sm:px-0 pointer-events-none"
        aria-live="polite"
      >
        {toasts.map((toast) => {
          let badgeBg = "bg-amber-50 text-amber-700 border-amber-200";
          let icon = "⚠️";
          if (toast.type === "error") {
            badgeBg = "bg-rose-50 text-rose-700 border-rose-200";
            icon = "✕";
          } else if (toast.type === "success") {
            badgeBg = "bg-emerald-50 text-emerald-700 border-emerald-200";
            icon = "✓";
          } else if (toast.type === "info") {
            badgeBg = "bg-blue-50 text-blue-700 border-blue-200";
            icon = "ℹ";
          }

          return (
            <div
              key={toast.id}
              role="alert"
              className="pointer-events-auto flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-lg sm:shadow-xl transition-all animate-in fade-in slide-in-from-bottom-3 duration-200"
            >
              <div
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${badgeBg}`}
              >
                {icon}
              </div>
              <div className="flex-1 text-sm font-medium text-slate-800 leading-snug">
                {toast.message}
              </div>
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                className="ml-2 text-slate-400 hover:text-slate-600 font-semibold text-sm transition-colors cursor-pointer"
                aria-label="Dismiss notification"
              >
                &times;
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

