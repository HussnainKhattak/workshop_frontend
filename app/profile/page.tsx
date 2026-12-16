"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";
import { addToCart as addToCartLib } from "@/lib/cart";
import { useAuth } from "@/app/context/AuthContext";
import {
  fetchMyOrders,
  fetchMyBookings,
  cancelCustomerOrder,
  changePassword,
  requestChangeEmail,
  verifyChangeEmail,
  ApiError,
  type ApiOrderResponse,
  type ApiBooking,
} from "@/lib/api";

type ProfileInfo = {
  name: string;
  email: string;
  phone: string;
};

type Address = {
  id: string;
  label: string;
  address: string;
  phone: string;
  isDefault: boolean;
};

type WishlistItem = {
  id: number | string;
  sku: string;
  name: string;
  brand: string;
  category: string;
  price: number;
  emoji?: string;
};

type OrderItem = {
  id?: number | string;
  sku?: string;
  name: string;
  brand?: string;
  category?: string;
  quantity: number;
  price: number;
};

type Order = {
  id: string;
  status: string;
  date: string;
  items: OrderItem[];
  total: number;
  payment?: string;
  customer?: {
    name: string;
    phone: string;
    email: string;
    address: string;
    city: string;
    postalCode: string;
    notes: string;
  };
};

const ORDERS_KEY = "autopro-orders";
const WISHLIST_KEY = "autopro-wishlist";

const defaultProfile = {
  name: "Customer",
  email: "customer@example.com",
  phone: "+92 300 0000000",
};

const defaultAddress = {
  id: "default-home",
  label: "Home",
  address: "House 123, Main Road, Lahore, Punjab, Pakistan",
  phone: "+92 300 0000000",
  isDefault: true,
};

const defaultWishlist: WishlistItem[] = [];

const orderSteps = [
  "Order Placed",
  "Processing",
  "Shipped",
  "Delivered",
];

/**
 * Returns the stepper index for a given display status.
 * Returns -1 for statuses handled outside the normal delivery flow
 * (Cancelled, Return Requested, unknown).
 * Returns orderSteps.length (4) when all steps should appear fully done
 * (Delivered, Completed).
 */
function getStepIndex(displayStatus: string): number {
  switch (displayStatus) {
    case "Order Placed": return 0;
    case "Confirmed": return 1;
    case "Processing": return 1;
    case "Ready for Pickup": return 2;
    case "Shipped": return 2;
    case "Delivered": return 4; // beyond array → all steps green ✓
    case "Completed": return 4; // beyond array → all steps green ✓
    default: return -1; // Cancelled, Return Requested, unknown
  }
}

/**
 * Checks if a customer is allowed to cancel the order based on business rules:
 * Allowed: Order Placed, Confirmed, Processing, Ready for Pickup
 * Disallowed: Shipped / Dispatched, Delivered, Completed, Cancelled, Return Requested
 */
function isOrderCancellable(displayStatus: string): boolean {
  switch (displayStatus) {
    case "Order Placed":
    case "Confirmed":
    case "Processing":
    case "Ready for Pickup":
      return true;
    default:
      return false;
  }
}

function formatOrderDate(dateValue: string) {
  if (!dateValue) return "Date unavailable";
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return String(dateValue);
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function normalizeAddresses(savedAddresses: unknown): Address[] {
  const validAddresses = Array.isArray(savedAddresses)
    ? savedAddresses.filter(
      (address) =>
        address &&
        typeof address.id === "string" &&
        typeof address.label === "string" &&
        typeof address.address === "string" &&
        typeof address.phone === "string"
    )
    : [];

  const savedHome = validAddresses.find(
    (address) => address.id === defaultAddress.id
  );

  return [
    { ...(savedHome || defaultAddress), isDefault: true },
    ...validAddresses
      .filter((address) => address.id !== defaultAddress.id)
      .map((address) => ({ ...address, isDefault: false })),
  ];
}

function normalizeWishlist(items: unknown): WishlistItem[] {
  if (!Array.isArray(items)) return [];
  return items.filter(
    (item) =>
      item &&
      item.sku &&
      typeof item.name === "string" &&
      typeof item.price === "number"
  );
}

function normalizeOrders(items: unknown): Order[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter(
      (order) =>
        order &&
        typeof order.id === "string" &&
        typeof order.status === "string" &&
        typeof order.total === "number" &&
        Array.isArray(order.items)
    )
    .map((order) => ({
      ...order,
      status: mapBackendStatusToDisplay(order.status),
    }));
}

function mapBackendStatusToDisplay(status: string): string {
  switch (status?.toLowerCase()) {
    case "pending":
      return "Order Placed";
    case "confirmed":
      return "Confirmed";
    case "processing":
      return "Processing";
    case "ready_for_pickup":
      return "Ready for Pickup";
    case "dispatched":
      return "Shipped";
    case "delivered":
      return "Delivered";
    case "completed":
      return "Completed";
    case "cancelled":
      return "Cancelled";
    case "return_requested":
      return "Return Requested";
    default:
      return status || "Order Placed";
  }
}

function mapApiOrderToOrder(apiOrder: ApiOrderResponse): Order {
  return {
    id: apiOrder.order_number || String(apiOrder.id),
    status: mapBackendStatusToDisplay(apiOrder.status),
    date: apiOrder.created_at,
    items: (apiOrder.items || []).map((i) => ({
      id: i.product_id ?? i.id,
      sku: i.product_sku,
      name: i.product_name,
      quantity: i.quantity,
      price: Number(i.unit_price),
    })),
    total: Number(apiOrder.total),
    payment: apiOrder.payment_method || "cod",
    customer: {
      name: apiOrder.customer_name,
      phone: apiOrder.customer_phone,
      email: apiOrder.customer_email || "",
      address: apiOrder.delivery_address || "",
      city: apiOrder.delivery_city || "",
      postalCode: apiOrder.delivery_postal_code || "",
      notes: apiOrder.customer_notes || "",
    },
  };
}

function getStatusStyle(status: string): string {
  switch (status?.toLowerCase()) {
    case "delivered":
    case "completed":
      return "bg-green-100 text-green-700 border border-green-200";
    case "shipped":
    case "dispatched":
      return "bg-blue-100 text-blue-700 border border-blue-200";
    case "processing":
    case "confirmed":
      return "bg-amber-100 text-amber-700 border border-amber-200";
    case "cancelled":
      return "bg-rose-100 text-rose-700 border border-rose-200";
    case "return_requested":
    case "return requested":
      return "bg-purple-100 text-purple-700 border border-purple-200";
    default:
      return "bg-slate-100 text-slate-700 border border-slate-200";
  }
}

function getBookingStatusBadge(status: string) {
  switch (status?.toLowerCase()) {
    case "confirmed":
      return "bg-green-100 text-green-700 border-green-200";
    case "completed":
      return "bg-emerald-100 text-emerald-700 border-emerald-200";
    case "in_progress":
      return "bg-blue-100 text-blue-700 border-blue-200";
    case "rejected":
    case "cancelled":
      return "bg-rose-100 text-rose-700 border-rose-200";
    case "pending":
    default:
      return "bg-amber-100 text-amber-700 border-amber-200";
  }
}

// ── Navigation Sections ────────────────────────────────────────────────────────
type SectionId = "personal" | "security" | "orders" | "bookings" | "addresses" | "wishlist";

const navSections: { id: SectionId; label: string }[] = [
  { id: "personal", label: "Personal Information" },
  { id: "security", label: "Account Security" },
  { id: "orders", label: "My Orders" },
  { id: "bookings", label: "My Service Bookings" },
  { id: "addresses", label: "Saved Addresses" },
  { id: "wishlist", label: "My Wishlist" },
];

// ── Inline SVG Icons ───────────────────────────────────────────────────────────
function IconUser({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
    </svg>
  );
}
function IconShield({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
    </svg>
  );
}
function IconShoppingBag({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
    </svg>
  );
}
function IconCalendar({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  );
}
function IconMapPin({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  );
}
function IconHeart({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
    </svg>
  );
}
function IconLogout({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
    </svg>
  );
}
function IconEye({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
    </svg>
  );
}
function IconEyeOff({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
    </svg>
  );
}
function IconSpinner({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
    </svg>
  );
}

function getSectionIcon(id: SectionId, className?: string) {
  switch (id) {
    case "personal": return <IconUser className={className} />;
    case "security": return <IconShield className={className} />;
    case "orders": return <IconShoppingBag className={className} />;
    case "bookings": return <IconCalendar className={className} />;
    case "addresses": return <IconMapPin className={className} />;
    case "wishlist": return <IconHeart className={className} />;
  }
}

export default function ProfilePage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading, openLogin, logout, refreshUser } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [profile, setProfile] = useState<ProfileInfo>(defaultProfile);
  const [formData, setFormData] = useState<ProfileInfo>(defaultProfile);

  // ── Dashboard Navigation ───────────────────────────────────────────────────
  const [activeSection, setActiveSection] = useState<SectionId>("personal");

  // ── Password Change State ──────────────────────────────────────────────────
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // ── Email Change State ─────────────────────────────────────────────────────
  const [newEmail, setNewEmail] = useState("");
  const [emailOtpCode, setEmailOtpCode] = useState("");
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [isRequestingEmailOtp, setIsRequestingEmailOtp] = useState(false);
  const [isVerifyingEmailOtp, setIsVerifyingEmailOtp] = useState(false);
  const [emailResendCooldown, setEmailResendCooldown] = useState(0);
  const [emailFeedback, setEmailFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [addresses, setAddresses] = useState<Address[]>([defaultAddress]);
  const [isAddingAddress, setIsAddingAddress] = useState(false);
  const [addressForm, setAddressForm] = useState<{
    label: string;
    address: string;
    phone: string;
  }>({
    label: "Home",
    address: "",
    phone: "",
  });

  const [wishlist, setWishlist] = useState<WishlistItem[]>(defaultWishlist);
  const [orders, setOrders] = useState<Order[]>([]);
  const [bookings, setBookings] = useState<ApiBooking[]>([]);
  const [bookingsLoaded, setBookingsLoaded] = useState(false);
  const [storageLoaded, setStorageLoaded] = useState(false);
  const [wishlistMessage, setWishlistMessage] = useState("");
  const [profileError, setProfileError] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [isTrackingLoading, setIsTrackingLoading] = useState(false);

  // Customer Cancellation State
  const [orderToCancel, setOrderToCancel] = useState<Order | null>(null);
  const [isCancellingOrder, setIsCancellingOrder] = useState(false);
  const [isOrdersRefreshing, setIsOrdersRefreshing] = useState(false);
  const [orderActionMessage, setOrderActionMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Logout Confirmation Modal State
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleConfirmLogout = async () => {
    try {
      setIsLoggingOut(true);
      await logout();
      setShowLogoutConfirm(false);
      setProfile(defaultProfile);
      setFormData(defaultProfile);
      setOrders([]);
      setBookings([]);
      try {
        localStorage.removeItem("autopro-profile");
        localStorage.removeItem(ORDERS_KEY);
      } catch {
        /* ignore */
      }
      window.location.href = "/";
    } catch (err) {
      console.error("Logout error:", err);
      window.location.href = "/";
    } finally {
      setIsLoggingOut(false);
    }
  };

  // Countdown timer for email OTP resend
  useEffect(() => {
    if (emailResendCooldown <= 0) return;
    const interval = setInterval(() => {
      setEmailResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [emailResendCooldown]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);

    if (!currentPassword || !newPassword || !confirmNewPassword) {
      setPasswordFeedback({
        type: "error",
        text: "All password fields are required.",
      });
      return;
    }

    if (newPassword.length < 8) {
      setPasswordFeedback({
        type: "error",
        text: "New password must be at least 8 characters long.",
      });
      return;
    }

    if (!/[A-Za-z]/.test(newPassword) || !/[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(newPassword)) {
      setPasswordFeedback({
        type: "error",
        text: "New password must contain at least one letter and at least one number or special character.",
      });
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setPasswordFeedback({
        type: "error",
        text: "New password and confirmation password do not match.",
      });
      return;
    }

    if (newPassword === currentPassword) {
      setPasswordFeedback({
        type: "error",
        text: "New password cannot be the same as your current password.",
      });
      return;
    }

    try {
      setIsChangingPassword(true);
      const res = await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_new_password: confirmNewPassword,
      });

      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);

      setPasswordFeedback({
        type: "success",
        text: res.message || "Password updated successfully. Your session remains active.",
      });
    } catch (err: any) {
      setPasswordFeedback({
        type: "error",
        text: err?.message || "Failed to change password. Please verify your current password.",
      });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleRequestEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailFeedback(null);

    const trimmed = newEmail.trim().toLowerCase();
    if (!trimmed) {
      setEmailFeedback({
        type: "error",
        text: "Please enter a new email address.",
      });
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) {
      setEmailFeedback({
        type: "error",
        text: "Please enter a valid email address.",
      });
      return;
    }

    if (user && trimmed === user.email.toLowerCase()) {
      setEmailFeedback({
        type: "error",
        text: "The new email address cannot be the same as your current email.",
      });
      return;
    }

    try {
      setIsRequestingEmailOtp(true);
      const res = await requestChangeEmail({ new_email: trimmed });
      setPendingEmail(trimmed);
      setEmailOtpCode("");
      setEmailResendCooldown(res.resend_cooldown_seconds || res.resend_after_seconds || 60);
      setEmailFeedback({
        type: "success",
        text: res.message || `Verification code sent to ${trimmed}. Please enter the 6-digit code.`,
      });
    } catch (err: any) {
      setEmailFeedback({
        type: "error",
        text: err?.message || "Failed to send verification code. Please try again.",
      });
    } finally {
      setIsRequestingEmailOtp(false);
    }
  };

  const handleResendEmailOtp = async () => {
    if (emailResendCooldown > 0 || !pendingEmail) return;
    setEmailFeedback(null);

    try {
      setIsRequestingEmailOtp(true);
      const res = await requestChangeEmail({ new_email: pendingEmail });
      setEmailResendCooldown(res.resend_cooldown_seconds || res.resend_after_seconds || 60);
      setEmailFeedback({
        type: "success",
        text: res.message || `A new verification code was sent to ${pendingEmail}.`,
      });
    } catch (err: any) {
      setEmailFeedback({
        type: "error",
        text: err?.message || "Failed to resend verification code. Please try again.",
      });
    } finally {
      setIsRequestingEmailOtp(false);
    }
  };

  const handleVerifyEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailFeedback(null);

    const trimmedOtp = emailOtpCode.trim();
    if (trimmedOtp.length !== 6) {
      setEmailFeedback({
        type: "error",
        text: "Please enter the complete 6-digit verification code.",
      });
      return;
    }

    if (!pendingEmail) {
      setEmailFeedback({
        type: "error",
        text: "No pending email change request found. Please start over.",
      });
      return;
    }

    try {
      setIsVerifyingEmailOtp(true);
      const res = await verifyChangeEmail({
        new_email: pendingEmail,
        otp_code: trimmedOtp,
      });

      // Update auth context without full page reload
      if (refreshUser) {
        await refreshUser();
      }

      const updatedEmail = res.email || pendingEmail;
      setPendingEmail(null);
      setNewEmail("");
      setEmailOtpCode("");
      setEmailResendCooldown(0);

      setEmailFeedback({
        type: "success",
        text: `Email address successfully updated to ${updatedEmail}.`,
      });
    } catch (err: any) {
      setEmailFeedback({
        type: "error",
        text: err?.message || "Invalid or expired verification code. Please try again.",
      });
    } finally {
      setIsVerifyingEmailOtp(false);
    }
  };

  const handleCancelEmailChange = () => {
    setPendingEmail(null);
    setEmailOtpCode("");
    setEmailFeedback(null);
    setEmailResendCooldown(0);
  };

  useEffect(() => {
    if (user) {
      const liveProfile: ProfileInfo = {
        name: user.full_name || "Customer",
        email: user.email || "",
        phone: user.phone || "+92 300 0000000",
      };
      setProfile(liveProfile);
      setFormData(liveProfile);
    }
  }, [user]);

  useEffect(() => {
    try {
      const savedAddresses = localStorage.getItem("autopro-addresses");
      const savedWishlist = localStorage.getItem(WISHLIST_KEY);
      const savedOrders = localStorage.getItem(ORDERS_KEY);

      let parsedAddresses = [defaultAddress];
      if (savedAddresses) {
        try {
          parsedAddresses = JSON.parse(savedAddresses);
        } catch {
          parsedAddresses = [defaultAddress];
        }
      }
      const normalizedAddresses = normalizeAddresses(parsedAddresses);
      setAddresses(normalizedAddresses);
      localStorage.setItem("autopro-addresses", JSON.stringify(normalizedAddresses));

      let parsedWishlist = defaultWishlist;
      if (savedWishlist !== null) {
        try {
          parsedWishlist = JSON.parse(savedWishlist);
        } catch {
          parsedWishlist = defaultWishlist;
        }
      }
      const normalizedWishlist = normalizeWishlist(parsedWishlist);
      setWishlist(normalizedWishlist);

      let parsedOrders = [];
      if (savedOrders) {
        try {
          parsedOrders = JSON.parse(savedOrders);
        } catch {
          parsedOrders = [];
        }
      }
      setOrders(normalizeOrders(parsedOrders));
    } catch (error) {
      console.error("Could not load saved information:", error);
    } finally {
      setStorageLoaded(true);
    }
  }, []);

  // Fetch verified customer orders directly from FastAPI backend database
  useEffect(() => {
    if (!isAuthenticated) return;
    let isMounted = true;
    fetchMyOrders()
      .then((backendOrders) => {
        if (isMounted && Array.isArray(backendOrders)) {
          const mapped = backendOrders.map(mapApiOrderToOrder);
          setOrders(mapped);
          try {
            localStorage.setItem(ORDERS_KEY, JSON.stringify(mapped));
          } catch {
            /* ignore */
          }
        }
      })
      .catch((err) => {
        console.warn("[Profile] Could not fetch real-time orders from API:", err);
      });
    return () => {
      isMounted = false;
    };
  }, [isAuthenticated]);

  // Fetch verified customer service bookings directly from FastAPI backend database
  useEffect(() => {
    if (!isAuthenticated) return;
    let isMounted = true;
    fetchMyBookings()
      .then((backendBookings) => {
        if (isMounted && Array.isArray(backendBookings)) {
          setBookings(backendBookings);
        }
      })
      .catch((err) => {
        console.warn("[Profile] Could not fetch real-time bookings from API:", err);
      })
      .finally(() => {
        if (isMounted) setBookingsLoaded(true);
      });
    return () => {
      isMounted = false;
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!selectedOrder) return;

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSelectedOrder(null);
      }
    }

    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, [selectedOrder]);

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const { name, value } = event.target;
    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileError(null);
    const cleanPhone = formData.phone.replace(/\D/g, "");
    if (cleanPhone.length !== 11) {
      setProfileError("Phone number must contain exactly 11 digits.");
      return;
    }
    try {
      localStorage.setItem("autopro-profile", JSON.stringify({ ...formData, phone: cleanPhone }));
      setProfile({ ...formData, phone: cleanPhone });
      setIsEditing(false);
    } catch (error) {
      console.error("Could not save profile:", error);
      setProfileError("Your profile could not be saved. Please try again.");
    }
  }

  function handleCancel() {
    setFormData(profile);
    setIsEditing(false);
  }

  function handleAddressChange(
    event: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >
  ) {
    const { name, value } = event.target;
    setAddressForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function handleAddAddress(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanAddressPhone = addressForm.phone.replace(/\D/g, "");
    if (!addressForm.address.trim()) {
      setProfileError("Please fill in the street address.");
      return;
    }
    if (cleanAddressPhone.length !== 11) {
      setProfileError("Phone number must contain exactly 11 digits.");
      return;
    }

    const newAddress: Address = {
      id: `address-${Date.now()}`,
      label: addressForm.label,
      address: addressForm.address.trim(),
      phone: cleanAddressPhone,
      isDefault: false,
    };

    const updatedAddresses = [...addresses, newAddress];
    try {
      localStorage.setItem(
        "autopro-addresses",
        JSON.stringify(updatedAddresses)
      );
      setAddresses(updatedAddresses);
      setAddressForm({
        label: "Home",
        address: "",
        phone: "",
      });
      setIsAddingAddress(false);
    } catch (error) {
      console.error("Could not save address:", error);
      setProfileError("Your address could not be saved. Please try again.");
    }
  }

  function handleCancelAddress() {
    setAddressForm({
      label: "Home",
      address: "",
      phone: "",
    });
    setIsAddingAddress(false);
  }

  function handleRemoveAddress(id: string) {
    if (id === defaultAddress.id) {
      setProfileError("The default Home address cannot be removed.");
      return;
    }
    if (!addresses.some((address) => address.id === id)) return;
    if (!window.confirm("Are you sure you want to remove this address?")) return;

    const updatedAddresses = normalizeAddresses(
      addresses.filter((address) => address.id !== id)
    );
    try {
      localStorage.setItem(
        "autopro-addresses",
        JSON.stringify(updatedAddresses)
      );
      setAddresses(updatedAddresses);
    } catch (error) {
      console.error("Could not remove address:", error);
      setProfileError("The address could not be removed. Please try again.");
    }
  }

  function handleRemoveWishlistItem(sku: string) {
    const updatedWishlist = wishlist.filter((item) => item.sku !== sku);
    try {
      localStorage.setItem(WISHLIST_KEY, JSON.stringify(updatedWishlist));
      setWishlist(updatedWishlist);
      setWishlistMessage("Item removed from your wishlist.");
    } catch (error) {
      console.error("Could not update wishlist:", error);
      setProfileError("Your wishlist could not be updated. Please try again.");
    }
  }

  function handleAddToCart(item: WishlistItem) {
    try {
      addToCartLib({
        id: item.id,
        sku: item.sku,
        name: item.name,
        brand: item.brand,
        category: item.category,
        price: item.price,
        qty: 1,
      });
      setWishlistMessage(`${item.name} added to your cart.`);
    } catch (error) {
      console.error("Could not add item to cart:", error);
      setProfileError("Could not add item to cart. Please try again.");
    }
  }

  function handleOpenOrder(order: Order) {
    setSelectedOrder(order);
    if (!isAuthenticated) return;
    setIsTrackingLoading(true);
    fetchMyOrders()
      .then((backendOrders) => {
        if (!Array.isArray(backendOrders)) return;
        const fresh = backendOrders.find(
          (o) => (o.order_number || String(o.id)) === order.id
        );
        if (fresh) {
          const mapped = mapApiOrderToOrder(fresh);
          setSelectedOrder(mapped);
          setOrders((prev) =>
            prev.map((o) => (o.id === mapped.id ? mapped : o))
          );
        }
      })
      .catch((err) => {
        console.warn("[Profile] Could not refresh order status:", err);
      })
      .finally(() => {
        setIsTrackingLoading(false);
      });
  }

  function handleCloseOrder() {
    setSelectedOrder(null);
  }

  const refreshOrders = async () => {
    if (!isAuthenticated || isOrdersRefreshing) return;
    setIsOrdersRefreshing(true);
    try {
      const freshOrders = await fetchMyOrders();
      if (Array.isArray(freshOrders)) {
        const mapped = freshOrders.map(mapApiOrderToOrder);
        setOrders(mapped);
        try {
          localStorage.setItem(ORDERS_KEY, JSON.stringify(mapped));
        } catch {
          /* ignore */
        }
      }
    } catch (err) {
      console.warn("[Profile] Could not refresh orders:", err);
    } finally {
      setIsOrdersRefreshing(false);
    }
  };

  function handleRequestCancel(order: Order) {
    setOrderActionMessage(null);
    setOrderToCancel(order);
  }

  async function handleConfirmCancelOrder() {
    if (!orderToCancel) return;
    setIsCancellingOrder(true);
    setOrderActionMessage(null);
    try {
      const updated = await cancelCustomerOrder(orderToCancel.id);
      const mapped = mapApiOrderToOrder(updated);

      // Immediately update orders state
      setOrders((prev) =>
        prev.map((o) => (o.id === mapped.id ? mapped : o))
      );

      // If tracking modal is viewing this order, update it too
      if (selectedOrder && selectedOrder.id === mapped.id) {
        setSelectedOrder(mapped);
      }

      // Update localStorage cache
      try {
        const savedOrders = localStorage.getItem(ORDERS_KEY);
        if (savedOrders) {
          const parsed = JSON.parse(savedOrders);
          if (Array.isArray(parsed)) {
            const updatedCache = parsed.map((o: any) =>
              (o.id === mapped.id || o.order_number === mapped.id)
                ? { ...o, status: mapped.status }
                : o
            );
            localStorage.setItem(ORDERS_KEY, JSON.stringify(updatedCache));
          }
        }
      } catch {
        /* ignore */
      }

      setOrderActionMessage({
        type: "success",
        text: `Order #${orderToCancel.id} has been cancelled successfully.`,
      });
      setOrderToCancel(null);
    } catch (err) {
      console.error("[Profile] Cancellation failed:", err);
      const msg = err instanceof ApiError ? err.message : "Could not cancel order. Please try again.";
      setOrderActionMessage({
        type: "error",
        text: msg,
      });
      // Synchronize with server in case status changed (e.g. dispatched by admin)
      refreshOrders();
    } finally {
      setIsCancellingOrder(false);
    }
  }

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  };

  // ── Loading / Auth Guards ──────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans">
        <Navbar />
        <main className="flex-1 w-full flex items-center justify-center px-4 py-16">
          <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500 shadow-xs">
            Loading your profile...
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans">
        <Navbar />
        <main className="flex-1 w-full flex items-center justify-center px-4 py-16">
          <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-lg">
            <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-4 border border-blue-200">
              <IconUser className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">Sign In to View Your Profile</h1>
            <p className="mt-2 text-sm text-slate-500">
              Please sign in to view your profile details, order history, and saved addresses.
            </p>
            <button
              onClick={() => openLogin(undefined, "Please sign in to view your profile and orders")}
              className="mt-6 w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded-xl shadow-md transition-all cursor-pointer"
            >
              Sign In to Your Account
            </button>
            <div className="mt-4">
              <Link href="/" className="text-xs text-slate-500 hover:underline">
                &larr; Return to Homepage
              </Link>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // ── Initials for Avatar ────────────────────────────────────────────────────
  const initials = profile.name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  // ── Section badge counts ───────────────────────────────────────────────────
  const sectionBadge: Partial<Record<SectionId, number>> = {
    orders: orders.length,
    bookings: bookings.length,
    wishlist: wishlist.length,
    addresses: addresses.length,
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans selection:bg-blue-600 selection:text-white">
      <Navbar />

      <main className="flex-1 w-full">
        {/* ── Back Navigation ───────────────────────────────────────────── */}
        <div className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-3 sm:px-6 py-2.5 sm:py-3">
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
              title="Go back"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              <span>Back</span>
            </button>
          </div>
        </div>

        {/* ── Global error banner ───────────────────────────────────────── */}
        {profileError && (
          <div className="border-b border-rose-200 bg-rose-50">
            <div className="mx-auto max-w-7xl px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-rose-800">
              <span>{profileError}</span>
              <button
                type="button"
                onClick={() => setProfileError(null)}
                className="shrink-0 text-xs font-semibold text-rose-700 underline hover:text-rose-900 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* ── Unified Dashboard Layout: Seamless Integrated Left Sidebar + Right Content Area ── */}
        <div className="mx-auto max-w-7xl px-3 sm:px-6 py-4 sm:py-6 lg:py-8">
          <div className="rounded-xl sm:rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden flex flex-row items-stretch">

            {/* ══════════════════════════════════════════════════════════════════
                LEFT: INTEGRATED VERTICAL NAVIGATION SIDEBAR
                (Directly attached to the left border of the dashboard container)
            ══════════════════════════════════════════════════════════════════ */}
            <aside className="w-36 sm:w-52 md:w-60 lg:w-64 xl:w-64 shrink-0 border-r border-slate-200 bg-slate-50/60 flex flex-col">
              {/* User info at top of sidebar */}
              <div className="p-3.5 sm:p-5 lg:p-6 border-b border-slate-200 text-center bg-white/40">
                <div className="w-10 h-10 sm:w-14 sm:h-14 lg:w-16 lg:h-16 rounded-full bg-blue-600 text-white flex items-center justify-center text-sm sm:text-lg lg:text-xl font-bold mx-auto mb-2 sm:mb-3 ring-2 sm:ring-4 ring-blue-100 shrink-0">
                  {initials}
                </div>
                <p className="font-semibold text-slate-900 text-xs sm:text-sm lg:text-base truncate">{profile.name}</p>
                <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5 truncate hidden sm:block">{profile.email}</p>
              </div>

              {/* Vertical Navigation Links */}
              <nav className="py-2 divide-y divide-slate-100/60">
                {navSections.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setActiveSection(sec.id)}
                    className={`w-full flex items-center gap-2 sm:gap-3 px-2.5 sm:px-4 lg:px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-medium transition-colors cursor-pointer text-left ${activeSection === sec.id
                        ? "bg-blue-50 text-blue-700 border-l-4 border-l-blue-600 pl-2 sm:pl-3 lg:pl-4 font-semibold"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 border-l-4 border-l-transparent pl-2 sm:pl-3 lg:pl-4"
                      }`}
                  >
                    {getSectionIcon(sec.id, "w-4 h-4 shrink-0")}
                    <span className="flex-1 leading-snug break-words">{sec.label}</span>
                    {sectionBadge[sec.id] !== undefined && sectionBadge[sec.id]! > 0 && (
                      <span className={`rounded-full px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-bold leading-none ${activeSection === sec.id
                          ? "bg-blue-100 text-blue-700"
                          : "bg-slate-200/80 text-slate-600"
                        }`}>
                        {sectionBadge[sec.id]}
                      </span>
                    )}
                  </button>
                ))}
              </nav>
            </aside>

            {/* ══════════════════════════════════════════════════════════════════
                RIGHT: MAIN CONTENT AREA
            ══════════════════════════════════════════════════════════════════ */}
            <div className="flex-1 min-w-0 bg-white">

              {/* ── SECTION: Personal Information ──────────────────────────── */}
              {activeSection === "personal" && (
                <section>
                  <div className="px-4 sm:px-6 lg:px-8 py-3.5 sm:py-4.5 border-b border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 sm:gap-2.5">
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <IconUser className="w-4 h-4" />
                      </div>
                      <h2 className="text-sm sm:text-base font-semibold text-slate-900">Personal Information</h2>
                    </div>
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => { setFormData(profile); setIsEditing(true); }}
                        className="cursor-pointer text-xs sm:text-sm font-medium text-blue-600 hover:text-blue-700 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg hover:bg-blue-50 transition-colors"
                      >
                        Edit
                      </button>
                    )}
                  </div>

                  <div className="p-4 sm:p-6 lg:p-8">
                    {!isEditing ? (
                      <>
                        {/* Avatar + name row */}
                        <div className="flex items-center gap-3 sm:gap-4 mb-4 sm:mb-6 pb-4 sm:pb-6 border-b border-slate-100">
                          <div className="w-12 h-12 sm:w-14 sm:h-14 lg:w-16 lg:h-16 rounded-full bg-blue-600 text-white flex items-center justify-center text-base sm:text-lg lg:text-xl font-bold ring-2 sm:ring-4 ring-blue-50 shrink-0">
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 text-base sm:text-lg truncate">{profile.name}</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-5">
                          <div>
                            <p className="text-[11px] sm:text-xs font-medium text-slate-500 uppercase tracking-wide">Full Name</p>
                            <p className="mt-0.5 sm:mt-1 font-medium text-sm sm:text-base text-slate-900">{profile.name}</p>
                          </div>
                          <div>
                            <p className="text-[11px] sm:text-xs font-medium text-slate-500 uppercase tracking-wide">Email Address</p>
                            <p className="mt-0.5 sm:mt-1 font-medium text-sm sm:text-base text-slate-900 break-all">{profile.email}</p>
                          </div>
                          <div>
                            <p className="text-[11px] sm:text-xs font-medium text-slate-500 uppercase tracking-wide">Phone Number</p>
                            <p className="mt-0.5 sm:mt-1 font-medium text-sm sm:text-base text-slate-900">{profile.phone}</p>
                          </div>
                        </div>
                      </>
                    ) : (
                      <form onSubmit={handleSave} className="space-y-3 sm:space-y-4 max-w-md">
                        <div>
                          <label htmlFor="name" className="mb-1 block text-xs sm:text-sm font-medium text-slate-700">
                            Full Name
                          </label>
                          <input
                            id="name"
                            name="name"
                            type="text"
                            value={formData.name}
                            onChange={handleChange}
                            required
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                          />
                        </div>

                        <div>
                          <label htmlFor="email" className="mb-1 block text-xs sm:text-sm font-medium text-slate-700">
                            Email Address
                          </label>
                          <input
                            id="email"
                            name="email"
                            type="email"
                            value={formData.email}
                            readOnly
                            disabled
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:text-sm text-slate-500 cursor-not-allowed"
                          />
                          <p className="mt-1 text-[11px] text-slate-400">
                            To change your email address, use the Account Security section.
                          </p>
                        </div>

                        <div>
                          <label htmlFor="phone" className="mb-1 block text-xs sm:text-sm font-medium text-slate-700">
                            Phone Number
                          </label>
                          <input
                            id="phone"
                            name="phone"
                            type="tel"
                            maxLength={11}
                            value={formData.phone}
                            onChange={(e) => {
                              const clean = e.target.value.replace(/\D/g, "").slice(0, 11);
                              handleChange({ ...e, target: { ...e.target, name: "phone", value: clean } } as React.ChangeEvent<HTMLInputElement>);
                            }}
                            required
                            placeholder="03001234567"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                          />
                        </div>

                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="submit"
                            className="cursor-pointer rounded-lg bg-blue-600 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-blue-700 transition-colors"
                          >
                            Save Changes
                          </button>
                          <button
                            type="button"
                            onClick={handleCancel}
                            className="cursor-pointer rounded-lg border border-slate-200 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium hover:bg-slate-50 transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </section>
              )}

              {/* ── SECTION: Account Security ──────────────────────────────── */}
              {activeSection === "security" && (
                <div className="p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6">
                  {/* Change Password Card */}
                  <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                    <div className="px-3.5 sm:px-5 lg:px-6 py-3 sm:py-3.5 lg:py-4 border-b border-slate-100 flex items-center gap-2 sm:gap-2.5">
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <IconShield className="w-4 h-4" />
                      </div>
                      <div>
                        <h2 className="text-sm sm:text-base font-semibold text-slate-900">Change Password</h2>
                        <p className="text-[11px] sm:text-xs text-slate-500 hidden sm:block">Requires your current password for security.</p>
                      </div>
                    </div>

                    <div className="p-3.5 sm:p-5 lg:p-6">
                      {passwordFeedback && (
                        <div
                          className={`mb-4 rounded-lg p-3 text-xs font-medium flex items-start justify-between gap-2 ${passwordFeedback.type === "success"
                              ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border border-rose-200 bg-rose-50 text-rose-800"
                            }`}
                        >
                          <span>{passwordFeedback.text}</span>
                          <button
                            type="button"
                            onClick={() => setPasswordFeedback(null)}
                            className="text-slate-400 hover:text-slate-600 cursor-pointer ml-1 shrink-0"
                          >
                            &times;
                          </button>
                        </div>
                      )}

                      <form onSubmit={handleChangePassword} className="space-y-3 sm:space-y-4 max-w-md">
                        {/* Current Password */}
                        <div>
                          <label htmlFor="current-password" className="mb-1 block text-xs sm:text-sm font-medium text-slate-700">
                            Current Password
                          </label>
                          <div className="relative">
                            <input
                              id="current-password"
                              type={showCurrentPassword ? "text" : "password"}
                              value={currentPassword}
                              onChange={(e) => setCurrentPassword(e.target.value)}
                              required
                              disabled={isChangingPassword}
                              placeholder="••••••••"
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-10 text-xs sm:text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-500"
                            />
                            <button
                              type="button"
                              onClick={() => setShowCurrentPassword((prev) => !prev)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              {showCurrentPassword ? <IconEyeOff className="w-4 h-4" /> : <IconEye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        {/* New Password */}
                        <div>
                          <label htmlFor="new-password" className="mb-1 block text-xs sm:text-sm font-medium text-slate-700">
                            New Password
                          </label>
                          <div className="relative">
                            <input
                              id="new-password"
                              type={showNewPassword ? "text" : "password"}
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              required
                              disabled={isChangingPassword}
                              placeholder="••••••••"
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-10 text-xs sm:text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-500"
                            />
                            <button
                              type="button"
                              onClick={() => setShowNewPassword((prev) => !prev)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              {showNewPassword ? <IconEyeOff className="w-4 h-4" /> : <IconEye className="w-4 h-4" />}
                            </button>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-400">
                            Must be at least 8 characters with letters and numbers or symbols.
                          </p>
                        </div>

                        {/* Confirm New Password */}
                        <div>
                          <label htmlFor="confirm-new-password" className="mb-1 block text-xs sm:text-sm font-medium text-slate-700">
                            Confirm New Password
                          </label>
                          <div className="relative">
                            <input
                              id="confirm-new-password"
                              type={showConfirmPassword ? "text" : "password"}
                              value={confirmNewPassword}
                              onChange={(e) => setConfirmNewPassword(e.target.value)}
                              required
                              disabled={isChangingPassword}
                              placeholder="••••••••"
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-10 text-xs sm:text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-500"
                            />
                            <button
                              type="button"
                              onClick={() => setShowConfirmPassword((prev) => !prev)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              {showConfirmPassword ? <IconEyeOff className="w-4 h-4" /> : <IconEye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={isChangingPassword || !currentPassword || !newPassword || !confirmNewPassword}
                          className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {isChangingPassword ? (
                            <>
                              <IconSpinner className="w-4 h-4 animate-spin text-white" />
                              <span>Updating Password...</span>
                            </>
                          ) : (
                            <span>Update Password</span>
                          )}
                        </button>
                      </form>
                    </div>
                  </section>

                  {/* Change Email Card */}
                  <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                    <div className="px-3.5 sm:px-5 lg:px-6 py-3 sm:py-3.5 lg:py-4 border-b border-slate-100 flex items-center gap-2 sm:gap-2.5">
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                        </svg>
                      </div>
                      <div>
                        <h2 className="text-sm sm:text-base font-semibold text-slate-900">Change Email Address</h2>
                        <p className="text-[11px] sm:text-xs text-slate-500 hidden sm:block">Requires OTP verification sent to your new email.</p>
                      </div>
                    </div>

                    <div className="p-3.5 sm:p-5 lg:p-6 max-w-md">
                      {emailFeedback && (
                        <div
                          className={`mb-4 rounded-lg p-3 text-xs font-medium flex items-start justify-between gap-2 ${emailFeedback.type === "success"
                              ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border border-rose-200 bg-rose-50 text-rose-800"
                            }`}
                        >
                          <span>{emailFeedback.text}</span>
                          <button
                            type="button"
                            onClick={() => setEmailFeedback(null)}
                            className="text-slate-400 hover:text-slate-600 cursor-pointer ml-1 shrink-0"
                          >
                            &times;
                          </button>
                        </div>
                      )}

                      <div className="space-y-3 sm:space-y-4">
                        {/* Current email (read-only) */}
                        <div>
                          <label className="mb-1 block text-xs sm:text-sm font-medium text-slate-700">
                            Current Registered Email
                          </label>
                          <input
                            type="text"
                            readOnly
                            disabled
                            value={user?.email || profile.email}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:text-sm text-slate-600 cursor-not-allowed"
                          />
                        </div>

                        {!pendingEmail ? (
                          /* Step A: Request OTP */
                          <form onSubmit={handleRequestEmailOtp} className="space-y-3 sm:space-y-4">
                            <div>
                              <label htmlFor="new-email" className="mb-1 block text-xs sm:text-sm font-medium text-slate-700">
                                New Email Address
                              </label>
                              <input
                                id="new-email"
                                type="email"
                                value={newEmail}
                                onChange={(e) => setNewEmail(e.target.value)}
                                required
                                disabled={isRequestingEmailOtp}
                                placeholder="name@example.com"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-500"
                              />
                              <p className="mt-1 text-[11px] text-slate-400">
                                We will send a 6-digit verification code to confirm this email.
                              </p>
                            </div>

                            <button
                              type="submit"
                              disabled={isRequestingEmailOtp || !newEmail.trim()}
                              className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            >
                              {isRequestingEmailOtp ? (
                                <>
                                  <IconSpinner className="w-4 h-4 animate-spin text-white" />
                                  <span>Sending Verification Code...</span>
                                </>
                              ) : (
                                <span>Send Verification Code</span>
                              )}
                            </button>
                          </form>
                        ) : (
                          /* Step B: Enter OTP */
                          <form onSubmit={handleVerifyEmailOtp} className="space-y-3 sm:space-y-4">
                            <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-2.5 sm:p-3 text-xs text-blue-900">
                              <div className="font-semibold mb-0.5">Verification Code Sent</div>
                              <div>
                                Enter the 6-digit code sent to <span className="font-semibold text-blue-950">{pendingEmail}</span>. The code expires in 5 minutes (max 5 attempts).
                              </div>
                            </div>

                            <div>
                              <label htmlFor="email-otp-code" className="mb-1 block text-xs sm:text-sm font-medium text-slate-700">
                                6-Digit Verification Code
                              </label>
                              <input
                                id="email-otp-code"
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                maxLength={6}
                                value={emailOtpCode}
                                onChange={(e) => {
                                  const val = e.target.value.replace(/\D/g, "").slice(0, 6);
                                  setEmailOtpCode(val);
                                }}
                                required
                                disabled={isVerifyingEmailOtp}
                                placeholder="123456"
                                className="w-full text-center font-mono tracking-widest text-base sm:text-lg font-bold rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
                              />
                            </div>

                            <div className="flex flex-col gap-2">
                              <button
                                type="submit"
                                disabled={isVerifyingEmailOtp || emailOtpCode.trim().length !== 6}
                                className="w-full flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                              >
                                {isVerifyingEmailOtp ? (
                                  <>
                                    <IconSpinner className="w-4 h-4 animate-spin text-white" />
                                    <span>Verifying Code...</span>
                                  </>
                                ) : (
                                  <span>Verify &amp; Update Email</span>
                                )}
                              </button>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={handleResendEmailOtp}
                                  disabled={emailResendCooldown > 0 || isRequestingEmailOtp}
                                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                >
                                  {emailResendCooldown > 0
                                    ? `Resend in ${emailResendCooldown}s`
                                    : isRequestingEmailOtp
                                      ? "Sending..."
                                      : "Resend Code"}
                                </button>
                                <button
                                  type="button"
                                  onClick={handleCancelEmailChange}
                                  disabled={isVerifyingEmailOtp}
                                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          </form>
                        )}
                      </div>
                    </div>
                  </section>

                  {/* Session Card */}
                  <section className="rounded-xl border border-slate-200 bg-white shadow-xs p-4 sm:p-6">
                    <p className="text-xs sm:text-sm text-slate-600 mb-3 sm:mb-4">
                      You are signed in as <span className="font-semibold text-slate-900">{user?.email || profile.email}</span>. Click below to securely sign out of your account on this device.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowLogoutConfirm(true)}
                      className="flex items-center gap-2 py-2 sm:py-2.5 px-4 sm:px-5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-semibold text-xs sm:text-sm rounded-lg transition-colors cursor-pointer"
                    >
                      <IconLogout className="w-4 h-4" />
                      Sign Out
                    </button>
                  </section>
                </div>
              )}

              {/* ── SECTION: My Orders ─────────────────────────────────────── */}
              {activeSection === "orders" && (
                <section>
                  <div className="px-4 sm:px-6 lg:px-8 py-3.5 sm:py-4.5 border-b border-slate-100 flex items-center justify-between gap-2 sm:gap-3">
                    <div className="flex items-center gap-2 sm:gap-2.5">
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <IconShoppingBag className="w-4 h-4" />
                      </div>
                      <div>
                        <h2 className="text-sm sm:text-base font-semibold text-slate-900">My Orders</h2>
                        <p className="text-[11px] sm:text-xs text-slate-500 hidden sm:block">Track your spare parts purchases</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 sm:gap-3">
                      <span className="text-xs sm:text-sm text-slate-500 font-medium">
                        {orders.length} {orders.length === 1 ? "order" : "orders"}
                      </span>
                      {isAuthenticated && (
                        <button
                          type="button"
                          onClick={refreshOrders}
                          disabled={isOrdersRefreshing}
                          title="Refresh Orders"
                          className="p-1 sm:p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                        >
                          <svg
                            className={`w-4 h-4 ${isOrdersRefreshing ? "animate-spin text-blue-600" : ""}`}
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                          </svg>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-4 sm:p-6 lg:p-8">
                    {orderActionMessage && (
                      <div
                        className={`mb-4 p-2.5 sm:p-3 rounded-lg text-xs font-medium flex items-center justify-between ${orderActionMessage.type === "success"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-rose-50 text-rose-800 border border-rose-200"
                          }`}
                      >
                        <span>{orderActionMessage.text}</span>
                        <button
                          type="button"
                          onClick={() => setOrderActionMessage(null)}
                          className="ml-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          &times;
                        </button>
                      </div>
                    )}

                    {!storageLoaded ? (
                      <p className="text-xs sm:text-sm text-slate-500 py-4">Loading orders...</p>
                    ) : orders.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-300 p-6 sm:p-8 text-center bg-slate-50/50">
                        <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-blue-50 text-blue-500 flex items-center justify-center mx-auto mb-2.5 sm:mb-3">
                          <IconShoppingBag className="w-5 h-5 sm:w-6 sm:h-6" />
                        </div>
                        <h3 className="font-semibold text-sm sm:text-base text-slate-900">No orders yet</h3>
                        <p className="mt-1 text-xs sm:text-sm text-slate-500">
                          Orders you place through Checkout will appear here.
                        </p>
                        <Link
                          href="/spare-parts"
                          className="mt-3.5 sm:mt-4 inline-block rounded-lg bg-blue-600 px-4 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 shadow-xs transition-colors"
                        >
                          Browse Spare Parts
                        </Link>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {orders.map((order) => (
                          <div
                            key={order.id}
                            className="rounded-lg border border-slate-200 p-3 sm:p-4 hover:border-slate-300 transition-colors"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className="text-[11px] sm:text-xs text-slate-500">Order ID</p>
                                <p className="mt-0.5 break-all font-semibold text-xs sm:text-sm text-slate-900">#{order.id}</p>
                              </div>
                              <span
                                className={`rounded-full px-2.5 sm:px-3 py-0.5 sm:py-1 text-[11px] sm:text-xs font-semibold ${getStatusStyle(order.status)}`}
                              >
                                {order.status}
                              </span>
                            </div>

                            <div className="mt-2.5 sm:mt-3 space-y-1">
                              {order.items.map((item, index) => (
                                <div key={`${item.sku || item.name}-${index}`} className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                                  <p className="font-medium text-slate-800 truncate">{item.name}</p>
                                  <p className="text-slate-500 shrink-0">× {item.quantity}</p>
                                </div>
                              ))}
                              <p className="text-[11px] sm:text-xs text-slate-400 pt-1">
                                {formatOrderDate(order.date)}
                              </p>
                            </div>

                            <div className="mt-2.5 sm:mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 sm:pt-3">
                              <p className="font-bold text-xs sm:text-base text-slate-900">
                                PKR {order.total.toLocaleString("en-PK")}
                              </p>
                              <div className="flex items-center gap-1.5 sm:gap-2">
                                {isOrderCancellable(order.status) && (
                                  <button
                                    type="button"
                                    onClick={() => handleRequestCancel(order)}
                                    className="cursor-pointer rounded-lg border border-rose-300 bg-white px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 hover:border-rose-400 transition-colors"
                                  >
                                    Cancel
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleOpenOrder(order)}
                                  className="cursor-pointer rounded-lg bg-blue-600 px-3 sm:px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
                                >
                                  Track Order
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* ── SECTION: My Service Bookings ───────────────────────────── */}
              {activeSection === "bookings" && (
                <section>
                  <div className="px-4 sm:px-6 lg:px-8 py-3.5 sm:py-4.5 border-b border-slate-100 flex items-center justify-between gap-2 sm:gap-3">
                    <div className="flex items-center gap-2 sm:gap-2.5">
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <IconCalendar className="w-4 h-4" />
                      </div>
                      <div>
                        <h2 className="text-sm sm:text-base font-semibold text-slate-900">My Service Bookings</h2>
                        <p className="text-[11px] sm:text-xs text-slate-500 hidden sm:block">Workshop appointments and repairs</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 sm:gap-3">
                      <span className="text-xs sm:text-sm text-slate-500 font-medium">
                        {bookings.length} {bookings.length === 1 ? "booking" : "bookings"}
                      </span>
                      <Link
                        href="/book-service"
                        className="inline-flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shadow-xs"
                      >
                        + Book New
                      </Link>
                    </div>
                  </div>

                  <div className="p-4 sm:p-6 lg:p-8">
                    {!bookingsLoaded ? (
                      <p className="text-xs sm:text-sm text-slate-500 py-4">Loading service bookings...</p>
                    ) : bookings.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-300 p-6 sm:p-8 text-center bg-slate-50/50">
                        <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-blue-50 text-blue-500 flex items-center justify-center mx-auto mb-2.5 sm:mb-3">
                          <IconCalendar className="w-5 h-5 sm:w-6 sm:h-6" />
                        </div>
                        <h3 className="font-semibold text-sm sm:text-base text-slate-900">No service bookings yet</h3>
                        <p className="mt-1 text-xs sm:text-sm text-slate-500 max-w-sm mx-auto">
                          Appointments scheduled for starter/alternator repairs, periodic maintenance, or diagnostics will appear here.
                        </p>
                        <Link
                          href="/book-service"
                          className="mt-3.5 sm:mt-4 inline-block rounded-lg bg-blue-600 px-4 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 shadow-xs transition-colors"
                        >
                          Schedule an Appointment
                        </Link>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
                        {bookings.map((booking) => (
                          <div
                            key={booking.id}
                            className="rounded-xl border border-slate-200 p-3.5 sm:p-4 lg:p-5 bg-white flex flex-col justify-between hover:border-blue-200 transition-colors shadow-2xs"
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2 mb-2">
                                <div>
                                  <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                                    #BK-{booking.id}
                                  </span>
                                  <h3 className="font-bold text-slate-900 text-xs sm:text-sm leading-snug">
                                    {booking.service_name_snapshot || "Workshop Service"}
                                  </h3>
                                </div>
                                <span
                                  className={`rounded-full px-2 sm:px-2.5 py-0.5 text-[10px] sm:text-xs font-bold border capitalize shrink-0 ${getBookingStatusBadge(booking.status)}`}
                                >
                                  {booking.status.replace(/_/g, " ")}
                                </span>
                              </div>

                              <div className="text-[11px] sm:text-xs text-slate-600 space-y-1.5 mt-2.5 pt-2.5 border-t border-slate-100">
                                {(booking.vehicle_make || booking.vehicle_model) && (
                                  <p className="flex items-center gap-1.5">
                                    <span className="font-semibold text-slate-500">Vehicle:</span>
                                    <span className="text-slate-800 font-medium truncate">
                                      {booking.vehicle_year ? `${booking.vehicle_year} ` : ""}
                                      {booking.vehicle_make || ""} {booking.vehicle_model || ""}
                                    </span>
                                  </p>
                                )}
                                <p className="flex items-center gap-1.5">
                                  <span className="font-semibold text-slate-500">Appointment:</span>
                                  <span className="text-slate-800 font-medium truncate">
                                    {booking.preferred_date || "Date upon confirmation"}
                                    {booking.preferred_time ? ` (${booking.preferred_time})` : ""}
                                  </span>
                                </p>
                                {booking.admin_notes && (
                                  <div className="p-2 bg-blue-50/70 border border-blue-100 rounded-lg text-[10px] sm:text-[11px] text-blue-800 mt-2">
                                    <span className="font-bold">Workshop Note:</span> {booking.admin_notes}
                                  </div>
                                )}
                                {booking.message && !booking.admin_notes && (
                                  <p className="text-slate-500 italic text-[11px] truncate">
                                    &ldquo;{booking.message}&rdquo;
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[10px] sm:text-[11px] text-slate-400">
                              <span>Booked: {new Date(booking.created_at).toLocaleDateString("en-GB")}</span>
                              <span className="text-blue-600 font-semibold">Panjtan Pak Auto</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* ── SECTION: Saved Addresses ───────────────────────────────── */}
              {activeSection === "addresses" && (
                <section>
                  <div className="px-4 sm:px-6 lg:px-8 py-3.5 sm:py-4.5 border-b border-slate-100 flex items-center justify-between gap-2 sm:gap-3">
                    <div className="flex items-center gap-2 sm:gap-2.5">
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <IconMapPin className="w-4 h-4" />
                      </div>
                      <div>
                        <h2 className="text-sm sm:text-base font-semibold text-slate-900">Saved Addresses</h2>
                        <p className="text-[11px] sm:text-xs text-slate-500 hidden sm:block">Manage your delivery addresses</p>
                      </div>
                    </div>
                    {!isAddingAddress && (
                      <button
                        type="button"
                        onClick={() => setIsAddingAddress(true)}
                        className="cursor-pointer text-xs sm:text-sm font-medium text-blue-600 hover:text-blue-700 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg hover:bg-blue-50 transition-colors"
                      >
                        + Add Address
                      </button>
                    )}
                  </div>

                  <div className="p-4 sm:p-6 lg:p-8">
                    {isAddingAddress && (
                      <form
                        onSubmit={handleAddAddress}
                        className="mb-5 sm:mb-6 rounded-lg border border-blue-200 bg-blue-50/40 p-3.5 sm:p-5"
                      >
                        <h3 className="mb-3 sm:mb-4 font-semibold text-sm sm:text-base text-slate-900">Add New Address</h3>

                        <div className="grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2">
                          <div>
                            <label htmlFor="address-label" className="mb-1 block text-xs sm:text-sm font-medium text-slate-700">
                              Address Label
                            </label>
                            <select
                              id="address-label"
                              name="label"
                              value={addressForm.label}
                              onChange={handleAddressChange}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            >
                              <option value="Home">Home</option>
                              <option value="Office">Office</option>
                              <option value="Workshop">Workshop / Garage</option>
                              <option value="Other">Other</option>
                            </select>
                          </div>

                          <div>
                            <label htmlFor="address-phone" className="mb-1 block text-xs sm:text-sm font-medium text-slate-700">
                              Contact Phone
                            </label>
                            <input
                              id="address-phone"
                              name="phone"
                              type="tel"
                              maxLength={11}
                              value={addressForm.phone}
                              onChange={(e) => {
                                const clean = e.target.value.replace(/\D/g, "").slice(0, 11);
                                setAddressForm((prev) => ({ ...prev, phone: clean }));
                              }}
                              placeholder="03001234567"
                              required
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label htmlFor="address-text" className="mb-1 block text-xs sm:text-sm font-medium text-slate-700">
                              Street Address
                            </label>
                            <textarea
                              id="address-text"
                              name="address"
                              rows={2}
                              value={addressForm.address}
                              onChange={handleAddressChange}
                              placeholder="House / Plaza number, Street, Sector, City"
                              required
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            />
                          </div>
                        </div>

                        <div className="mt-3 sm:mt-4 flex gap-2">
                          <button
                            type="submit"
                            className="cursor-pointer rounded-lg bg-blue-600 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-blue-700 transition-colors"
                          >
                            Save Address
                          </button>
                          <button
                            type="button"
                            onClick={handleCancelAddress}
                            className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium hover:bg-slate-50 transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2">
                      {addresses.map((addr) => (
                        <div
                          key={addr.id}
                          className="flex flex-col justify-between rounded-lg border border-slate-200 p-3 sm:p-4"
                        >
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-xs sm:text-sm text-slate-800">{addr.label}</span>
                              {addr.isDefault && (
                                <span className="rounded-full bg-blue-100 px-2 sm:px-2.5 py-0.5 text-[10px] sm:text-xs font-semibold text-blue-700">
                                  Default
                                </span>
                              )}
                            </div>
                            <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-slate-600">{addr.address}</p>
                            <p className="mt-1 text-[11px] sm:text-xs text-slate-500">{addr.phone}</p>
                          </div>

                          {!addr.isDefault && (
                            <div className="mt-3 sm:mt-4 border-t border-slate-100 pt-2.5 sm:pt-3">
                              <button
                                type="button"
                                onClick={() => handleRemoveAddress(addr.id)}
                                className="cursor-pointer text-xs font-medium text-rose-600 hover:text-rose-700 transition-colors"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              )}

              {/* ── SECTION: My Wishlist ───────────────────────────────────── */}
              {activeSection === "wishlist" && (
                <section>
                  <div className="px-4 sm:px-6 lg:px-8 py-3.5 sm:py-4.5 border-b border-slate-100 flex items-center justify-between gap-2 sm:gap-3">
                    <div className="flex items-center gap-2 sm:gap-2.5">
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <IconHeart className="w-4 h-4" />
                      </div>
                      <div>
                        <h2 className="text-sm sm:text-base font-semibold text-slate-900">My Wishlist</h2>
                        <p className="text-[11px] sm:text-xs text-slate-500 hidden sm:block">Saved spare parts for future repair jobs</p>
                      </div>
                    </div>
                    <span className="text-xs sm:text-sm text-slate-500 font-medium">
                      {wishlist.length} {wishlist.length === 1 ? "item" : "items"}
                    </span>
                  </div>

                  <div className="p-4 sm:p-6 lg:p-8">
                    {wishlistMessage && (
                      <div className="mb-4 rounded-lg bg-blue-50 p-2.5 sm:p-3 text-xs text-blue-700 border border-blue-100">
                        {wishlistMessage}
                      </div>
                    )}

                    {wishlist.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-300 p-6 sm:p-8 text-center bg-slate-50/50">
                        <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-blue-50 text-blue-500 flex items-center justify-center mx-auto mb-2.5 sm:mb-3">
                          <IconHeart className="w-5 h-5 sm:w-6 sm:h-6" />
                        </div>
                        <h3 className="font-semibold text-sm sm:text-base text-slate-900">Your wishlist is empty</h3>
                        <p className="mt-1 text-xs sm:text-sm text-slate-500">
                          Save parts while browsing to easily access them later.
                        </p>
                        <Link
                          href="/spare-parts"
                          className="mt-3.5 sm:mt-4 inline-block rounded-lg bg-blue-600 px-4 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 shadow-xs transition-colors"
                        >
                          Explore Spare Parts
                        </Link>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2 md:grid-cols-3">
                        {wishlist.map((item) => (
                          <div
                            key={item.sku}
                            className="flex flex-col justify-between rounded-lg border border-slate-200 p-3 sm:p-4"
                          >
                            <div>
                              <span className="text-[10px] sm:text-xs text-slate-400 uppercase font-bold">{item.brand}</span>
                              <h3 className="font-medium text-xs sm:text-sm text-slate-900 mt-0.5">{item.name}</h3>
                              <p className="text-[10px] sm:text-xs text-slate-500 font-mono mt-0.5 sm:mt-1">SKU: {item.sku}</p>
                              <p className="mt-2 text-sm sm:text-base font-bold text-slate-900">
                                PKR {item.price.toLocaleString("en-PK")}
                              </p>
                            </div>

                            <div className="mt-3 sm:mt-4 flex items-center gap-2 border-t border-slate-100 pt-2.5 sm:pt-3">
                              <button
                                type="button"
                                onClick={() => handleAddToCart(item)}
                                className="flex-1 cursor-pointer rounded-lg bg-blue-600 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
                              >
                                Add to Cart
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveWishlistItem(item.sku)}
                                className="cursor-pointer rounded-lg border border-slate-200 px-2 sm:px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-rose-600 transition-colors"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )}

            </div>{/* end right content */}
          </div>{/* end unified card */}
        </div>{/* end dashboard container */}
      </main>

      <Footer />

      {/* ════════════════════════════════════════════════════════════════════
          MODAL: Order Tracking
      ════════════════════════════════════════════════════════════════════ */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <section
            aria-label="Order Tracking Details"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold">Track Order #{selectedOrder.id}</h2>
                  {isTrackingLoading && (
                    <div className="w-3.5 h-3.5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                  )}
                </div>
                <p className="text-xs text-slate-500">
                  Placed on {formatOrderDate(selectedOrder.date)}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseOrder}
                className="cursor-pointer text-slate-400 hover:text-slate-600 p-1"
              >
                <span className="sr-only">Close dialog</span>
                &times;
              </button>
            </div>

            <div className="my-6">
              {selectedOrder.status === "Cancelled" ? (
                <div className="rounded-lg bg-rose-50 border border-rose-200 p-4 text-center">
                  <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-2">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </div>
                  <p className="font-semibold text-rose-700 text-sm">Order Cancelled</p>
                  <p className="text-xs text-rose-500 mt-1">This order has been cancelled.</p>
                </div>
              ) : selectedOrder.status === "Return Requested" ? (
                <div className="rounded-lg bg-amber-50 border border-amber-200 p-4 text-center">
                  <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto mb-2">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                  </div>
                  <p className="font-semibold text-amber-700 text-sm">Return Requested</p>
                  <p className="text-xs text-amber-500 mt-1">Your return request is being processed.</p>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  {orderSteps.map((step, idx) => {
                    const currentIdx = getStepIndex(selectedOrder.status);
                    const isDone = currentIdx >= idx;
                    const isCurrent = currentIdx === idx;
                    return (
                      <div key={step} className="flex flex-col items-center flex-1">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${isCurrent
                              ? "bg-blue-600 text-white ring-4 ring-blue-100"
                              : isDone
                                ? "bg-emerald-500 text-white"
                                : "bg-slate-200 text-slate-500"
                            }`}
                        >
                          {isDone ? "✓" : idx + 1}
                        </div>
                        <span className="mt-1 text-[10px] text-center font-medium text-slate-600 leading-tight">
                          {step}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-4 text-sm">
              <div>
                <h3 className="font-semibold text-slate-800">Items Ordered</h3>
                <div className="mt-2 divide-y divide-slate-100 border border-slate-200 rounded-lg p-3">
                  {selectedOrder.items.map((it, idx) => (
                    <div key={idx} className="py-2 flex justify-between items-center text-xs">
                      <div>
                        <p className="font-medium text-slate-900">{it.name}</p>
                        <p className="text-slate-500">Qty: {it.quantity}</p>
                      </div>
                      <p className="font-bold text-slate-900">
                        PKR {(it.price * it.quantity).toLocaleString("en-PK")}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-between items-center pt-2 font-bold text-base">
                <span>Total Amount</span>
                <span>PKR {selectedOrder.total.toLocaleString("en-PK")}</span>
              </div>
            </div>

            {isOrderCancellable(selectedOrder.status) && (
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs text-slate-500">Need to cancel this order?</span>
                <button
                  type="button"
                  onClick={() => handleRequestCancel(selectedOrder)}
                  className="cursor-pointer text-xs font-semibold text-rose-600 hover:text-rose-700 py-1.5 px-3 border border-rose-200 hover:bg-rose-50 rounded-lg transition-colors shadow-2xs"
                >
                  Cancel Order
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleCloseOrder}
              className="mt-6 w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-sm font-semibold transition-colors"
            >
              Close Tracking
            </button>
          </section>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          MODAL: Cancel Order Confirmation
      ════════════════════════════════════════════════════════════════════ */}
      {orderToCancel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-order-title"
        >
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 text-center space-y-4">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center mx-auto border border-rose-200">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div>
              <h3 id="cancel-order-title" className="text-lg font-bold text-slate-900">
                Cancel Order #{orderToCancel.id}
              </h3>
              <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                Are you sure you want to cancel this order? This action cannot be undone and any reserved stock will be returned to inventory.
              </p>
            </div>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                disabled={isCancellingOrder}
                onClick={() => setOrderToCancel(null)}
                className="flex-1 py-2.5 border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Keep Order
              </button>
              <button
                type="button"
                disabled={isCancellingOrder}
                onClick={handleConfirmCancelOrder}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 text-white text-xs font-semibold rounded-xl shadow-md transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                {isCancellingOrder && (
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                )}
                <span>{isCancellingOrder ? "Cancelling..." : "Confirm Cancellation"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          MODAL: Logout Confirmation
      ════════════════════════════════════════════════════════════════════ */}
      {showLogoutConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-150"
          onClick={() => !isLoggingOut && setShowLogoutConfirm(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
          >
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center mx-auto border border-rose-200">
              <IconLogout className="w-6 h-6" />
            </div>
            <div>
              <h3 id="logout-confirm-title" className="text-lg font-bold text-slate-900">
                Confirm Logout
              </h3>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Are you sure you want to log out? You will need to sign back in to access your profile, bookings, and order history.
              </p>
            </div>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={() => setShowLogoutConfirm(false)}
                className="flex-1 py-2.5 border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={handleConfirmLogout}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 text-white text-xs font-semibold rounded-xl shadow-md transition-colors cursor-pointer"
              >
                {isLoggingOut ? "Signing out..." : "Yes, Logout"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
