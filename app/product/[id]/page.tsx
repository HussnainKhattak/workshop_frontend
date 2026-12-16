import React from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { Product } from "@/app/types/product";
import type { ApiProductDetail } from "@/lib/api";
import { extractImageFromSeoTitle, resolveMediaUrl } from "@/lib/api";
import { getBackendInternalUrl } from "@/lib/server-backend";
import { getSiteSettings, absoluteUrl } from "@/lib/seo";
import ProductDetailView from "@/app/components/spare-parts/ProductDetailView";

export const instant = false;

/** Fetch a product from the FastAPI backend by its numeric id or slug. */
async function getProduct(idOrSlug: string): Promise<ApiProductDetail | null> {
  try {
    const backendUrl = getBackendInternalUrl();
    const url = `${backendUrl}/api/v1/catalog/products/${idOrSlug}?admin=1`;
    const res = await fetch(url, { next: { revalidate: 60 } });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

/** Map the API response to the frontend Product type. */
function mapApiToProduct(p: ApiProductDetail): Product {
  let images: string[] = [];

  if (p.images.length > 0) {
    images = p.images.map((img) => resolveMediaUrl(img.url));
  } else {
    const embeddedUrl = extractImageFromSeoTitle(p.seo_title);
    if (embeddedUrl) images = [resolveMediaUrl(embeddedUrl)];
  }

  if (images.length === 0) images = ["/products/placeholder.jpg"];

  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    brand: String(p.brand_id ?? ""),
    category: String(p.category_id ?? ""),
    price: parseFloat(p.price),
    oldPrice: p.sale_price ? parseFloat(p.price) : null,
    inStock: p.is_in_stock,
    images,
    compatibility: { make: "", models: [], yearFrom: 0, yearTo: 0 },
  };
}

interface ProductPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { id } = await params;
  const [apiProduct, siteSettings] = await Promise.all([
    getProduct(id),
    getSiteSettings(),
  ]);

  const { baseUrl, enableIndexing } = siteSettings;

  if (!apiProduct || !apiProduct.is_published) {
    return {
      title: !apiProduct
        ? "Product Not Found — Panjtan Pak Auto"
        : `${apiProduct.name} — Panjtan Pak Auto`,
      robots: { index: false, follow: false },
    };
  }

  const pageUrl = absoluteUrl(baseUrl, `/product/${apiProduct.slug || apiProduct.id}`);

  let rawImgUrl: string | null = null;
  if (apiProduct.images && apiProduct.images.length > 0) {
    rawImgUrl = resolveMediaUrl(apiProduct.images[0].url);
  } else {
    const embeddedUrl = extractImageFromSeoTitle(apiProduct.seo_title);
    if (embeddedUrl) rawImgUrl = resolveMediaUrl(embeddedUrl);
  }
  if (!rawImgUrl) rawImgUrl = "/logo.jpg";

  const absoluteImageUrl = absoluteUrl(baseUrl, rawImgUrl);

  const description =
    apiProduct.short_description ??
    `${apiProduct.name} (SKU: ${apiProduct.sku}) — Genuine replacement spare part in stock at Panjtan Pak Auto with warranty.`;

  return {
    title: `${apiProduct.name} | Spare Parts`,
    description,
    alternates: {
      canonical: pageUrl,
    },
    openGraph: {
      title: `${apiProduct.name} — Panjtan Pak Auto Spare Parts`,
      description,
      url: pageUrl,
      siteName: "Panjtan Pak Auto",
      images: [
        {
          url: absoluteImageUrl,
          alt: apiProduct.name,
        },
      ],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: `${apiProduct.name} — Panjtan Pak Auto Spare Parts`,
      description,
      images: [absoluteImageUrl],
    },
    robots: {
      index: enableIndexing,
      follow: enableIndexing,
    },
  };
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { id } = await params;
  const apiProduct = await getProduct(id);

  if (!apiProduct || !apiProduct.is_published) {
    notFound();
  }

  const product = mapApiToProduct(apiProduct);

  // Fetch related products (same category) for the "Related Parts" section
  let relatedProducts: Product[] = [];
  try {
    if (apiProduct.category_id) {
      const backendUrl = getBackendInternalUrl();
      const relUrl = `${backendUrl}/api/v1/catalog/products?category_id=${apiProduct.category_id}&page_size=4`;
      const relRes = await fetch(relUrl, { next: { revalidate: 60 } });
      if (relRes.ok) {
        const relData = await relRes.json();
        relatedProducts = (relData.items as ApiProductDetail[])
          .filter((p) => p.id !== apiProduct.id)
          .slice(0, 4)
          .map(mapApiToProduct);
      }
    }
  } catch {
    // Related products are optional — fail silently
  }

  return <ProductDetailView product={product} relatedProducts={relatedProducts} />;
}
