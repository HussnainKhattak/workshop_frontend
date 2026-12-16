import type { Metadata } from "next";
import ServicesPageClient from "@/app/components/workshop/ServicesPageClient";
import { getSiteSettings, absoluteUrl } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { baseUrl, enableIndexing } = await getSiteSettings();
  const pageUrl = `${baseUrl}/services`;
  const ogImage = absoluteUrl(baseUrl, "/images/workshop/gallery-1.jpg");

  return {
    title: "Automotive Services & Repairs",
    description:
      "Explore specialized vehicle repair services in Lahore: starter motor rebuilds, alternator rewinding, computerized OBD diagnostics, periodic maintenance, and brake servicing with written warranty.",
    alternates: { canonical: pageUrl },
    openGraph: {
      title: "Automotive Services & Repairs — Panjtan Pak Auto",
      description:
        "Explore specialized vehicle repair services: starter motor rebuilds, alternator rewinding, computerized OBD diagnostics, and routine maintenance.",
      url: pageUrl,
      siteName: "Panjtan Pak Auto",
      images: [{ url: ogImage, width: 1200, height: 630, alt: "Panjtan Pak Auto Workshop Services" }],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: "Automotive Services & Repairs — Panjtan Pak Auto",
      description:
        "Explore specialized vehicle repair services: starter motor rebuilds, alternator rewinding, computerized OBD diagnostics, and routine maintenance.",
      images: [ogImage],
    },
    robots: { index: enableIndexing, follow: enableIndexing },
  };
}

export default function ServicesPage() {
  return <ServicesPageClient />;
}
