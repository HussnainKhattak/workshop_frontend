import type { Metadata } from "next";
import SparePartsPageClient from "@/app/components/spare-parts/SparePartsPageClient";
import { getSiteSettings, absoluteUrl } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { baseUrl, enableIndexing } = await getSiteSettings();
  const pageUrl = `${baseUrl}/spare-parts`;
  const ogImage = absoluteUrl(baseUrl, "/logo.jpg");

  return {
    title: "Genuine Automotive Spare Parts",
    description:
      "Buy 100% genuine replacement car parts with nationwide delivery across Pakistan. Starters, alternators, brake pads, filters, spark plugs, sensors, and engine oils.",
    alternates: {
      canonical: pageUrl,
    },
    openGraph: {
      title: "Genuine Automotive Spare Parts — Panjtan Pak Auto",
      description:
        "Buy 100% genuine replacement car parts: starters, alternators, brake pads, filters, spark plugs, sensors, and engine oils with warranty.",
      url: pageUrl,
      siteName: "Panjtan Pak Auto",
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: "Panjtan Pak Auto Spare Parts",
        },
      ],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: "Genuine Automotive Spare Parts — Panjtan Pak Auto",
      description:
        "Buy 100% genuine replacement car parts: starters, alternators, brake pads, filters, spark plugs, sensors, and engine oils with warranty.",
      images: [ogImage],
    },
    robots: {
      index: enableIndexing,
      follow: enableIndexing,
    },
  };
}

export default function SparePartsPage() {
  return <SparePartsPageClient />;
}
