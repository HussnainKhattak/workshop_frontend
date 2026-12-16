import { dispatchToast } from "@/app/context/ToastContext";

export interface CartItem {
  id: number | string;
  sku: string;
  name: string;
  brand: string;
  category: string;
  price: number;
  oldPrice?: number | null;
  qty: number;
  emoji?: string;
  image?: string;
  maxStock?: number;
}

export const CART_KEY = "autopro-cart";

/**
 * Returns a user-scoped cart key in localStorage.
 * Keeps cart data separate between different logged-in users and guests.
 */
export function getCartKey(): string {
  if (typeof window === "undefined") return "autopro-cart_guest";
  try {
    const rawUser = sessionStorage.getItem("auth_user") || localStorage.getItem("auth_user");
    if (rawUser) {
      const user = JSON.parse(rawUser);
      if (user && user.email) {
        return `autopro-cart_${user.email.toLowerCase().trim()}`;
      }
      if (user && user.id) {
        return `autopro-cart_${user.id}`;
      }
    }
  } catch {
    /* ignore parse failure */
  }
  return "autopro-cart_guest";
}

/**
 * Loads the current cart items from localStorage for the active session.
 */
export function loadCart(): CartItem[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const key = getCartKey();
    let saved = localStorage.getItem(key);

    // If user-specific key is empty, check legacy "autopro-cart" for existing session
    if (!saved) {
      const legacy = localStorage.getItem(CART_KEY);
      if (legacy) {
        saved = legacy;
        try {
          localStorage.setItem(key, legacy);
        } catch {
          /* ignore */
        }
      }
    }

    if (!saved) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [];

    // Sanitize items so quantity and price are always valid positive numbers
    return parsed
      .filter((item) => item && (item.id !== undefined || item.sku))
      .map((item) => ({
        ...item,
        price: typeof item.price === "number" ? item.price : Number(item.price) || 0,
        qty: Math.max(1, Number(item.qty) || 1),
      }));
  } catch {
    return [];
  }
}

/**
 * Persists cart items to localStorage and dispatches reactive events.
 */
export function saveCart(items: CartItem[]): void {
  if (typeof window === "undefined") return;
  try {
    const key = getCartKey();
    const serialized = JSON.stringify(items);
    localStorage.setItem(key, serialized);
    // Also keep legacy key in sync for backwards compatibility
    localStorage.setItem(CART_KEY, serialized);

    // Dispatch both event variants so all listeners update immediately
    window.dispatchEvent(new Event("cart-updated"));
    window.dispatchEvent(new Event("cartUpdated"));
  } catch (error) {
    console.error("Failed to save cart to localStorage:", error);
  }
}

/**
 * Returns total count of all item quantities in the cart.
 */
export function getCartCount(): number {
  const items = loadCart();
  return items.reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
}

/**
 * Adds an item to the cart or increments its quantity if already present.
 */
export function addToCart(item: Omit<CartItem, "qty"> & { qty?: number; maxStock?: number }): CartItem[] {
  const items = loadCart();
  const targetId = String(item.id);
  const targetSku = item.sku ? item.sku.toLowerCase().trim() : "";

  const existingIndex = items.findIndex((i) => {
    const iId = String(i.id);
    const iSku = i.sku ? i.sku.toLowerCase().trim() : "";
    return iId === targetId || (targetSku.length > 0 && iSku === targetSku);
  });

  const addQty = item.qty && Number(item.qty) > 0 ? Number(item.qty) : 1;

  if (item.maxStock !== undefined && item.maxStock <= 0) {
    dispatchToast(
      `Sorry, '${item.name}' is currently out of stock. Please remove it from your cart before placing your order.`,
      "warning"
    );
    return items;
  }

  let newItems: CartItem[];
  if (existingIndex > -1) {
    const existing = items[existingIndex];
    const availableStock = typeof item.maxStock === "number" ? item.maxStock : existing.maxStock;
    const currentQty = Number(existing.qty) || 1;

    if (typeof availableStock === "number" && currentQty + addQty > availableStock) {
      const units = availableStock === 1 ? "1 unit" : `${availableStock} units`;
      const verb = availableStock === 1 ? "is" : "are";
      dispatchToast(
        `Sorry, only ${units} of ${existing.name} ${verb} currently available. Please adjust the quantity in your cart before placing your order.`,
        "warning"
      );
      return items;
    }

    newItems = items.map((i, idx) =>
      idx === existingIndex
        ? {
            ...i,
            qty: (Number(i.qty) || 1) + addQty,
            maxStock: typeof item.maxStock === "number" ? item.maxStock : i.maxStock,
          }
        : i
    );
  } else {
    if (typeof item.maxStock === "number" && addQty > item.maxStock) {
      const units = item.maxStock === 1 ? "1 unit" : `${item.maxStock} units`;
      const verb = item.maxStock === 1 ? "is" : "are";
      dispatchToast(
        `Sorry, only ${units} of ${item.name} ${verb} currently available. Please adjust the quantity in your cart before placing your order.`,
        "warning"
      );
      return items;
    }

    newItems = [
      ...items,
      {
        ...item,
        price: typeof item.price === "number" ? item.price : Number(item.price) || 0,
        oldPrice: item.oldPrice ? Number(item.oldPrice) : null,
        qty: addQty,
        maxStock: item.maxStock,
      },
    ];
  }

  saveCart(newItems);
  return newItems;
}

/**
 * Completely removes an item from the cart by its id or sku.
 */
export function removeFromCart(id: number | string): CartItem[] {
  const items = loadCart();
  const targetId = String(id);
  const targetSku = targetId.toLowerCase().trim();

  const newItems = items.filter((item) => {
    const itemId = String(item.id);
    const itemSku = item.sku ? item.sku.toLowerCase().trim() : "";
    return itemId !== targetId && itemSku !== targetSku;
  });

  saveCart(newItems);
  return newItems;
}

/**
 * Increases or decreases the quantity of an item in the cart.
 * Quantity is guaranteed to never drop below 1.
 * Prevents exceeding available stock and preserves previous valid quantity.
 */
export function updateCartQuantity(
  id: number | string,
  change: number,
  knownMaxStock?: number
): CartItem[] {
  const items = loadCart();
  const targetId = String(id);
  const targetSku = targetId.toLowerCase().trim();

  let stockExceeded = false;
  let exceededMsg = "";

  const newItems = items.map((item) => {
    const itemId = String(item.id);
    const itemSku = item.sku ? item.sku.toLowerCase().trim() : "";
    if (itemId === targetId || itemSku === targetSku) {
      const currentQty = Number(item.qty) || 1;
      const effectiveMax =
        typeof knownMaxStock === "number"
          ? knownMaxStock
          : typeof item.maxStock === "number"
          ? item.maxStock
          : undefined;

      if (change > 0 && typeof effectiveMax === "number") {
        if (currentQty + change > effectiveMax) {
          stockExceeded = true;
          const units = effectiveMax === 1 ? "1 unit" : `${effectiveMax} units`;
          const verb = effectiveMax === 1 ? "is" : "are";
          exceededMsg = `Sorry, only ${units} of ${item.name} ${verb} currently available. Please adjust the quantity in your cart before placing your order.`;
          return item; // Preserve previous valid cart quantity!
        }
      }

      const nextQty = Math.max(1, currentQty + change);
      return {
        ...item,
        qty: nextQty,
        maxStock: typeof knownMaxStock === "number" ? knownMaxStock : item.maxStock,
      };
    }
    return item;
  });

  if (stockExceeded) {
    dispatchToast(exceededMsg, "warning");
    return items;
  }

  saveCart(newItems);
  return newItems;
}

/**
 * Empties all items from the active user's cart and clears legacy/guest storage keys.
 */
export function clearCart(): CartItem[] {
  if (typeof window !== "undefined") {
    try {
      const activeKey = getCartKey();
      localStorage.setItem(activeKey, "[]");
      localStorage.setItem(CART_KEY, "[]");
      localStorage.setItem("autopro-cart_guest", "[]");

      // Also ensure any email-based or id-based key for the current session is purged
      const rawUser = sessionStorage.getItem("auth_user");
      if (rawUser) {
        try {
          const u = JSON.parse(rawUser);
          if (u && u.email) {
            localStorage.setItem(`autopro-cart_${u.email.toLowerCase().trim()}`, "[]");
          }
          if (u && u.id) {
            localStorage.setItem(`autopro-cart_${u.id}`, "[]");
          }
        } catch {
          /* ignore parse error */
        }
      }

      window.dispatchEvent(new Event("cart-updated"));
      window.dispatchEvent(new Event("cartUpdated"));
    } catch (error) {
      console.error("Failed to clear cart:", error);
    }
  }
  return [];
}
