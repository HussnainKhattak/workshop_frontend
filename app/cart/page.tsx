"use client";

import { useState, useEffect, useCallback, useContext } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";
import {
  loadCart,
  saveCart,
  removeFromCart as removeFromCartLib,
  updateCartQuantity as updateCartQuantityLib,
  type CartItem,
} from "@/lib/cart";
import { useAuth } from "@/app/context/AuthContext";
import { ShopContext } from "@/app/context/ShopContext";
import { useToast } from "@/app/context/ToastContext";

export default function CartPage() {
  const router = useRouter();
  const { requireAuth } = useAuth();
  const { products } = useContext(ShopContext);
  const { showToast } = useToast();
  const [items, setItems] = useState<CartItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState("");

  // Sync cart atomically from localStorage
  const refreshCartFromStorage = useCallback(() => {
    const currentItems = loadCart();
    setItems(currentItems);
    setLoaded(true);
  }, []);

  // Initial load and reactive event subscription
  useEffect(() => {
    refreshCartFromStorage();

    window.addEventListener("cart-updated", refreshCartFromStorage);
    window.addEventListener("cartUpdated", refreshCartFromStorage);
    window.addEventListener("auth-updated", refreshCartFromStorage);
    window.addEventListener("storage", refreshCartFromStorage);

    return () => {
      window.removeEventListener("cart-updated", refreshCartFromStorage);
      window.removeEventListener("cartUpdated", refreshCartFromStorage);
      window.removeEventListener("auth-updated", refreshCartFromStorage);
      window.removeEventListener("storage", refreshCartFromStorage);
    };
  }, [refreshCartFromStorage]);

  function changeQty(id: CartItem["id"], change: number) {
    const targetId = String(id);
    const prod = products.find(
      (p) => String(p.id) === targetId || (p.sku && p.sku === targetId)
    );
    const knownMaxStock =
      typeof prod?.stock_quantity === "number" ? prod.stock_quantity : undefined;
    const updated = updateCartQuantityLib(id, change, knownMaxStock);
    setItems(updated);
  }

  function handleProceedToCheckout() {
    // Validate stock for all items in the cart before navigating
    for (const item of items) {
      const targetId = String(item.id);
      const prod = products.find(
        (p) => String(p.id) === targetId || (p.sku && p.sku === targetId)
      );
      const avail =
        typeof prod?.stock_quantity === "number" ? prod.stock_quantity : item.maxStock;

      if (typeof avail === "number") {
        const qty = Number(item.qty) || 1;
        if (avail <= 0) {
          showToast(
            `Sorry, '${item.name}' is currently out of stock. Please remove it from your cart before placing your order.`,
            "warning"
          );
          return;
        }
        if (qty > avail) {
          const units = avail === 1 ? "1 unit" : `${avail} units`;
          const verb = avail === 1 ? "is" : "are";
          showToast(
            `Sorry, only ${units} of ${item.name} ${verb} currently available. Please adjust the quantity in your cart before placing your order.`,
            "warning"
          );
          return;
        }
      }
    }

    requireAuth(
      () => router.push("/checkout"),
      { message: "Please sign in to proceed to checkout" }
    );
  }

  function removeItem(id: CartItem["id"]) {
    const updated = removeFromCartLib(id);
    setItems(updated);
    setFeedbackMessage("Item removed from your cart.");
    setTimeout(() => setFeedbackMessage(""), 2000);
  }

  function handleManualUpdate() {
    saveCart(items);
    setFeedbackMessage("Cart updated successfully!");
    setTimeout(() => setFeedbackMessage(""), 2500);
  }

  const itemsCount = items.reduce((sum, i) => sum + (Number(i.qty) || 1), 0);
  const subtotal = items.reduce((sum, i) => sum + (Number(i.price) || 0) * (Number(i.qty) || 1), 0);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans selection:bg-blue-600 selection:text-white">
      <Navbar />

      <main className="flex-1 w-full">
        {/* Page heading */}
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-8">
            <p className="text-xs sm:text-sm text-slate-500">
              <Link href="/" className="hover:text-blue-600">Home</Link>
              <span className="mx-2">/</span>
              <Link href="/spare-parts" className="hover:text-blue-600">Spare Parts</Link>
              <span className="mx-2">/</span>
              <span className="text-slate-700 font-medium">Cart</span>
            </p>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Your Shopping Cart
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Review your selected parts and quantities before proceeding to checkout.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-8">
          {feedbackMessage && (
            <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium flex items-center justify-between">
              <span>✓ {feedbackMessage}</span>
              <button
                onClick={() => setFeedbackMessage("")}
                className="text-emerald-600 hover:text-emerald-900 text-xs"
              >
                ✕
              </button>
            </div>
          )}

          <div className="grid gap-8 lg:grid-cols-[2fr_1fr]">
            {/* Left: Cart items */}
            <div>
              <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <div className="hidden sm:grid grid-cols-[3fr_1fr_1fr] border-b border-slate-200 px-6 py-3.5 text-xs font-semibold uppercase tracking-wider text-slate-500 bg-slate-50/60">
                  <span>Product</span>
                  <span>Quantity</span>
                  <span className="text-right">Total</span>
                </div>

                {loaded && items.length === 0 ? (
                  <div className="px-6 py-16 text-center">
                    <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 text-2xl">
                      🛒
                    </div>
                    <h3 className="text-lg font-bold text-slate-900">Your cart is empty</h3>
                    <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
                      Explore our high-quality genuine auto parts or workshop services to get started.
                    </p>
                    <div className="mt-6 flex flex-wrap gap-3 justify-center">
                      <Link
                        href="/spare-parts"
                        className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-xs transition-colors"
                      >
                        Browse Spare Parts
                      </Link>
                      <Link
                        href="/services"
                        className="px-5 py-2.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors"
                      >
                        Explore Services
                      </Link>
                    </div>
                  </div>
                ) : (
                  items.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col sm:grid sm:grid-cols-[3fr_1fr_1fr] sm:items-center gap-4 border-b border-slate-200 p-4 sm:px-6 sm:py-5 last:border-b-0 hover:bg-slate-50/50 transition-colors"
                    >
                      <div className="flex gap-4">
                        <div className="relative h-20 w-20 shrink-0 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center text-2xl">
                          {item.image ? (
                            <Image
                              src={item.image}
                              alt={item.name}
                              fill
                              sizes="80px"
                              className="object-contain p-1"
                            />
                          ) : (
                            item.emoji || "🔧"
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-mono text-slate-400">SKU: {item.sku}</p>
                          <p className="font-semibold text-slate-900 text-sm sm:text-base">{item.name}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {item.brand} &middot; {item.category}
                          </p>
                          <span className="mt-1.5 inline-block rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            In Stock
                          </span>
                          <p className="mt-1 text-sm font-medium text-slate-900">
                            PKR {item.price.toLocaleString("en-PK")}
                            {item.oldPrice && (
                              <span className="ml-2 text-xs text-slate-400 line-through">
                                PKR {item.oldPrice.toLocaleString("en-PK")}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      {/* Quantity buttons */}
                      <div className="flex items-center justify-between sm:justify-start gap-4">
                        <span className="sm:hidden text-xs text-slate-500 font-medium">Quantity:</span>
                        <div className="flex w-fit items-center rounded-lg border border-slate-300 bg-white">
                          <button
                            type="button"
                            onClick={() => changeQty(item.id, -1)}
                            className="px-3 py-1 text-slate-600 hover:bg-slate-100 font-bold transition-colors"
                            aria-label="Decrease quantity"
                          >
                            &minus;
                          </button>
                          <span className="border-x border-slate-300 px-3.5 py-1 text-xs font-semibold text-slate-800">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => changeQty(item.id, 1)}
                            className="px-3 py-1 text-slate-600 hover:bg-slate-100 font-bold transition-colors"
                            aria-label="Increase quantity"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      {/* Total + remove */}
                      <div className="flex items-center justify-between sm:justify-end sm:gap-4 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                        <div className="sm:text-right">
                          <span className="sm:hidden text-xs text-slate-500 mr-2">Total:</span>
                          <span className="font-bold text-slate-900 text-sm sm:text-base">
                            PKR {(item.price * item.qty).toLocaleString("en-PK")}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          title="Remove item"
                          aria-label="Remove item"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {items.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <Link
                    href="/services"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 shadow-xs transition-colors"
                  >
                    &larr; Continue Shopping
                  </Link>
                  <button
                    type="button"
                    onClick={handleManualUpdate}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 shadow-xs transition-colors cursor-pointer"
                  >
                    Update Cart
                  </button>
                </div>
              )}
            </div>

            {/* Right: Order summary */}
            <aside className="h-fit rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">Order Summary</h2>

              <div className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Total Items</span>
                  <span className="font-medium text-slate-900">{itemsCount}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Estimated Shipping</span>
                  <span className="font-medium text-emerald-600">Calculated at Checkout</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-3 text-base">
                  <span className="font-semibold text-slate-900">Subtotal</span>
                  <span className="font-bold text-blue-600">
                    PKR {subtotal.toLocaleString("en-PK")}
                  </span>
                </div>
              </div>

              {items.length > 0 ? (
                <button
                  type="button"
                  onClick={handleProceedToCheckout}
                  className="mt-6 block w-full rounded-lg bg-blue-600 hover:bg-blue-700 py-3 text-center text-sm font-semibold text-white shadow-xs transition-colors cursor-pointer"
                >
                  Proceed to Checkout &rarr;
                </button>
              ) : (
                <button
                  disabled
                  className="mt-6 block w-full rounded-lg bg-slate-200 py-3 text-center text-sm font-medium text-slate-400 cursor-not-allowed"
                >
                  Cart is Empty
                </button>
              )}

              <div className="mt-6 pt-5 border-t border-slate-100 space-y-2 text-xs text-slate-500">
                <p className="flex items-center gap-1.5">
                  <span className="text-blue-600">✓</span> 100% Genuine Auto Parts Guaranteed
                </p>
                <p className="flex items-center gap-1.5">
                  <span className="text-blue-600">✓</span> Cash on Delivery &amp; Bank Transfer Available
                </p>
                <p className="flex items-center gap-1.5">
                  <span className="text-blue-600">✓</span> Support from certified Panjtan Pak Auto technicians
                </p>
              </div>
            </aside>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
