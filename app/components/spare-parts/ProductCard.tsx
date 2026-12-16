import Link from "next/link";
import Image from "next/image";
import type { Product } from "@/app/types/product";
import { formatPrice } from "@/lib/utils";

interface ProductCardProps {
  product: Product;
  onAddToCart: (product: Product) => void;
}

const ProductCard = ({ product, onAddToCart }: ProductCardProps) => {
  const { id, sku, name, brand, category, price, oldPrice, inStock, images } =
    product;

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
      {/* Image + stock badge */}
      <Link href={`/product/${id}`} className="relative block h-40 bg-slate-100 overflow-hidden">
        {images && images.length > 0 && images[0] ? (
          <Image
            src={images[0]}
            alt={name}
            fill
            sizes="(min-width: 1280px) 20vw, (min-width: 640px) 30vw, 50vw"
            className="object-cover transition-transform duration-300 hover:scale-105"
            onError={(e) => {
              (e.currentTarget as HTMLElement).style.display = "none";
              const fallback = e.currentTarget.parentElement?.querySelector(".product-placeholder");
              if (fallback) (fallback as HTMLElement).style.display = "flex";
            }}
          />
        ) : null}

        {/* Fallback placeholder when no image or image fails to load */}
        <div
          className={`product-placeholder absolute inset-0 flex flex-col items-center justify-center bg-slate-100 text-slate-400 ${
            images && images.length > 0 && images[0] ? "hidden" : "flex"
          }`}
        >
          <svg
            className="w-10 h-10 stroke-current text-slate-300"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M11.42 15.17L17.25 21A2.652 2.652 0 0021 17.25l-5.877-5.877M11.42 15.17l2.496-3.03c.317-.384.74-.626 1.208-.766M11.42 15.17l-4.655 5.653a2.548 2.548 0 11-3.586-3.586l6.837-5.63m5.108-.233c.55-.164 1.163-.188 1.743-.07a4.5 4.5 0 004.486-6.32l-3.27 3.27a1.5 1.5 0 01-2.122-2.122l3.27-3.27a4.5 4.5 0 00-6.32 4.486c.118.58.094 1.193-.07 1.743"
            />
          </svg>
          <span className="text-[11px] font-medium text-slate-400 mt-1 uppercase tracking-wider">
            Spare Part
          </span>
        </div>

        <span
          className={`absolute left-3 top-3 z-10 rounded-md px-2 py-1 text-xs font-medium shadow-xs ${
            inStock ? "bg-green-100 text-green-700" : "bg-red-100 text-red-600"
          }`}
        >
          {inStock ? "In Stock" : "Out of Stock"}
        </span>
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs text-slate-500">SKU: {sku}</p>
        <Link
          href={`/product/${id}`}
          className="mt-1 font-semibold text-slate-900 hover:text-blue-600"
        >
          {name}
        </Link>
        <p className="text-sm text-slate-500">
          {brand} · {category}
        </p>

        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-lg font-semibold text-blue-600">
            {formatPrice(price)}
          </span>
          {oldPrice && (
            <span className="text-sm text-slate-400 line-through">
              {formatPrice(oldPrice)}
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={!inStock}
          onClick={() => onAddToCart(product)}
          className="mt-auto w-full rounded-lg bg-blue-600 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 cursor-pointer"
        >
          {inStock ? "Add to Cart" : "Out of Stock"}
        </button>
      </div>
    </div>
  );
};

export default ProductCard;

