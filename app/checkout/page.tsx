"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";
import { loadCart, clearCart, type CartItem } from "@/lib/cart";
import { useAuth } from "@/app/context/AuthContext";
import { useToast } from "@/app/context/ToastContext";
import { checkoutOrder, type ApiOrderResponse, ApiError } from "@/lib/api";

const ORDERS_KEY = "autopro-orders";

export default function CheckoutPage() {
  const { user, isAuthenticated, isLoading, openLogin } = useAuth();
  const { showToast } = useToast();
  const [items, setItems] = useState<CartItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [payment, setPayment] = useState("cod");
  const [placedOrder, setPlacedOrder] = useState<ApiOrderResponse | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const syncItems = useCallback(() => {
    const current = loadCart();
    setItems(current);
    setLoaded(true);
    // If cart has new items, reset previous order placement screen
    if (current.length > 0) {
      setPlacedOrder(null);
    }
  }, []);

  useEffect(() => {
    syncItems();

    window.addEventListener("cart-updated", syncItems);
    window.addEventListener("cartUpdated", syncItems);
    window.addEventListener("auth-updated", syncItems);
    window.addEventListener("storage", syncItems);

    return () => {
      window.removeEventListener("cart-updated", syncItems);
      window.removeEventListener("cartUpdated", syncItems);
      window.removeEventListener("auth-updated", syncItems);
      window.removeEventListener("storage", syncItems);
    };
  }, [syncItems]);

  const subtotal = items.reduce(
    (sum, item) => sum + item.price * (item.qty || 1),
    0
  );

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    // Prevent duplicate submissions
    if (isSubmitting) return;

    if (items.length === 0) {
      setSubmitError("Your cart is empty. Please add items before checking out.");
      return;
    }

    if (!isAuthenticated) {
      openLogin(undefined, "Please sign in to place your order.");
      return;
    }

    const form = event.currentTarget;
    const formData = new FormData(form);

    const fullName = String(formData.get("fullName") || "").trim();
    const phone = String(formData.get("phone") || "").trim();
    const email = String(formData.get("email") || "").trim() || (user?.email ?? undefined);
    const address = String(formData.get("address") || "").trim();
    const city = String(formData.get("city") || "").trim();
    const postalCode = String(formData.get("postalCode") || "").trim();
    const notes = String(formData.get("notes") || "").trim();

    if (!fullName || fullName.length < 2) {
      setSubmitError("Please enter your full name (at least 2 characters).");
      return;
    }

    const cleanPhone = phone.replace(/\D/g, "");
    if (cleanPhone.length !== 11) {
      setSubmitError("Phone number must contain exactly 11 digits.");
      return;
    }

    if (!address || !city) {
      setSubmitError("Please provide your complete delivery address and city.");
      return;
    }

    setIsSubmitting(true);

    try {
      // 1. Send checkout request to FastAPI backend (creates DB order + deducts inventory)
      const order = await checkoutOrder({
        customer_name: fullName,
        customer_phone: cleanPhone,
        customer_email: email,
        fulfillment_method: "delivery",
        delivery_address: address,
        delivery_city: city,
        delivery_postal_code: postalCode || undefined,
        payment_method: "cod",
        customer_notes: notes || undefined,
        items: items.map((it) => ({
          product_id: Number(it.id),
          quantity: it.qty || 1,
        })),
      });

      // 2. Clear customer cart only after verified database commit
      clearCart();
      setItems([]);

      // 3. Keep local cache for immediate offline viewing in profile
      try {
        const savedOrders = localStorage.getItem(ORDERS_KEY);
        const parsedOrders = savedOrders ? JSON.parse(savedOrders) : [];
        if (Array.isArray(parsedOrders)) {
          localStorage.setItem(
            ORDERS_KEY,
            JSON.stringify([
              {
                id: order.order_number,
                status: "Pending",
                date: order.created_at,
                items: order.items.map((i) => ({
                  id: i.product_id,
                  sku: i.product_sku,
                  name: i.product_name,
                  quantity: i.quantity,
                  price: Number(i.unit_price),
                })),
                total: Number(order.total),
                payment: "cod",
                customer: {
                  name: order.customer_name,
                  phone: order.customer_phone,
                  email: order.customer_email || "",
                  address: order.delivery_address || "",
                  city: order.delivery_city || "",
                  postalCode: order.delivery_postal_code || "",
                  notes: order.customer_notes || "",
                },
              },
              ...parsedOrders,
            ])
          );
        }
      } catch {
        /* ignore cache write */
      }

      setPlacedOrder(order);
    } catch (err) {
      console.error("[Checkout] Order placement failed:", err);
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : "We couldn't process your order. Please try again.";
      setSubmitError(msg);
      showToast(msg, "warning");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputStyle =
    "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 transition-colors";

  if (placedOrder) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans selection:bg-blue-600 selection:text-white">
        <Navbar />
        <main className="flex-1 w-full flex items-center justify-center px-4 sm:px-6 py-12 sm:py-16">
          <div className="mx-auto w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-700">
              ✓
            </div>

            <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
              Order Confirmed &amp; Received!
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Thank you, {placedOrder.customer_name}! Your spare parts order has been
              committed to the workshop system. Our team will verify and dispatch your parts shortly.
            </p>

            <div className="mt-6 rounded-xl bg-slate-50 p-4 text-left border border-slate-100">
              <div className="flex justify-between items-center pb-2.5 border-b border-slate-200 text-sm">
                <span className="text-slate-500">Order Number</span>
                <span className="font-mono font-semibold text-blue-600">{placedOrder.order_number}</span>
              </div>

              <div className="flex justify-between items-center py-2.5 border-b border-slate-200 text-sm">
                <span className="text-slate-500">Fulfillment</span>
                <span className="font-medium text-slate-800 capitalize">
                  {placedOrder.fulfillment_method} &bull; {placedOrder.delivery_city}
                </span>
              </div>

              <div className="flex justify-between items-center py-2.5 border-b border-slate-200 text-sm">
                <span className="text-slate-500">Payment</span>
                <span className="font-medium text-slate-800">
                  Cash on Delivery (COD)
                </span>
              </div>

              <div className="flex justify-between items-center pt-2.5 text-sm">
                <span className="text-slate-500 font-medium">Total Amount</span>
                <span className="font-bold text-slate-900 text-base">
                  PKR {Number(placedOrder.total).toLocaleString("en-PK")}
                </span>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Link
                href="/profile"
                onClick={() => setPlacedOrder(null)}
                className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 transition-colors"
              >
                View in My Orders
              </Link>

              <Link
                href="/spare-parts"
                onClick={() => setPlacedOrder(null)}
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Continue Shopping
              </Link>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!loaded || isLoading) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans selection:bg-blue-600 selection:text-white">
        <Navbar />
        <main className="flex-1 w-full flex items-center justify-center px-4 py-16">
          <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500 shadow-xs">
            Loading checkout details...
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans selection:bg-blue-600 selection:text-white">
        <Navbar />
        <main className="flex-1 w-full flex items-center justify-center px-4 py-16">
          <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-lg">
            <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-4 border border-blue-200">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
            <h1 className="text-xl font-bold text-slate-900">Sign In to Complete Checkout</h1>
            <p className="mt-2 text-sm text-slate-500">
              Please sign in or create an account to place your order and track delivery updates.
            </p>
            <button
              onClick={() => openLogin(undefined, "Please sign in to place your spare parts order")}
              className="mt-6 w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded-xl shadow-md transition-all cursor-pointer"
            >
              Sign In to Place Order
            </button>
            <div className="mt-4">
              <Link href="/cart" className="text-xs text-slate-500 hover:underline">
                &larr; Return to Cart
              </Link>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans selection:bg-blue-600 selection:text-white">
        <Navbar />
        <main className="flex-1 w-full flex items-center justify-center px-4 py-16">
          <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Your cart is empty</h1>
            <p className="mt-2 text-sm text-slate-500">
              Please add automotive parts to your cart before proceeding to checkout.
            </p>

            <Link
              href="/spare-parts"
              className="mt-6 inline-block rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 shadow-xs transition-colors"
            >
              Browse Spare Parts
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans selection:bg-blue-600 selection:text-white">
      <Navbar />

      <main className="flex-1 w-full">
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-8">
            <p className="text-xs sm:text-sm text-slate-500">
              <Link href="/" className="hover:text-blue-600">Home</Link>
              <span className="mx-2">/</span>
              <Link href="/spare-parts" className="hover:text-blue-600">Spare Parts</Link>
              <span className="mx-2">/</span>
              <Link href="/cart" className="hover:text-blue-600">Cart</Link>
              <span className="mx-2">/</span>
              <span className="text-slate-700 font-medium">Checkout</span>
            </p>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Checkout &amp; Confirmation
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Enter your shipping information and payment preference to place your order.
            </p>
          </div>
        </section>

        {submitError && (
          <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-6">
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-start gap-3">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700 font-bold text-xs mt-0.5">
                  !
                </span>
                <div>
                  <span className="font-medium">{submitError}</span>
                  {(submitError.toLowerCase().includes("stock") ||
                    submitError.toLowerCase().includes("cart") ||
                    submitError.toLowerCase().includes("available")) && (
                    <div className="mt-1">
                      <Link
                        href="/cart"
                        className="text-blue-700 hover:text-blue-900 font-semibold underline text-xs inline-flex items-center gap-1"
                      >
                        &larr; Return to Shopping Cart to adjust quantity
                      </Link>
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSubmitError(null)}
                className="text-rose-500 hover:text-rose-700 font-bold ml-auto cursor-pointer p-1"
                aria-label="Dismiss message"
              >
                &times;
              </button>
            </div>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 py-8 lg:grid-cols-[2fr_1fr]"
        >
          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">Delivery Details</h2>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="text-xs sm:text-sm font-medium text-slate-700">
                  Full Name *
                  <input
                    name="fullName"
                    required
                    type="text"
                    defaultValue={user?.full_name || ""}
                    placeholder="e.g. Asad Ali"
                    className={inputStyle}
                  />
                </label>

                <label className="text-xs sm:text-sm font-medium text-slate-700">
                  Phone / WhatsApp Number *
                  <input
                    name="phone"
                    required
                    type="tel"
                    maxLength={11}
                    defaultValue={user?.phone ? user.phone.replace(/\D/g, "").slice(0, 11) : ""}
                    placeholder="03001234567"
                    onChange={(e) => {
                      e.target.value = e.target.value.replace(/\D/g, "").slice(0, 11);
                    }}
                    className={inputStyle}
                  />
                </label>

                <label className="text-xs sm:text-sm font-medium text-slate-700 sm:col-span-2">
                  Email Address
                  <input
                    name="email"
                    type="email"
                    defaultValue={user?.email || ""}
                    placeholder="name@example.com"
                    className={inputStyle}
                  />
                </label>

                <label className="text-xs sm:text-sm font-medium text-slate-700 sm:col-span-2">
                  Complete Street Address *
                  <input
                    name="address"
                    required
                    type="text"
                    placeholder="House / Street / Area / Workshop location"
                    className={inputStyle}
                  />
                </label>

                <label className="text-xs sm:text-sm font-medium text-slate-700">
                  City *
                  <input
                    name="city"
                    required
                    type="text"
                    placeholder="e.g. Multan"
                    className={inputStyle}
                  />
                </label>

                <label className="text-xs sm:text-sm font-medium text-slate-700">
                  Postal Code
                  <input
                    name="postalCode"
                    type="text"
                    placeholder="e.g. 60000"
                    className={inputStyle}
                  />
                </label>

                <label className="text-xs sm:text-sm font-medium text-slate-700 sm:col-span-2">
                  Special Instructions / Notes (Optional)
                  <textarea
                    name="notes"
                    rows={3}
                    placeholder="e.g., Deliver during business hours, call before arriving..."
                    className={inputStyle}
                  />
                </label>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">Payment Method</h2>

              <div className="mt-4 space-y-3">
                <label className="flex cursor-pointer items-center gap-3 rounded-lg border-2 border-blue-600 bg-blue-50/40 p-3.5 text-sm transition-colors">
                  <input
                    type="radio"
                    name="payment"
                    value="cod"
                    checked={payment === "cod"}
                    onChange={() => setPayment("cod")}
                    className="accent-blue-600"
                  />
                  <div>
                    <span className="font-semibold text-slate-900">Cash on Delivery (COD)</span>
                    <p className="text-xs text-slate-500">Pay cash upon inspecting and receiving your parts at your doorstep.</p>
                  </div>
                </label>
              </div>
            </div>
          </div>

          <aside className="h-fit rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">Order Summary</h2>

            <div className="mt-4 space-y-3 text-sm">
              {items.map((item) => (
                <div key={item.id} className="flex justify-between gap-3 text-xs sm:text-sm">
                  <span className="text-slate-600 truncate">
                    {item.name} &times; {item.qty}
                  </span>
                  <span className="font-medium text-slate-900 shrink-0">
                    PKR {(item.price * item.qty).toLocaleString("en-PK")}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 flex justify-between border-t border-slate-200 pt-4 text-base">
              <span className="font-semibold text-slate-800">Total Payable</span>
              <span className="font-bold text-blue-600">
                PKR {subtotal.toLocaleString("en-PK")}
              </span>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-6 w-full rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 py-3 text-sm font-semibold text-white shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                  </svg>
                  <span>Processing Order...</span>
                </>
              ) : (
                <span>Confirm &amp; Place Order (COD) &rarr;</span>
              )}
            </button>

            <Link
              href="/cart"
              className="mt-3 block w-full rounded-lg border border-slate-300 py-2.5 text-center text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              &larr; Back to Cart
            </Link>
          </aside>
        </form>
      </main>

      <Footer />
    </div>
  );
}
