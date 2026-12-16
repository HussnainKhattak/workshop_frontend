"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { XIcon, EyeIcon, EyeOffIcon } from "./Icons";
import { useAuth } from "@/app/context/AuthContext";
import { resendSignupOtp, ApiError } from "@/lib/api";

interface SignupModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: "login" | "signup";
  promptMessage?: string | null;
}

interface FormErrors {
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
  confirmPassword?: string;
  otp?: string;
  general?: string;
}

const OTP_RESEND_COOLDOWN = 60; // seconds
const OTP_LENGTH = 6;

export default function SignupModal({
  isOpen,
  onClose,
  initialMode = "login",
  promptMessage,
}: SignupModalProps) {
  const { login, register, verifyOtp } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">(initialMode);

  // ── Mode: Login (Exactly Two Fields: Email & Password) ───────────────────
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [unverifiedLoginEmail, setUnverifiedLoginEmail] = useState<string | null>(null);

  // ── Mode: Signup ─────────────────────────────────────────────────────────
  // Sub-views: "form" (5 required fields) -> "otp" (verification code)
  const [signupView, setSignupView] = useState<"form" | "otp">("form");

  // Signup fields (Five required fields)
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // OTP field
  const [otpCode, setOtpCode] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const otpInputRef = useRef<HTMLInputElement>(null);

  // Common form status
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [loginSuccess, setLoginSuccess] = useState(false);

  // ── Sync with props ───────────────────────────────────────────────────────
  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setErrors({});
      setSuccessMessage(null);
      setLoginSuccess(false);
      setIsSubmitting(false);
      setUnverifiedLoginEmail(null);
      if (initialMode === "signup") {
        setSignupView("form");
      }
    }
  }, [isOpen, initialMode]);

  // ── Cooldown timer ────────────────────────────────────────────────────────
  const startCooldown = useCallback((seconds: number = OTP_RESEND_COOLDOWN) => {
    setResendCooldown(seconds);
    if (cooldownRef.current) clearInterval(cooldownRef.current);
    cooldownRef.current = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(cooldownRef.current!);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, []);

  useEffect(() => {
    return () => {
      if (cooldownRef.current) clearInterval(cooldownRef.current);
    };
  }, []);

  // ── Focus OTP input when switching to OTP view ────────────────────────────
  useEffect(() => {
    if (signupView === "otp") {
      setTimeout(() => otpInputRef.current?.focus(), 100);
    }
  }, [signupView]);

  // ── Escape key & scroll lock ───────────────────────────────────────────────
  const handleClose = useCallback(() => {
    setErrors({});
    setSuccessMessage(null);
    setLoginSuccess(false);
    setIsSubmitting(false);
    setUnverifiedLoginEmail(null);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, handleClose]);

  const switchMode = (newMode: "login" | "signup") => {
    setMode(newMode);
    setErrors({});
    setSuccessMessage(null);
    setLoginSuccess(false);
    setUnverifiedLoginEmail(null);
    if (newMode === "signup") {
      setSignupView("form");
      setOtpCode("");
    }
  };

  // ── 1. LOGIN SUBMIT (Email and Password Only) ──────────────────────────────
  const validateLoginForm = (): boolean => {
    const newErrors: FormErrors = {};
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!loginEmail.trim()) {
      newErrors.email = "Email address is required.";
    } else if (!emailRegex.test(loginEmail.trim())) {
      newErrors.email = "Please enter a valid email address.";
    }
    if (!loginPassword) {
      newErrors.password = "Password is required.";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateLoginForm()) return;

    setIsSubmitting(true);
    setErrors({});
    setUnverifiedLoginEmail(null);

    try {
      const res = await login({
        email: loginEmail.trim(),
        password: loginPassword,
      });

      if (res.success) {
        setLoginSuccess(true);
        setTimeout(() => handleClose(), 500);
      } else {
        const errText = res.error || "Invalid email or password.";
        setErrors({ general: errText });
        if (errText.toLowerCase().includes("not verified")) {
          setUnverifiedLoginEmail(loginEmail.trim());
        }
      }
    } catch (err: unknown) {
      let msg = "Invalid email or password.";
      if (err instanceof ApiError) msg = err.message;
      else if (err instanceof Error) msg = err.message;
      setErrors({ general: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── 2. SIGNUP SUBMIT (Five Required Fields) ───────────────────────────────
  const validateSignupForm = (): boolean => {
    const newErrors: FormErrors = {};

    // 1. Full Name
    const trimmedName = fullName.trim();
    if (!trimmedName) {
      newErrors.fullName = "Full name is required.";
    } else if (trimmedName.length < 2) {
      newErrors.fullName = "Full name must be at least 2 characters.";
    } else if (trimmedName.length > 200) {
      newErrors.fullName = "Full name cannot exceed 200 characters.";
    }

    // 2. Phone: Exactly 11 digits, digits only
    const digitsOnly = phone.replace(/\D/g, "");
    if (!phone.trim()) {
      newErrors.phone = "Phone number is required.";
    } else if (phone !== digitsOnly || phone.length !== 11) {
      newErrors.phone = "Phone number must contain exactly 11 digits (e.g. 03001234567).";
    }

    // 3. Email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim()) {
      newErrors.email = "Email address is required.";
    } else if (!emailRegex.test(email.trim())) {
      newErrors.email = "Please enter a valid email address.";
    }

    // 4. Create Password
    if (!password) {
      newErrors.password = "Password is required.";
    } else if (password.length < 8) {
      newErrors.password = "Password must be at least 8 characters long.";
    } else if (password.length > 128) {
      newErrors.password = "Password cannot exceed 128 characters.";
    }

    // 5. Confirm Password
    if (!confirmPassword) {
      newErrors.confirmPassword = "Please confirm your password.";
    } else if (password !== confirmPassword) {
      newErrors.confirmPassword = "Passwords do not match.";
    }

    if (Object.keys(newErrors).length > 0) {
      const firstMsg =
        newErrors.fullName ||
        newErrors.phone ||
        newErrors.email ||
        newErrors.password ||
        newErrors.confirmPassword ||
        "Please fill in all required fields correctly.";
      newErrors.general = firstMsg;
      setErrors(newErrors);
      return false;
    }

    setErrors({});
    return true;
  };

  const handleSignupSubmit = async (e?: React.FormEvent) => {
    if (e && typeof e.preventDefault === "function") {
      e.preventDefault();
    }
    if (!validateSignupForm()) return;

    setIsSubmitting(true);
    setErrors({});

    try {
      const res = await register({
        full_name: fullName.trim(),
        phone: phone.trim(),
        email: email.trim().toLowerCase(),
        password,
        confirm_password: confirmPassword,
      });

      if (res.success) {
        setSignupView("otp");
        setOtpCode("");
        startCooldown(res.resend_after_seconds || OTP_RESEND_COOLDOWN);
      } else {
        setErrors({ general: res.error || "Registration failed. Please try again." });
      }
    } catch (err: unknown) {
      let msg = "Registration failed. Please try again.";
      if (err instanceof ApiError) msg = err.message;
      else if (err instanceof Error) msg = err.message;
      setErrors({ general: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── 3. OTP VERIFICATION SUBMIT ────────────────────────────────────────────
  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e && typeof e.preventDefault === "function") {
      e.preventDefault();
    }
    const cleanOtp = otpCode.replace(/\D/g, "");
    if (cleanOtp.length !== OTP_LENGTH) {
      setErrors({ otp: `Please enter the full ${OTP_LENGTH}-digit verification code.` });
      return;
    }

    setIsSubmitting(true);
    setErrors({});

    const targetEmail = (mode === "login" && unverifiedLoginEmail) ? unverifiedLoginEmail : email.trim().toLowerCase();

    try {
      const res = await verifyOtp({
        email: targetEmail,
        otp_code: cleanOtp,
      });

      if (res.success) {
        // Step 13 requirement:
        // Redirect customer to the login form with pre-filled email, empty password, and clear success message
        setLoginEmail(targetEmail);
        setLoginPassword("");
        setMode("login");
        setSignupView("form");
        setOtpCode("");
        setErrors({});
        setUnverifiedLoginEmail(null);
        setSuccessMessage("Email verified successfully! Please log in with your email and password.");
      } else {
        setErrors({ otp: res.error || "Verification failed. Please try again." });
      }
    } catch (err: unknown) {
      let msg = "Verification failed. Please try again.";
      if (err instanceof ApiError) msg = err.message;
      else if (err instanceof Error) msg = err.message;
      setErrors({ otp: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0) return;
    setIsSubmitting(true);
    setErrors({});
    setOtpCode("");

    const targetEmail = (mode === "login" && unverifiedLoginEmail) ? unverifiedLoginEmail : email.trim().toLowerCase();

    try {
      const res = await resendSignupOtp(targetEmail);
      startCooldown(res.resend_after_seconds || OTP_RESEND_COOLDOWN);
    } catch (err: unknown) {
      let msg = "Failed to resend code. Please try again.";
      if (err instanceof ApiError) msg = err.message;
      else if (err instanceof Error) msg = err.message;
      setErrors({ general: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      {/* Modal Card */}
      <div
        className="relative w-full max-w-[420px] max-h-[92vh] sm:max-h-[88vh] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-2.5 sm:py-3 bg-slate-900 text-white border-b border-slate-800 shrink-0">
          <div>
            <h3 id="auth-modal-title" className="font-bold text-sm sm:text-base tracking-tight">
              {mode === "login"
                ? "Welcome Back to Panjtan Pak Auto"
                : signupView === "otp"
                ? "Verify Your Email"
                : "Create an Account"}
            </h3>
            <p className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">
              {mode === "login"
                ? "Sign in to book services and manage spare parts orders"
                : signupView === "otp"
                ? `Enter the 6-digit code sent to ${email || unverifiedLoginEmail}`
                : "Join Panjtan Pak Auto to easily order parts and schedule repairs"}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <XIcon className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* Tab switch — only shown when not on OTP screen */}
        {signupView !== "otp" && (
          <div className="flex border-b border-slate-200 bg-slate-50 text-xs font-semibold shrink-0">
            <button
              type="button"
              onClick={() => switchMode("login")}
              className={`flex-1 py-2 sm:py-2.5 text-center transition-colors cursor-pointer ${
                mode === "login"
                  ? "bg-white text-blue-600 border-b-2 border-blue-600 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode("signup")}
              className={`flex-1 py-2 sm:py-2.5 text-center transition-colors cursor-pointer ${
                mode === "signup"
                  ? "bg-white text-blue-600 border-b-2 border-blue-600 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        {/* Content Body */}
        <div className="px-4 py-3 sm:px-5 sm:py-3.5 overflow-y-auto flex-1 overscroll-contain">
          {/* Prompt message banner */}
          {promptMessage && !successMessage && (
            <div className="mb-2.5 p-2.5 bg-blue-50 border border-blue-200 text-blue-800 rounded-xl text-xs flex items-center gap-2">
              <span className="font-semibold text-blue-700">Notice:</span>
              <span>{promptMessage}</span>
            </div>
          )}

          {/* General error banner */}
          {errors.general && (
            <div className="mb-2.5 p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-start gap-2">
              <svg className="w-4 h-4 text-red-500 shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
              <div className="flex-1">
                <span>{errors.general}</span>
                {unverifiedLoginEmail && (
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(unverifiedLoginEmail);
                      setSignupView("otp");
                      setMode("signup");
                      setErrors({});
                      startCooldown(60);
                    }}
                    className="mt-1 block text-blue-600 font-semibold underline hover:text-blue-800 cursor-pointer"
                  >
                    Click here to enter your verification code
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Login success state (after customer enters email & password and logs in) */}
          {loginSuccess ? (
            <div className="py-6 text-center space-y-3">
              <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto border border-emerald-200">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h4 className="text-base font-bold text-slate-900">Signed In Successfully!</h4>
              <p className="text-xs text-slate-500">Redirecting to your requested action...</p>
            </div>
          ) : mode === "login" ? (
            /* ════════════════════════════════════════════════════════════════
               1. LOGIN FORM: Exactly Two Fields (Email Address & Password)
            ════════════════════════════════════════════════════════════════ */
            <form onSubmit={handleLoginSubmit} noValidate className="space-y-3">
              {/* Email verification success notice (Step 13) */}
              {successMessage && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2">
                  <svg className="w-4 h-4 text-emerald-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="font-semibold">{successMessage}</span>
                </div>
              )}
              {/* Field 1: Email Address */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                  Email Address <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={loginEmail}
                  onChange={(e) => {
                    setLoginEmail(e.target.value);
                    if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                    if (errors.general) setErrors((prev) => ({ ...prev, general: undefined }));
                  }}
                  className={`w-full text-xs sm:text-sm border rounded-xl py-2 px-3 bg-white text-slate-900 focus:outline-none transition-colors ${
                    errors.email
                      ? "border-red-500 focus:ring-2 focus:ring-red-200"
                      : "border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  }`}
                />
                {errors.email && <p className="mt-0.5 text-[11px] text-red-600 font-medium">{errors.email}</p>}
              </div>

              {/* Field 2: Password */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                  Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showLoginPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={loginPassword}
                    onChange={(e) => {
                      setLoginPassword(e.target.value);
                      if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                      if (errors.general) setErrors((prev) => ({ ...prev, general: undefined }));
                    }}
                    className={`w-full text-xs sm:text-sm border rounded-xl py-2 pl-3 pr-9 bg-white text-slate-900 focus:outline-none transition-colors ${
                      errors.password
                        ? "border-red-500 focus:ring-2 focus:ring-red-200"
                        : "border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword(!showLoginPassword)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                    aria-label={showLoginPassword ? "Hide password" : "Show password"}
                  >
                    {showLoginPassword ? <EyeOffIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                  </button>
                </div>
                {errors.password && <p className="mt-0.5 text-[11px] text-red-600 font-medium">{errors.password}</p>}
              </div>

              {/* Sign In Button */}
              <div className="pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-98 text-white font-semibold text-xs sm:text-sm rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Signing In...</span>
                    </>
                  ) : (
                    "Sign In"
                  )}
                </button>
              </div>

              <div className="text-center pt-1">
                <p className="text-[11px] sm:text-xs text-slate-500">
                  Don't have an account yet?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("signup")}
                    className="text-blue-600 hover:underline font-semibold cursor-pointer"
                  >
                    Create an account
                  </button>
                </p>
              </div>
            </form>
          ) : signupView === "form" ? (
            /* ════════════════════════════════════════════════════════════════
               2. SIGNUP FORM: Five Required Fields
               (Full Name, Phone Number, Email Address, Password, Confirm Password)
            ════════════════════════════════════════════════════════════════ */
            <form onSubmit={handleSignupSubmit} noValidate className="space-y-2.5">
              {/* Field 1: Full Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  autoComplete="name"
                  placeholder="e.g. Asad Ali"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: undefined }));
                    if (errors.general) setErrors((prev) => ({ ...prev, general: undefined }));
                  }}
                  className={`w-full text-xs sm:text-sm border rounded-xl py-2 px-3 bg-white text-slate-900 focus:outline-none transition-colors ${
                    errors.fullName
                      ? "border-red-500 focus:ring-2 focus:ring-red-200"
                      : "border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  }`}
                />
                {errors.fullName && <p className="mt-0.5 text-[11px] text-red-600 font-medium">{errors.fullName}</p>}
              </div>

              {/* Field 2: Phone Number (Exactly 11 digits, digits only) */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                  Phone Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  autoComplete="tel"
                  maxLength={11}
                  placeholder="03001234567"
                  value={phone}
                  onChange={(e) => {
                    // Strictly allow digits only
                    const clean = e.target.value.replace(/\D/g, "").slice(0, 11);
                    setPhone(clean);
                    if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
                    if (errors.general) setErrors((prev) => ({ ...prev, general: undefined }));
                  }}
                  className={`w-full text-xs sm:text-sm border rounded-xl py-2 px-3 bg-white text-slate-900 focus:outline-none transition-colors ${
                    errors.phone
                      ? "border-red-500 focus:ring-2 focus:ring-red-200"
                      : "border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  }`}
                />
                {errors.phone && <p className="mt-0.5 text-[11px] text-red-600 font-medium">{errors.phone}</p>}
                <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-400">Must be exactly 11 digits without dashes or spaces.</p>
              </div>

              {/* Field 3: Email Address */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                  Email Address <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                    if (errors.general) setErrors((prev) => ({ ...prev, general: undefined }));
                  }}
                  className={`w-full text-xs sm:text-sm border rounded-xl py-2 px-3 bg-white text-slate-900 focus:outline-none transition-colors ${
                    errors.email
                      ? "border-red-500 focus:ring-2 focus:ring-red-200"
                      : "border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  }`}
                />
                {errors.email && <p className="mt-0.5 text-[11px] text-red-600 font-medium">{errors.email}</p>}
              </div>

              {/* Field 4: Create Password */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                  Create Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                      if (errors.general) setErrors((prev) => ({ ...prev, general: undefined }));
                    }}
                    className={`w-full text-xs sm:text-sm border rounded-xl py-2 pl-3 pr-9 bg-white text-slate-900 focus:outline-none transition-colors ${
                      errors.password
                        ? "border-red-500 focus:ring-2 focus:ring-red-200"
                        : "border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOffIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                  </button>
                </div>
                {errors.password && <p className="mt-0.5 text-[11px] text-red-600 font-medium">{errors.password}</p>}
              </div>

              {/* Field 5: Confirm Password */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                  Confirm Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (errors.confirmPassword) setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                      if (errors.general) setErrors((prev) => ({ ...prev, general: undefined }));
                    }}
                    className={`w-full text-xs sm:text-sm border rounded-xl py-2 pl-3 pr-9 bg-white text-slate-900 focus:outline-none transition-colors ${
                      errors.confirmPassword
                        ? "border-red-500 focus:ring-2 focus:ring-red-200"
                        : "border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                    aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                  >
                    {showConfirmPassword ? <EyeOffIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                  </button>
                </div>
                {errors.confirmPassword && (
                  <p className="mt-0.5 text-[11px] text-red-600 font-medium">{errors.confirmPassword}</p>
                )}
              </div>

              {/* Error banner directly above the submit button */}
              {errors.general && (
                <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-start gap-2">
                  <svg className="w-4 h-4 text-red-500 shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                  </svg>
                  <span className="font-medium">{errors.general}</span>
                </div>
              )}

              {/* Create Account Button */}
              <div className="pt-1">
                <button
                  type="submit"
                  onClick={handleSignupSubmit}
                  disabled={isSubmitting}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-98 text-white font-semibold text-xs sm:text-sm rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Creating Account & Sending Code...</span>
                    </>
                  ) : (
                    "Create Account"
                  )}
                </button>
              </div>

              <div className="text-center pt-1">
                <p className="text-[11px] sm:text-xs text-slate-500">
                  Already have an account?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className="text-blue-600 hover:underline font-semibold cursor-pointer"
                  >
                    Sign in
                  </button>
                </p>
              </div>
            </form>
          ) : (
            /* ════════════════════════════════════════════════════════════════
               3. OTP VERIFICATION SCREEN (Step 2 of Signup Workflow)
            ════════════════════════════════════════════════════════════════ */
            <form onSubmit={handleVerifyOtp} noValidate className="space-y-3">
              {/* Email announcement banner */}
              <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-xl">
                <div className="flex items-center justify-between text-xs">
                  <div className="text-slate-700">
                    Verification code sent to:{" "}
                    <strong className="text-slate-900 block sm:inline">{email || unverifiedLoginEmail}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSignupView("form");
                      setOtpCode("");
                      setErrors({});
                    }}
                    className="text-blue-600 hover:underline font-semibold text-xs ml-2 shrink-0 cursor-pointer"
                  >
                    Edit details
                  </button>
                </div>
              </div>

              {/* 6-Digit OTP Input */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                  6-Digit Verification Code <span className="text-red-500">*</span>
                </label>
                <input
                  ref={otpInputRef}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  maxLength={OTP_LENGTH}
                  value={otpCode}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, "").slice(0, OTP_LENGTH);
                    setOtpCode(val);
                    if (errors.otp) setErrors((prev) => ({ ...prev, otp: undefined }));
                  }}
                  className={`w-full text-center text-xl sm:text-2xl font-bold tracking-[0.4em] sm:tracking-[0.5em] border rounded-xl py-2 sm:py-2.5 px-3 bg-white text-slate-900 focus:outline-none transition-colors ${
                    errors.otp
                      ? "border-red-500 focus:ring-2 focus:ring-red-200"
                      : "border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  }`}
                />
                {errors.otp && <p className="mt-0.5 text-[11px] text-red-600 font-medium">{errors.otp}</p>}
                <p className="mt-1 text-[10px] sm:text-[11px] text-slate-500">
                  Enter the 6-digit code sent to your email. The code expires in 5 minutes.
                </p>
              </div>

              {/* Verify Email Button */}
              <div className="pt-1">
                <button
                  type="submit"
                  onClick={handleVerifyOtp}
                  disabled={isSubmitting || otpCode.replace(/\D/g, "").length < OTP_LENGTH}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-98 text-white font-semibold text-xs sm:text-sm rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Verifying Code...</span>
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      Verify Email
                    </>
                  )}
                </button>
              </div>

              {/* Resend OTP button with cooldown countdown */}
              <div className="text-center pt-1">
                {resendCooldown > 0 ? (
                  <p className="text-xs text-slate-500">
                    Resend code in <span className="font-semibold text-slate-700">{resendCooldown}s</span>
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={isSubmitting}
                    className="text-xs text-blue-600 hover:underline font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Resend verification code
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
