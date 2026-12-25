/**
 * lib/api.ts — Centralized API client for the FastAPI backend.
 *
 * Security architecture:
 *   Browser → Next.js proxy (/api/v1/...) → FastAPI backend
 *
 * Client-side code uses relative same-origin URLs (/api/v1/...) so the
 * actual backend address is never visible in browser-side JavaScript.
 *
 * Server-side code (Server Components, Route Handlers) reads
 * BACKEND_INTERNAL_URL — a server-only env var without NEXT_PUBLIC_ prefix.
 */

import { clearAuthSession, getAuthToken, notifyAuthExpired, setAuthSession } from "./auth";
import { getBackendInternalUrl } from "./server-backend";

/**
 * Returns the API base URL.
 *
 * - In the browser: empty string → all fetches use relative same-origin paths
 *   like /api/v1/... which are handled by the Next.js proxy route handler.
 * - On the server (SSR/SSG): reads BACKEND_INTERNAL_URL via getBackendInternalUrl().
 *   Throws a safe configuration error if BACKEND_INTERNAL_URL is not set.
 */
export function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    // Browser: use relative paths — the Next.js proxy handles routing to FastAPI
    return "";
  }
  // Server: use the centralized server-only utility (never exposed to browsers)
  return getBackendInternalUrl();
}

/**
 * Server-side direct backend access helper.
 * Re-exports the centralized getBackendInternalUrl utility.
 */
export { getBackendInternalUrl };

// ── Types matching the FastAPI catalog schemas ─────────────────────────────

export interface ApiProductImage {
  id: number;
  url: string;
  alt_text: string | null;
  sort_order: number;
  is_primary: boolean;
}

export interface ApiProductListItem {
  id: number;
  name: string;
  sku: string;
  slug: string;
  category_id: number | null;
  brand_id: number | null;
  category?: ApiCategory | null;
  brand?: ApiBrand | null;
  price: string; // Decimal serialised as string
  sale_price: string | null;
  stock_quantity: number;
  is_in_stock: boolean;
  is_featured: boolean;
  is_bestseller: boolean;
  is_published: boolean;
  images: ApiProductImage[];
  created_at: string;
}

export interface ApiProductDetail extends ApiProductListItem {
  short_description: string | null;
  description: string | null;
  specifications: string | null;
  dimensions: string | null;
  weight_kg: string | null;
  warranty_info: string | null;
  seo_title: string | null;
  seo_description: string | null;
  updated_at: string;
}

export interface ApiPaginatedProducts {
  items: ApiProductListItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface ApiCategory {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  parent_id: number | null;
  is_active: boolean;
  created_at: string;
}

export interface ApiBrand {
  id: number;
  name: string;
  slug: string;
  logo_url: string | null;
  is_active: boolean;
}

export interface ProductCreatePayload {
  name: string;
  sku: string;
  price: number;
  sale_price?: number | null;
  stock_quantity: number;
  description?: string | null;
  short_description?: string | null;
  warranty_info?: string | null;
  is_published: boolean;
  is_featured: boolean;
  is_bestseller?: boolean;
  category_id?: number | null;
  brand_id?: number | null;
  specifications?: string | null;
  dimensions?: string | null;
  weight_kg?: number | null;
  seo_title?: string | null;
  seo_description?: string | null;
}

// ── Media types ────────────────────────────────────────────────────────────

export interface ApiMediaFile {
  id: number;
  original_filename: string;
  stored_filename: string;
  /** Relative URL e.g. "/api/v1/media/files/<uuid>.jpg" */
  url: string;
  mime_type: string;
  file_size_bytes: number;
  is_private: boolean;
  created_at: string;
}

// ── Image-in-description encoding ──────────────────────────────────────────
//
// Because the product list endpoint returns ProductListItem (which has no
// description/seo fields), we embed the uploaded image URL into the product's
// `seo_title` field on creation.  The detail endpoint (GET /products/{slug})
// returns ProductDetail which includes seo_title, so both the admin and
// the public product-detail page can resolve it.
//
// The public product GRID uses the list endpoint.  To make images appear
// there too, ShopContext fetches per-product detail for any product whose
// images[] array is empty — acceptable for small workshop catalogs.
//
// Format stored in seo_title: "__productimg::<absolute-url>"
// The rest of seo_title is left untouched if it has no prefix.

export const PRODUCT_IMG_PREFIX = "__productimg::";

/**
 * Encode a media URL into the seo_title string.
 * Preserves any existing non-image seo_title after the prefix.
 */
export function encodeImageSeoTitle(imageUrl: string): string {
  return `${PRODUCT_IMG_PREFIX}${imageUrl}`;
}

/**
 * Extract the embedded image URL from seo_title (if present).
 * Returns null when the field has no embedded image.
 */
export function extractImageFromSeoTitle(seoTitle: string | null | undefined): string | null {
  if (!seoTitle?.startsWith(PRODUCT_IMG_PREFIX)) return null;
  return seoTitle.slice(PRODUCT_IMG_PREFIX.length).trim() || null;
}

/**
 * Resolve a potentially relative media URL to a safe same-origin or external CDN URL.
 *
 * Ensures that:
 * - Internal backend URLs (e.g. http://127.0.0.1:8000, http://localhost:8000,
 *   or BACKEND_INTERNAL_URL) are stripped to relative same-origin paths (/api/v1/media/files/...).
 * - External CDN URLs (Cloudinary, Unsplash) are preserved.
 * - Legacy /media/files/... paths are routed via the /api/v1/ proxy.
 */
export function resolveMediaUrl(url: string): string {
  if (!url) return "";
  let cleanUrl = url.trim();

  if (cleanUrl.startsWith("http://") || cleanUrl.startsWith("https://")) {
    try {
      const parsed = new URL(cleanUrl);
      const isLocalhostBackend =
        (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost") &&
        parsed.port === "8000";

      let matchesBackendEnv = false;
      if (typeof window === "undefined" && process.env.BACKEND_INTERNAL_URL) {
        try {
          const envParsed = new URL(process.env.BACKEND_INTERNAL_URL);
          matchesBackendEnv = parsed.host === envParsed.host;
        } catch {
          // invalid env URL ignored
        }
      }

      if (isLocalhostBackend || matchesBackendEnv) {
        cleanUrl = parsed.pathname + parsed.search;
      } else {
        // External CDN URL (Cloudinary, Unsplash, etc.)
        return cleanUrl;
      }
    } catch {
      // Invalid URL syntax — fall through to relative resolution
    }
  }

  if (!cleanUrl.startsWith("/")) {
    cleanUrl = `/${cleanUrl}`;
  }

  // Route any legacy direct /media/files/... requests through the Next.js API proxy
  if (cleanUrl.startsWith("/media/files/")) {
    cleanUrl = `/api/v1${cleanUrl}`;
  }

  return cleanUrl;
}

// ── HTTP helpers ───────────────────────────────────────────────────────────

/**
 * Custom error class that carries the HTTP status code so callers can
 * distinguish network failures (no status) from API rejections (status ≥ 400).
 */
export class ApiError extends Error {
  public readonly availableStock?: number;
  public readonly productName?: string;
  public readonly productId?: number;
  public readonly errorCode?: string;

  constructor(
    public readonly status: number | null,
    message: string,
    extra?: {
      availableStock?: number;
      productName?: string;
      productId?: number;
      errorCode?: string;
    }
  ) {
    super(message);
    this.name = "ApiError";
    if (extra) {
      this.availableStock = extra.availableStock;
      this.productName = extra.productName;
      this.productId = extra.productId;
      this.errorCode = extra.errorCode;
    }
  }

  /** True when the server returned 401 Unauthorized */
  get isUnauthorized() {
    return this.status === 401;
  }

  /** True when the server returned 403 Forbidden */
  get isForbidden() {
    return this.status === 403;
  }

  /** True when the server returned 409 Conflict */
  get isConflict() {
    return this.status === 409;
  }

  /** True when the request never reached the server (network error / backend down) */
  get isNetworkError() {
    return this.status === null;
  }
}

/**
 * Transforms raw backend errors, FastAPI validation arrays, status codes,
 * and technical database messages into clean, user-friendly feedback.
 */
export function formatUserFriendlyErrorMessage(
  status: number | null,
  rawMessage: unknown,
  bodyObj?: any
): string {
  // 1. Network / connection failures
  if (status === null) {
    if (typeof window !== "undefined" && !navigator.onLine) {
      return "You appear to be offline. Please check your internet connection and try again.";
    }
    const rawStr = typeof rawMessage === "string" ? rawMessage : "";
    if (rawStr && !rawStr.toLowerCase().includes("failed to fetch")) {
      return `Connection error: ${rawStr}`;
    }
    return `Unable to reach the API server at ${getApiBaseUrl()}. Please ensure the backend is running and CORS is permitted.`;
  }

  // Check structured error body first (from InsufficientStockError or similar)
  const parsedObj =
    bodyObj && typeof bodyObj === "object"
      ? bodyObj
      : rawMessage && typeof rawMessage === "object"
      ? (rawMessage as any)
      : null;

  if (parsedObj) {
    if (parsedObj.error_code === "INSUFFICIENT_STOCK" || status === 409) {
      const avail =
        typeof parsedObj.available_stock === "number"
          ? parsedObj.available_stock
          : null;
      const name =
        typeof parsedObj.product_name === "string"
          ? parsedObj.product_name.trim()
          : "";

      if (avail !== null) {
        if (avail <= 0) {
          return name
            ? `Sorry, '${name}' is currently out of stock. Please remove it from your cart before placing your order.`
            : "Sorry, this product is currently out of stock. Please remove it from your cart before placing your order.";
        }
        const units = avail === 1 ? "1 unit" : `${avail} units`;
        const verb = avail === 1 ? "is" : "are";
        return name
          ? `Sorry, only ${units} of ${name} ${verb} currently available. Please adjust the quantity in your cart before placing your order.`
          : `Sorry, only ${units} ${verb} currently available. Please adjust the quantity in your cart before placing your order.`;
      }
    }
  }

  // 2. Parse rawMessage if object or JSON array
  let text = "";
  if (typeof rawMessage === "string") {
    text = rawMessage.trim();
    if (text.startsWith("[") && text.endsWith("]")) {
      try {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) {
          return formatValidationArray(parsed);
        }
      } catch {
        /* proceed with text */
      }
    }
  } else if (Array.isArray(rawMessage)) {
    return formatValidationArray(rawMessage);
  } else if (rawMessage && typeof rawMessage === "object") {
    const obj = rawMessage as Record<string, unknown>;
    text = String(obj.message || obj.detail || JSON.stringify(rawMessage));
  } else {
    text = String(rawMessage || "");
  }

  const lower = text.toLowerCase();

  // 3. Technical errors (database, SQL, tracebacks, internal server errors)
  if (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    lower.includes("internal server error") ||
    lower.includes("traceback") ||
    lower.includes("sqlalchemy") ||
    lower.includes("asyncpg") ||
    lower.includes("psycopg") ||
    lower.includes("syntax error") ||
    lower.includes("relation \"") ||
    lower.includes("duplicate key value")
  ) {
    return "We couldn't process your request right now. Please try again in a moment.";
  }

  // 4. Stock availability & inventory limits
  if (
    lower.includes("stock") ||
    lower.includes("available") ||
    lower.includes("exceeds") ||
    status === 409
  ) {
    // Regex matching
    const exceedsMatch = text.match(/exceeds available stock\s*\((\d+)\)/i);
    const availMatch = text.match(/available:?\s*(\d+)/i);
    const onlyMatch = text.match(/only\s+(\d+)\s+(?:unit|item)s?/i);
    const nameMatch = text.match(/(?:for|of)\s+['"]?([^'".]+)['"]?/i);
    const prodName = nameMatch ? nameMatch[1].trim() : "";

    const matchedAvail = exceedsMatch
      ? exceedsMatch[1]
      : availMatch
      ? availMatch[1]
      : onlyMatch
      ? onlyMatch[1]
      : null;

    if (matchedAvail !== null) {
      const avail = parseInt(matchedAvail, 10);
      if (avail <= 0) {
        return prodName
          ? `Sorry, '${prodName}' is currently out of stock. Please remove it from your cart before placing your order.`
          : "Sorry, this product is currently out of stock. Please remove it from your cart before placing your order.";
      }
      const units = avail === 1 ? "1 unit" : `${avail} units`;
      const verb = avail === 1 ? "is" : "are";
      return prodName
        ? `Sorry, only ${units} of ${prodName} ${verb} currently available. Please adjust the quantity in your cart before placing your order.`
        : `Sorry, only ${units} ${verb} currently available. Please adjust the quantity in your cart before placing your order.`;
    }

    if (lower.includes("sorry") || lower.includes("out of stock") || lower.includes("adjust")) {
      return text;
    }
  }

  // 5. Authentication & authorization
  if (status === 401 || lower.includes("credentials") || lower.includes("token expired") || lower.includes("not authenticated")) {
    if (lower.includes("incorrect") || lower.includes("invalid password") || lower.includes("invalid email")) {
      return "Invalid email or password. Please check your credentials.";
    }
    return "Your session has expired. Please log in again.";
  }
  if (status === 403 || lower.includes("permission denied") || lower.includes("deactivated")) {
    if (lower.includes("deactivated")) {
      return "This account has been deactivated. Please contact support.";
    }
    return "You do not have permission to perform this action.";
  }

  // 6. Common business rules
  if (lower.includes("already exists")) {
    if (lower.includes("email")) {
      return "An account with this email address already exists. Please sign in instead.";
    }
    if (lower.includes("sku")) {
      return "A product with this SKU already exists. Please choose a different SKU.";
    }
    return text;
  }
  if (lower.includes("cart is empty")) {
    return "Your cart is empty. Please add products before checking out.";
  }
  if (lower.includes("only cash on delivery")) {
    return "Cash on Delivery is the only accepted payment method at this time.";
  }

  // 7. Resource Not Found
  if (status === 404 || lower.includes("not found")) {
    return text.includes("not found") ? text : "The requested resource could not be found.";
  }

  // 8. Default fallback
  return text || "An unexpected error occurred. Please try again.";
}

function formatValidationArray(errors: any[]): string {
  const messages: string[] = [];
  for (const item of errors) {
    if (typeof item === "string") {
      messages.push(item);
      continue;
    }
    const loc = Array.isArray(item.loc) ? item.loc.join(" ") : "";
    const locLower = loc.toLowerCase();
    const msg = item.msg || "";

    if (locLower.includes("phone")) {
      messages.push("Phone number must contain exactly 11 digits.");
    } else if (locLower.includes("email")) {
      messages.push("Please enter a valid email address.");
    } else if (locLower.includes("name")) {
      messages.push("Please enter your full name.");
    } else if (locLower.includes("address")) {
      messages.push("Please provide your complete delivery address.");
    } else if (locLower.includes("city")) {
      messages.push("Please select or enter your city.");
    } else if (locLower.includes("password")) {
      messages.push("Password must be at least 8 characters long.");
    } else if (locLower.includes("date")) {
      messages.push("Please choose a valid booking date.");
    } else if (locLower.includes("time")) {
      messages.push("Please select a preferred time slot.");
    } else {
      const field = loc.replace(/^body\s*/i, "").trim();
      messages.push(field ? `${field}: ${msg}` : msg);
    }
  }
  return messages.filter(Boolean).join(" ") || "Please check the information you entered.";
}

let refreshPromise: Promise<boolean> | null = null;

/**
 * Single-flight mutex coordinator for token refreshes.
 * Ensures parallel 401s coalesce into a single refresh request.
 */
export async function executeTokenRefresh(): Promise<boolean> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const url = `${getApiBaseUrl()}/api/v1/auth/refresh`;
      const res = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!res.ok) {
        if (typeof window !== "undefined") {
          clearAuthSession({ silent: true });
          notifyAuthExpired();
        }
        return false;
      }

      // Sync rotated access_token silently so retries use the fresh Bearer token alongside HttpOnly cookies
      if (typeof window !== "undefined") {
        const data = await res.json().catch(() => null);
        if (data && typeof data.access_token === "string" && data.access_token) {
          setAuthSession(data.access_token, undefined, { silent: true });
        }
      }

      // Refresh successful — browser receives new HttpOnly cookies
      return true;
    } catch {
      if (typeof window !== "undefined") {
        clearAuthSession({ silent: true });
        notifyAuthExpired();
      }
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${getApiBaseUrl()}${path}`;
  const token = getAuthToken();

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> ?? {}),
  };

  if (token && !headers["Authorization"]) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      credentials: "include",
      headers,
    });
  } catch (networkErr: unknown) {
    const errorMsg = networkErr instanceof Error ? networkErr.message : String(networkErr || "");
    const cleanMessage = formatUserFriendlyErrorMessage(null, errorMsg);
    throw new ApiError(null, cleanMessage);
  }

  if (!res.ok) {
    const isRetry = Boolean((options as any)?._isRetry);
    const isAuthPath =
      path.includes("/auth/login") ||
      path.includes("/auth/refresh") ||
      path.includes("/auth/otp") ||
      path.includes("/auth/register") ||
      path.includes("/auth/logout");

    // Automatically refresh on 401 and retry once
    if (res.status === 401 && !isRetry && !isAuthPath) {
      const refreshed = await executeTokenRefresh();
      if (refreshed) {
        return apiFetch<T>(path, {
          ...options,
          _isRetry: true,
        } as RequestInit);
      }
    }

    let rawDetail: unknown = `HTTP ${res.status}`;
    let bodyObj: any = null;
    try {
      bodyObj = await res.json();
      if (bodyObj && bodyObj.detail !== undefined) {
        rawDetail = bodyObj.detail;
      }
    } catch {
      // ignore JSON parse failure
    }
    const cleanMessage = formatUserFriendlyErrorMessage(res.status, rawDetail, bodyObj);
    const extra =
      bodyObj && typeof bodyObj === "object"
        ? {
            availableStock:
              typeof bodyObj.available_stock === "number"
                ? bodyObj.available_stock
                : undefined,
            productName:
              typeof bodyObj.product_name === "string"
                ? bodyObj.product_name
                : undefined,
            productId:
              typeof bodyObj.product_id === "number"
                ? bodyObj.product_id
                : undefined,
            errorCode:
              typeof bodyObj.error_code === "string"
                ? bodyObj.error_code
                : undefined,
          }
        : undefined;
    throw new ApiError(res.status, cleanMessage, extra);
  }

  // 204 No Content
  if (res.status === 204) return undefined as unknown as T;

  return res.json() as Promise<T>;
}

// ── Media API ──────────────────────────────────────────────────────────────

/**
 * Upload a file to the backend media storage.
 * Returns the stored media record including the relative URL.
 */
export async function uploadMedia(file: File): Promise<ApiMediaFile> {
  const url = `${getApiBaseUrl()}/api/v1/media/upload`;
  const body = new FormData();
  body.append("file", file);
  body.append("is_private", "false");

  const token = getAuthToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers,
    body,
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const b = await res.json();
      detail = b?.detail
        ? typeof b.detail === "string"
          ? b.detail
          : JSON.stringify(b.detail)
        : detail;
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }
  return res.json() as Promise<ApiMediaFile>;
}

// ── Catalog API ────────────────────────────────────────────────────────────

export interface ProductFilterOptions {
  search?: string;
  category_id?: number | number[] | string;
  brand_id?: number | number[] | string;
  category?: string | string[];
  brand?: string | string[];
  in_stock?: boolean;
  min_price?: number;
  max_price?: number;
  sort?: string;
  include_all?: boolean;
}

/**
 * Fetch a paginated list of published products (ProductListItem — no description/seo fields).
 */
export async function fetchProducts(
  page = 1,
  page_size = 100,
  publishedOnly = true,
  filters?: ProductFilterOptions
): Promise<ApiPaginatedProducts> {
  const params = new URLSearchParams({
    page: String(page),
    page_size: String(page_size),
  });
  if (publishedOnly && !filters?.include_all) params.set("published_only", "true");
  if (filters?.include_all) params.set("include_all", "true");
  if (filters?.search?.trim()) params.set("search", filters.search.trim());
  if (filters?.sort) params.set("sort", filters.sort);
  if (filters?.in_stock !== undefined) params.set("in_stock", String(filters.in_stock));
  if (filters?.min_price !== undefined) params.set("min_price", String(filters.min_price));
  if (filters?.max_price !== undefined) params.set("max_price", String(filters.max_price));

  if (filters?.category_id !== undefined && filters?.category_id !== null) {
    const val = Array.isArray(filters.category_id) ? filters.category_id.join(",") : String(filters.category_id);
    if (val) params.set("category_id", val);
  }
  if (filters?.brand_id !== undefined && filters?.brand_id !== null) {
    const val = Array.isArray(filters.brand_id) ? filters.brand_id.join(",") : String(filters.brand_id);
    if (val) params.set("brand_id", val);
  }
  if (filters?.category) {
    const val = Array.isArray(filters.category) ? filters.category.join(",") : String(filters.category);
    if (val) params.set("category", val);
  }
  if (filters?.brand) {
    const val = Array.isArray(filters.brand) ? filters.brand.join(",") : String(filters.brand);
    if (val) params.set("brand", val);
  }

  return apiFetch<ApiPaginatedProducts>(
    `/api/v1/catalog/products?${params.toString()}`
  );
}

/**
 * Fetch all products for the admin dashboard (published + unpublished),
 * with full detail including seo_title (for legacy image fallback).
 *
 * Strategy: list all products first, then batch-fetch detail for any that
 * have no images[] records yet (these carry the image URL in seo_title).
 * Products that already have product_images records are returned as-is.
 */
export async function fetchAdminProducts(
  filters?: ProductFilterOptions
): Promise<ApiPaginatedProducts> {
  const data = await fetchProducts(1, 200, false, { ...filters, include_all: true });

  const withImages = data.items.filter((p) => p.images.length > 0);
  const withoutImages = data.items.filter((p) => p.images.length === 0);

  if (withoutImages.length === 0) {
    return data;
  }

  // Batch-fetch detail for products without images to get seo_title
  const detailResults = await Promise.allSettled(
    withoutImages.map((p) =>
      apiFetch<ApiProductDetail>(`/api/v1/catalog/products/${p.slug}?admin=1`)
        .catch(() =>
          // If published_only blocks the slug endpoint, try by id
          apiFetch<ApiProductDetail>(`/api/v1/catalog/products/${p.slug}`)
        )
    )
  );

  const resolvedItems: ApiProductListItem[] = [
    ...withImages,
    ...detailResults
      .filter(
        (r): r is PromiseFulfilledResult<ApiProductDetail> =>
          r.status === "fulfilled"
      )
      .map((r) => r.value as ApiProductListItem),
  ];

  return {
    ...data,
    items: resolvedItems,
  };
}

/**
 * Fetch all published products with full detail (includes seo_title which
 * carries the embedded image URL for products uploaded via the admin form).
 *
 * Strategy: get the list first (fast), then batch-fetch detail for any
 * product whose images[] array is empty. For small workshop catalogs this
 * is acceptable and avoids any backend changes.
 */
export async function fetchPublicProductsWithImages(
  filters?: ProductFilterOptions
): Promise<ApiProductDetail[]> {
  const listData = await fetchProducts(1, 200, true, filters);
  const items = listData.items;

  // Products already have images from the product_images table — no extra fetch needed
  const withImages = items.filter((p) => p.images.length > 0);
  const withoutImages = items.filter((p) => p.images.length === 0);

  if (withoutImages.length === 0) {
    return items as ApiProductDetail[];
  }

  // Batch-fetch detail for products without images to get seo_title (embedded image URL)
  const detailResults = await Promise.allSettled(
    withoutImages.map((p) =>
      apiFetch<ApiProductDetail>(`/api/v1/catalog/products/${p.slug}`)
    )
  );

  const resolved: ApiProductDetail[] = [
    // Products with product_images records — cast to detail (images field is present)
    ...(withImages as ApiProductDetail[]),
    // Products where we got the detail successfully
    ...detailResults
      .filter((r): r is PromiseFulfilledResult<ApiProductDetail> => r.status === "fulfilled")
      .map((r) => r.value),
  ];

  return resolved;
}

/** Fetch a single product by its slug. */
export async function fetchProductBySlug(
  slug: string
): Promise<ApiProductDetail> {
  return apiFetch<ApiProductDetail>(`/api/v1/catalog/products/${slug}`);
}

/** Fetch a single product by its numeric id. */
export async function fetchProductById(
  id: number
): Promise<ApiProductDetail> {
  return apiFetch<ApiProductDetail>(`/api/v1/catalog/products/${id}`);
}

/** Create a new product (admin). No auth token required in local dev. */
export async function createProduct(
  payload: ProductCreatePayload
): Promise<ApiProductDetail> {
  return apiFetch<ApiProductDetail>(`/api/v1/catalog/products`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** Update an existing product (admin). */
export async function updateProduct(
  id: number,
  payload: Partial<ProductCreatePayload>
): Promise<ApiProductDetail> {
  return apiFetch<ApiProductDetail>(`/api/v1/catalog/products/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

/** Delete a product (admin). */
export async function deleteProduct(id: number): Promise<void> {
  return apiFetch<void>(`/api/v1/catalog/products/${id}`, {
    method: "DELETE",
  });
}

/**
 * Attach a Cloudinary image URL to a product's product_images table.
 * Call this after uploadMedia() with the absolute Cloudinary URL returned.
 * @param productId - numeric product id
 * @param url - absolute Cloudinary CDN URL
 * @param isPrimary - set as primary image (default: true for first image)
 */
export async function attachProductImage(
  productId: number,
  url: string,
  isPrimary = true
): Promise<ApiProductImage> {
  return apiFetch<ApiProductImage>(
    `/api/v1/catalog/products/${productId}/images`,
    {
      method: "POST",
      body: JSON.stringify({ url, is_primary: isPrimary }),
    }
  );
}

/**
 * Remove all images from a product's product_images table.
 * Does NOT delete the Cloudinary asset — only the product_images records.
 * Call this before attaching a new image when replacing an existing one.
 */
export async function clearProductImages(productId: number): Promise<void> {
  return apiFetch<void>(`/api/v1/catalog/products/${productId}/images`, {
    method: "DELETE",
  });
}

/** Fetch all active root categories (no subcategories). */
export async function fetchCategories(): Promise<ApiCategory[]> {
  return apiFetch<ApiCategory[]>(`/api/v1/catalog/categories?root_only=true`);
}

/** Fetch subcategories belonging to a specific parent category. */
export async function fetchSubcategories(parentCategoryId: number): Promise<ApiCategory[]> {
  return apiFetch<ApiCategory[]>(
    `/api/v1/catalog/categories/${parentCategoryId}/subcategories`
  );
}

/** Fetch all active brands. */
export async function fetchBrands(): Promise<ApiBrand[]> {
  return apiFetch<ApiBrand[]>(`/api/v1/catalog/brands`);
}

// ── Auth API ───────────────────────────────────────────────────────────────

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  full_name: string;
  email: string;
  phone: string;
  password: string;
  confirm_password: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user_id: number;
  email: string;
  full_name: string;
  role: string;
}

export interface UserProfileResponse {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  role: string;
  is_active: boolean;
  created_at: string;
}

// ── OTP Verification API ───────────────────────────────────────────────────

export interface SignupResponse {
  message: string;
  email: string;
  user_id: number;
  is_verified: boolean;
  resend_after_seconds: number;
}

export interface SendOtpPayload {
  email: string;
}

export interface SendOtpResponse {
  message: string;
  email: string;
  resend_after_seconds: number;
}

export interface VerifyOtpPayload {
  email: string;
  otp_code: string;
}

/** Submit 5-field signup form (Step 1). Creates unverified account and dispatches 6-digit OTP. */
export async function registerUser(payload: RegisterPayload): Promise<SignupResponse> {
  return apiFetch<SignupResponse>("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** Verify OTP code (Step 2). Activates account (is_verified = True) and returns authentication session. */
export async function verifySignupOtp(payload: VerifyOtpPayload): Promise<AuthResponse> {
  return apiFetch<AuthResponse>("/api/v1/auth/otp/verify", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** Resend OTP code with 60-second cooldown enforcement. */
export async function resendSignupOtp(email: string): Promise<SendOtpResponse> {
  return apiFetch<SendOtpResponse>("/api/v1/auth/otp/resend", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

/** Authenticate user with email and password. */
export async function loginUser(payload: LoginPayload): Promise<AuthResponse> {
  return apiFetch<AuthResponse>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** Get the currently authenticated user's profile. */
export async function getCurrentUser(): Promise<UserProfileResponse> {
  return apiFetch<UserProfileResponse>("/api/v1/auth/me");
}

/** Log out the user and clear session cookies. */
export async function logoutUser(): Promise<{ message: string }> {
  try {
    return await apiFetch<{ message: string }>("/api/v1/auth/logout", {
      method: "POST",
    });
  } catch {
    return { message: "Logged out" };
  }
}

export async function logoutAllDevices(): Promise<{ message: string }> {
  try {
    return await apiFetch<{ message: string }>("/api/v1/auth/logout-all", {
      method: "POST",
    });
  } catch {
    return { message: "Logged out of all devices" };
  }
}

export interface ChangePasswordPayload {
  current_password: string;
  new_password: string;
  confirm_new_password: string;
}

export interface ChangeEmailRequestPayload {
  new_email: string;
}

export interface VerifyChangeEmailPayload {
  new_email: string;
  otp_code: string;
}

export interface ChangeEmailResponse {
  status: string;
  message: string;
  new_email: string;
  resend_cooldown_seconds?: number;
  resend_after_seconds?: number;
}

/** Change password for authenticated customer. */
export async function changePassword(
  payload: ChangePasswordPayload
): Promise<{ status: string; message: string }> {
  return apiFetch<{ status: string; message: string }>("/api/v1/auth/change-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** Request email address change (sends 6-digit OTP to new email). */
export async function requestChangeEmail(
  payload: ChangeEmailRequestPayload
): Promise<ChangeEmailResponse> {
  return apiFetch<ChangeEmailResponse>("/api/v1/auth/change-email/request", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** Verify OTP to complete email address change. */
export async function verifyChangeEmail(
  payload: VerifyChangeEmailPayload
): Promise<UserProfileResponse> {
  return apiFetch<UserProfileResponse>("/api/v1/auth/change-email/verify", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// ── Orders & Checkout ────────────────────────────────────────────────────────

export interface ApiOrderItem {
  id: number;
  product_id: number | null;
  product_name: string;
  product_sku: string;
  unit_price: string | number;
  quantity: number;
  line_total: string | number;
}

export interface ApiOrderResponse {
  id: number;
  order_number: string;
  user_id: number | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  delivery_address: string | null;
  delivery_city: string | null;
  delivery_postal_code: string | null;
  fulfillment_method: "delivery" | "pickup";
  customer_notes: string | null;
  subtotal: string | number;
  delivery_charge: string | number;
  total: string | number;
  payment_method: string;
  payment_status: "pending" | "paid" | "refunded";
  status: string;
  items: ApiOrderItem[];
  created_at: string;
  updated_at: string;
}

export interface CheckoutPayload {
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  fulfillment_method: "delivery" | "pickup";
  delivery_address?: string | null;
  delivery_city?: string | null;
  delivery_postal_code?: string | null;
  payment_method: "cod";
  customer_notes?: string | null;
  items?: {
    product_id: number;
    quantity: number;
  }[];
}

/** Submit a new customer checkout order request (COD). */
export async function checkoutOrder(payload: CheckoutPayload): Promise<ApiOrderResponse> {
  return apiFetch<ApiOrderResponse>("/api/v1/orders/checkout", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** Fetch authenticated customer order history. */
export async function fetchMyOrders(): Promise<ApiOrderResponse[]> {
  return apiFetch<ApiOrderResponse[]>("/api/v1/orders/my-orders");
}

/** Customer cancel their own eligible order. */
export async function cancelCustomerOrder(orderNumber: string): Promise<ApiOrderResponse> {
  return apiFetch<ApiOrderResponse>(`/api/v1/orders/${encodeURIComponent(orderNumber)}/cancel`, {
    method: "POST",
  });
}

/** Fetch all customer orders for staff / admin. */
export async function fetchAdminOrders(status?: string): Promise<ApiOrderResponse[]> {
  const query = status && status !== "All" ? `?status=${encodeURIComponent(status)}` : "";
  return apiFetch<ApiOrderResponse[]>(`/api/v1/orders${query}`);
}

/** Update order status as an administrator. */
export async function updateAdminOrderStatus(
  orderId: number,
  status: string,
  paymentStatus?: string
): Promise<ApiOrderResponse> {
  return apiFetch<ApiOrderResponse>(`/api/v1/orders/${orderId}/status`, {
    method: "PATCH",
    body: JSON.stringify({
      status: status.toLowerCase().replace(/\s+/g, "_"),
      ...(paymentStatus ? { payment_status: paymentStatus.toLowerCase() } : {}),
    }),
  });
}

// ── Service Bookings API ───────────────────────────────────────────────────

export interface ApiBooking {
  id: number;
  service_id: number | null;
  user_id: number | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  vehicle_make: string | null;
  vehicle_model: string | null;
  vehicle_year: number | null;
  preferred_date: string | null;
  preferred_time: string | null;
  message: string | null;
  service_name_snapshot: string | null;
  status: "pending" | "confirmed" | "in_progress" | "completed" | "cancelled" | "rejected";
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface BookingCreatePayload {
  service_id?: number | null;
  service_name?: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  vehicle_make?: string | null;
  vehicle_model?: string | null;
  vehicle_year?: number | null;
  preferred_date?: string | null;
  preferred_time?: string | null;
  message?: string | null;
}

/** Customer submit workshop service booking. */
export async function createBooking(payload: BookingCreatePayload): Promise<ApiBooking> {
  return apiFetch<ApiBooking>("/api/v1/bookings", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** Customer fetch their own bookings. */
export async function fetchMyBookings(): Promise<ApiBooking[]> {
  return apiFetch<ApiBooking[]>("/api/v1/bookings/my-bookings");
}

/** Admin fetch all customer service bookings. */
export async function fetchAdminBookings(status?: string): Promise<ApiBooking[]> {
  const query = status && status !== "All" ? `?status=${encodeURIComponent(status.toLowerCase())}` : "";
  return apiFetch<ApiBooking[]>(`/api/v1/bookings${query}`);
}

/** Admin update service booking status. */
export async function updateAdminBookingStatus(
  bookingId: number,
  status: string,
  adminNotes?: string | null
): Promise<ApiBooking> {
  return apiFetch<ApiBooking>(`/api/v1/bookings/${bookingId}/status`, {
    method: "PATCH",
    body: JSON.stringify({
      status: status.toLowerCase(),
      ...(adminNotes !== undefined ? { admin_notes: adminNotes } : {}),
    }),
  });
}

// ── Reports & Dashboard Summary API ────────────────────────────────────────

export interface DashboardSummary {
  total_orders: number;
  pending_orders: number;
  total_revenue: string | number;
  orders_by_status: Record<string, number>;
  total_customers: number;
  active_customers: number;
  total_inquiries: number;
  total_bookings: number;
  pending_bookings: number;
  active_products: number;
  total_quotes: number;
  low_stock_count: number;
  low_stock_items?: {
    product_id: number;
    name: string;
    sku: string;
    stock_quantity: number;
  }[];
  best_sellers?: {
    product_id: number | null;
    product_name: string;
    product_sku: string;
    total_quantity_sold: number;
    total_revenue: string | number;
  }[];
}

/** Admin fetch real-time dashboard analytics & metrics. */
export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  return apiFetch<DashboardSummary>("/api/v1/reports/summary");
}

// ── Workshop Contact Info API ──────────────────────────────────────────────

export interface WorkshopContactInfo {
  id?: number;
  name?: string;
  workshop_name?: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  openingHours: string;
  closingHours: string;
  workingDays: string;
  opening_hours?: string;
  closing_hours?: string;
  working_days?: string;
  hours?: string;
  updated_at?: string;
}

export interface WorkshopContactPayload {
  phone: string;
  whatsapp?: string;
  email: string;
  address: string;
  openingHours: string;
  closingHours: string;
  workingDays: string;
}

/** Fetch public workshop contact information. */
export async function fetchContactInfo(): Promise<WorkshopContactInfo> {
  return apiFetch<WorkshopContactInfo>("/api/v1/content/contact-info");
}

/** Admin update global workshop contact information in database. */
export async function updateAdminContactInfo(
  payload: WorkshopContactPayload
): Promise<WorkshopContactInfo> {
  return apiFetch<WorkshopContactInfo>("/api/v1/content/contact-info", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

// ── Contact Submissions API ────────────────────────────────────────────────

export interface ContactMessagePayload {
  name?: string;
  phone: string;
  email?: string;
  subject?: string;
  message: string;
}

export interface ApiContactSubmission {
  id: number;
  user_id?: number | null;
  name: string;
  phone: string;
  email?: string | null;
  subject: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

/** Authenticated customer sends a direct contact message. */
export async function submitContactMessage(
  payload: ContactMessagePayload
): Promise<ApiContactSubmission> {
  return apiFetch<ApiContactSubmission>("/api/v1/contact", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// ── Services Catalog API ───────────────────────────────────────────────────

export interface ApiServiceCategory {
  id: number;
  name: string;
  slug: string;
  is_active: boolean;
  created_at: string;
}

export interface ApiServiceImage {
  id: number;
  url: string;
  alt_text: string | null;
  is_primary: boolean;
  sort_order: number;
}

export interface ApiServiceListItem {
  id: number;
  name: string;
  slug: string;
  category_id: number | null;
  short_description: string | null;
  estimated_duration: string | null;
  starting_price: string | number | null;
  request_quote: boolean;
  is_published: boolean;
  is_featured: boolean;
  placement: string;
  primary_image_url?: string | null;
  image_url?: string | null;
  image?: string | null;
  rating?: number | null;
  reviews_count?: number | null;
  features?: string | null;
  warranty_info?: string | null;
  symptoms_addressed?: string | null;
  category?: ApiServiceCategory | null;
  images: ApiServiceImage[];
  created_at: string;
}

export interface ApiServiceDetail extends ApiServiceListItem {
  full_description?: string | null;
  service_process?: string | null;
  applicable_vehicles?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  updated_at: string;
}

export interface ServiceCreatePayload {
  name: string;
  category_id?: number | null;
  short_description?: string | null;
  full_description?: string | null;
  symptoms_addressed?: string | null;
  service_process?: string | null;
  applicable_vehicles?: string | null;
  estimated_duration?: string | null;
  starting_price?: number | null;
  request_quote?: boolean;
  warranty_info?: string | null;
  is_published?: boolean;
  is_featured?: boolean;
  placement?: string;
  primary_image_url?: string | null;
  image_url?: string | null;
  image?: string | null;
  rating?: number | null;
  reviews_count?: number | null;
  features?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
}

export interface ServiceUpdatePayload extends Partial<ServiceCreatePayload> {}

/**
 * Robustly resolve a service's image URL across primary_image_url, image_url,
 * image, or nested images array.
 */
export function getServiceImageUrl(service: Partial<ApiServiceListItem> | null | undefined): string | null {
  if (!service) return null;
  if (service.primary_image_url && typeof service.primary_image_url === "string" && service.primary_image_url.trim()) {
    return service.primary_image_url.trim();
  }
  if (service.image_url && typeof service.image_url === "string" && service.image_url.trim()) {
    return service.image_url.trim();
  }
  if (service.image && typeof service.image === "string" && service.image.trim()) {
    return service.image.trim();
  }
  if (service.images && Array.isArray(service.images) && service.images.length > 0) {
    const primary = service.images.find((img) => img.is_primary) || service.images[0];
    if (primary?.url && typeof primary.url === "string" && primary.url.trim()) {
      return primary.url.trim();
    }
  }
  return null;
}

/** Fetch published services for public site (e.g., Homepage or Services page). */
export async function fetchPublicServices(params?: {
  category_id?: number;
  is_featured?: boolean;
  placement?: string;
}): Promise<ApiServiceListItem[]> {
  const q = new URLSearchParams();
  if (params?.category_id !== undefined) q.set("category_id", String(params.category_id));
  if (params?.is_featured !== undefined) q.set("is_featured", String(params.is_featured));
  if (params?.placement !== undefined) q.set("placement", params.placement);
  q.set("published_only", "true");
  const queryStr = q.toString();
  return apiFetch<ApiServiceListItem[]>(`/api/v1/services/${queryStr ? `?${queryStr}` : ""}`, {
    cache: "no-store",
  });
}

/** Fetch all services for admin dashboard (published & unpublished), optionally filtered by placement. */
export async function fetchAdminServices(params?: {
  placement?: string;
}): Promise<ApiServiceListItem[]> {
  const q = new URLSearchParams();
  q.set("published_only", "false");
  if (params?.placement && params.placement !== "ALL" && params.placement !== "VIEW_ALL") {
    q.set("placement", params.placement);
  }
  const queryStr = q.toString();
  return apiFetch<ApiServiceListItem[]>(`/api/v1/services/?${queryStr}`, {
    cache: "no-store",
  });
}

/** Fetch single service by slug. */
export async function fetchServiceBySlug(slug: string): Promise<ApiServiceDetail> {
  return apiFetch<ApiServiceDetail>(`/api/v1/services/${slug}`);
}

/** Fetch active service categories. */
export async function fetchServiceCategories(): Promise<ApiServiceCategory[]> {
  return apiFetch<ApiServiceCategory[]>("/api/v1/services/categories");
}

/** Admin create a new service category. */
export async function createServiceCategory(name: string): Promise<ApiServiceCategory> {
  return apiFetch<ApiServiceCategory>("/api/v1/services/categories", {
    method: "POST",
    body: JSON.stringify({ name, is_active: true }),
  });
}

/** Admin create a new workshop service. */
export async function createService(payload: ServiceCreatePayload): Promise<ApiServiceDetail> {
  return apiFetch<ApiServiceDetail>("/api/v1/services/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** Admin update a workshop service. */
export async function updateService(
  id: number,
  payload: ServiceUpdatePayload
): Promise<ApiServiceDetail> {
  return apiFetch<ApiServiceDetail>(`/api/v1/services/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

/** Admin delete a workshop service. */
export async function deleteService(id: number): Promise<void> {
  return apiFetch<void>(`/api/v1/services/${id}`, {
    method: "DELETE",
  });
}

// ── Workshop Bays API ────────────────────────────────────────────────────────

export interface ApiWorkshopBay {
  id: number;
  bay_number: string;
  title: string;
  category?: string | null;
  description: string;
  image_url?: string | null;
  equipment?: string | null;
  lead_technician?: string | null;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface WorkshopBayCreatePayload {
  bay_number: string;
  title: string;
  category?: string | null;
  description: string;
  image_url?: string | null;
  equipment?: string | null;
  lead_technician?: string | null;
  sort_order?: number;
  is_active?: boolean;
}

export interface WorkshopBayUpdatePayload {
  bay_number?: string;
  title?: string;
  category?: string | null;
  description?: string;
  image_url?: string | null;
  equipment?: string | null;
  lead_technician?: string | null;
  sort_order?: number;
  is_active?: boolean;
}

/** Public: Fetch active workshop bay cards for /workshops. */
export async function fetchPublicWorkshopBays(): Promise<ApiWorkshopBay[]> {
  return apiFetch<ApiWorkshopBay[]>("/api/v1/content/workshop-bays?active_only=true", {
    cache: "no-store",
  });
}

/** Admin: Fetch all workshop bay cards (active and inactive) for management. */
export async function fetchAdminWorkshopBays(): Promise<ApiWorkshopBay[]> {
  return apiFetch<ApiWorkshopBay[]>("/api/v1/content/workshop-bays?active_only=false", {
    cache: "no-store",
  });
}

/** Admin: Create a new workshop bay card. */
export async function createWorkshopBay(payload: WorkshopBayCreatePayload): Promise<ApiWorkshopBay> {
  return apiFetch<ApiWorkshopBay>("/api/v1/content/workshop-bays", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** Admin: Update an existing workshop bay card. */
export async function updateWorkshopBay(
  id: number,
  payload: WorkshopBayUpdatePayload
): Promise<ApiWorkshopBay> {
  return apiFetch<ApiWorkshopBay>(`/api/v1/content/workshop-bays/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

/** Admin: Delete a workshop bay card. */
export async function deleteWorkshopBay(id: number): Promise<void> {
  return apiFetch<void>(`/api/v1/content/workshop-bays/${id}`, {
    method: "DELETE",
  });
}

// ── Site SEO Settings ────────────────────────────────────────────────────────

export interface ApiSiteSettings {
  id: number;
  site_title: string;
  meta_description: string;
  canonical_base_url: string;
  og_image_url: string;
  enable_indexing: boolean;
  siteTitle?: string;
  metaDescription?: string;
  canonicalUrl?: string;
  ogImageUrl?: string;
  enableIndexing?: boolean;
  updated_at?: string;
}

export interface SiteSettingsUpdatePayload {
  site_title: string;
  meta_description: string;
  canonical_base_url: string;
  og_image_url?: string;
  enable_indexing: boolean;
}

/** Retrieve current site SEO settings. */
export async function fetchSiteSettings(): Promise<ApiSiteSettings> {
  return apiFetch<ApiSiteSettings>("/api/v1/content/site-settings");
}

/** Admin: Update site SEO settings. */
export async function updateSiteSettings(
  payload: SiteSettingsUpdatePayload
): Promise<ApiSiteSettings> {
  return apiFetch<ApiSiteSettings>("/api/v1/content/site-settings", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}







