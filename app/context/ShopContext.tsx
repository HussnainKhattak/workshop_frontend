"use client";

import React, {
  createContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from "react";
import type { Product } from "@/app/types/product";
import {
  loadCart,
  addToCart as addToCartLib,
  removeFromCart as removeFromCartLib,
  updateCartQuantity as updateCartQuantityLib,
  clearCart as clearCartLib,
  type CartItem,
} from "@/lib/cart";
import {
  fetchPublicProductsWithImages,
  fetchCategories,
  fetchBrands,
  extractImageFromSeoTitle,
  resolveMediaUrl,
  ApiError,
} from "@/lib/api";
import type { ApiProductDetail, ApiCategory, ApiBrand } from "@/lib/api";
import { useAuth } from "./AuthContext";

import { PREDEFINED_BRANDS, PREDEFINED_CATEGORIES } from "@/app/components/admin/adminData";

// Cart map: { productId: quantity }
export type CartItems = Record<number, number>;

export interface ShopContextType {
  products: Product[];
  categories: string[];
  brands: string[];
  /** Full category objects from the API, including IDs (root categories only). */
  apiCategories: ApiCategory[];
  cartItems: CartItems;
  cartList: CartItem[];
  addToCart: (productOrId: number | string | Product, qty?: number) => void;
  removeFromCart: (id: number | string) => void;
  updateQuantity: (id: number | string, delta: number) => void;
  clearCart: () => void;
  cartCount: number;
  refreshProducts: () => void;
  /** True while the initial product fetch is in progress */
  isLoadingProducts: boolean;
  /** Set when the product catalog could not be loaded (e.g. backend down) */
  productsError: string | null;
}

export const ShopContext = createContext<ShopContextType>({
  products: [],
  categories: [],
  brands: [],
  apiCategories: [],
  cartItems: {},
  cartList: [],
  addToCart: () => {},
  removeFromCart: () => {},
  updateQuantity: () => {},
  clearCart: () => {},
  cartCount: 0,
  refreshProducts: () => {},
  isLoadingProducts: true,
  productsError: null,
});

/**
 * Map a FastAPI ProductDetail to the frontend Product type.
 *
 * Brand and category are resolved to their display names using the
 * provided lookup maps so the customer page can filter and display
 * human-readable names instead of raw numeric IDs.
 *
 * Image resolution priority:
 *  1. images[] from the product_images table (proper uploads via attachProductImage)
 *  2. seo_title field with "__productimg::<url>" prefix (legacy fallback for old records)
 *  3. Placeholder
 */
function mapApiProduct(
  p: ApiProductDetail,
  brandMap: Map<number, string>,
  categoryMap: Map<number, string>
): Product {
  let images: string[] = [];

  if (p.images.length > 0) {
    // Proper product_images table records — absolute Cloudinary URLs
    images = p.images.map((img) => resolveMediaUrl(img.url));
  } else {
    // Fallback: image URL embedded in seo_title by the admin form (legacy)
    const embeddedUrl = extractImageFromSeoTitle(p.seo_title);
    if (embeddedUrl) {
      images = [resolveMediaUrl(embeddedUrl)];
    }
  }

  if (images.length === 0) {
    images = ["/products/placeholder.jpg"];
  }

  // Resolve numeric IDs or relationship objects to human-readable names for display and filtering
  const brandName = p.brand?.name || (p.brand_id != null ? (brandMap.get(p.brand_id) ?? "") : "");
  const parentCatName = p.category?.parent_id ? (categoryMap.get(p.category.parent_id) ?? "") : "";
  const directCatName = p.category?.name || (p.category_id != null ? (categoryMap.get(p.category_id) ?? "") : "");
  const categoryName = parentCatName || directCatName;
  const subCategoryName = parentCatName ? directCatName : "";

  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    brand: brandName,
    category: categoryName,
    category_id: p.category_id,
    parent_category_id: p.category?.parent_id ?? null,
    parent_category_name: parentCatName,
    subCategory: subCategoryName,
    price: parseFloat(p.price),
    oldPrice: p.sale_price ? parseFloat(p.price) : null,
    inStock: p.is_in_stock,
    stock_quantity: p.stock_quantity,
    images,
    compatibility: { make: "", models: [], yearFrom: 0, yearTo: 0 },
    // Extra display-only fields
    slug: p.slug,
    is_featured: p.is_featured,
  } as Product & { slug: string; is_featured: boolean };
}

export const ShopContextProvider = ({ children }: { children: ReactNode }) => {
  const [productsList, setProductsList] = useState<Product[]>([]);
  const [categoriesList, setCategoriesList] = useState<string[]>([]);
  const [apiCategoriesList, setApiCategoriesList] = useState<ApiCategory[]>([]);
  const [brandsList, setBrandsList] = useState<string[]>([]);
  const [cartCount, setCartCount] = useState<number>(0);
  const [cartItems, setCartItems] = useState<CartItems>({});
  const [cartList, setCartList] = useState<CartItem[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState<boolean>(true);
  const [productsError, setProductsError] = useState<string | null>(null);

  // Stable refs: numeric ID → display name, used by loadProducts without causing re-renders
  const brandMapRef = React.useRef<Map<number, string>>(new Map());
  const categoryMapRef = React.useRef<Map<number, string>>(new Map());

  // ── Fetch categories from FastAPI ────────────────────────────────────────
  const loadCategories = useCallback(async () => {
    try {
      const data = await fetchCategories();
      if (data.length > 0) {
        setApiCategoriesList(data);
        const names = data.map((c) => c.name);
        setCategoriesList(names);
        const map = new Map(data.map((c) => [c.id, c.name]));
        categoryMapRef.current = map;
      }
    } catch {
      // Keep default fallback categories if API is unreachable
    }
  }, []);

  // ── Fetch brands from FastAPI ────────────────────────────────────────────
  const loadBrands = useCallback(async () => {
    try {
      const data = await fetchBrands();
      if (data.length > 0) {
        const names = data.map((b) => b.name);
        setBrandsList(names);
        const map = new Map(data.map((b) => [b.id, b.name]));
        brandMapRef.current = map;
      }
    } catch {
      // Keep default fallback brands if API is unreachable
    }
  }, []);

  // ── Fetch products from FastAPI (with image resolution) ──────────────────
  const loadProducts = useCallback(async () => {
    setIsLoadingProducts(true);
    setProductsError(null);
    try {
      const details = await fetchPublicProductsWithImages();
      setProductsList(
        details.map((p) => mapApiProduct(p, brandMapRef.current, categoryMapRef.current))
      );
    } catch (err) {
      const message =
        err instanceof ApiError && err.isNetworkError
          ? "Could not connect to the server. Please check your connection."
          : "Failed to load products. Please try refreshing the page.";
      setProductsError(message);
      console.error("[ShopContext] Failed to fetch products:", err);
    } finally {
      setIsLoadingProducts(false);
    }
  }, []);

  useEffect(() => {
    // Load taxonomy lookups first so products can resolve brand/category names on first load
    const init = async () => {
      await Promise.allSettled([loadCategories(), loadBrands()]);
      await loadProducts();
    };
    init();

    // When admin adds/updates/deletes a product, refresh the public catalog and taxonomies
    const handleRefresh = async () => {
      await Promise.allSettled([loadCategories(), loadBrands()]);
      await loadProducts();
    };
    window.addEventListener("products-updated", handleRefresh);
    return () => window.removeEventListener("products-updated", handleRefresh);
  }, [loadProducts, loadCategories, loadBrands]);

  // ── Synchronize cart state with lib/cart (localStorage + events) ─────────
  const syncCart = useCallback(() => {
    const items = loadCart();
    setCartList(items);
    const count = items.reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
    setCartCount(count);

    const itemsMap: CartItems = {};
    items.forEach((item) => {
      const numId = typeof item.id === "number" ? item.id : Number(item.id);
      if (!isNaN(numId)) {
        itemsMap[numId] = (itemsMap[numId] || 0) + (Number(item.qty) || 1);
      }
    });
    setCartItems(itemsMap);
  }, []);

  useEffect(() => {
    syncCart();
    window.addEventListener("cart-updated", syncCart);
    window.addEventListener("cartUpdated", syncCart);
    window.addEventListener("auth-updated", syncCart);
    window.addEventListener("storage", syncCart);

    return () => {
      window.removeEventListener("cart-updated", syncCart);
      window.removeEventListener("cartUpdated", syncCart);
      window.removeEventListener("auth-updated", syncCart);
      window.removeEventListener("storage", syncCart);
    };
  }, [syncCart]);

  const { requireAuth } = useAuth();

  const addToCart = (productOrId: number | string | Product, qty = 1) => {
    requireAuth(
      () => {
        let product: Product | undefined;
        if (typeof productOrId === "object" && productOrId !== null) {
          product = productOrId;
        } else {
          const targetId = String(productOrId);
          product = productsList.find(
            (p) => String(p.id) === targetId || (p.sku && p.sku === targetId)
          );
        }

        if (!product) {
          console.warn("[ShopContext] Product not found in catalog for:", productOrId);
          return;
        }

        addToCartLib({
          id: product.id,
          sku: product.sku,
          name: product.name,
          price: typeof product.price === "number" ? product.price : Number(product.price) || 0,
          oldPrice: product.oldPrice ? Number(product.oldPrice) : null,
          image: product.images[0] || "/products/placeholder.jpg",
          brand: product.brand,
          category: product.category,
          qty: qty > 0 ? qty : 1,
          maxStock:
            typeof product.stock_quantity === "number"
              ? product.stock_quantity
              : product.inStock
              ? 9999
              : 0,
        });

        // Immediately sync in-memory state
        syncCart();
      },
      { message: "Please sign in to add this spare part to your cart" }
    );
  };

  const removeFromCart = (id: number | string) => {
    removeFromCartLib(id);
    syncCart();
  };

  const updateQuantity = (id: number | string, delta: number) => {
    const targetId = String(id);
    const prod = productsList.find(
      (p) => String(p.id) === targetId || (p.sku && p.sku === targetId)
    );
    const knownMaxStock =
      typeof prod?.stock_quantity === "number" ? prod.stock_quantity : undefined;
    updateCartQuantityLib(id, delta, knownMaxStock);
    syncCart();
  };

  const clearCart = () => {
    clearCartLib();
    syncCart();
  };

  return (
    <ShopContext.Provider
      value={{
        products: productsList,
        categories:
          categoriesList.length > 0
            ? Array.from(new Set([...PREDEFINED_CATEGORIES, ...categoriesList]))
            : PREDEFINED_CATEGORIES,
        brands:
          brandsList.length > 0
            ? Array.from(new Set([...PREDEFINED_BRANDS, ...brandsList]))
            : PREDEFINED_BRANDS,
        apiCategories: apiCategoriesList,
        cartItems,
        cartList,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        cartCount,
        refreshProducts: loadProducts,
        isLoadingProducts,
        productsError,
      }}
    >
      {children}
    </ShopContext.Provider>
  );
};

export default ShopContextProvider;
