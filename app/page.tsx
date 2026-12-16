import type { Metadata } from "next";
import HomePageClient from "./components/home/HomePageClient";
import { getSiteSettings, absoluteUrl } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { baseUrl, enableIndexing } = await getSiteSettings();
  const ogImage = absoluteUrl(baseUrl, "/logo.jpg");

  return {
    title: "Panjtan Pak Auto — Starter, Alternator & Auto Parts Specialist",
    description:
      "Expert starter motor & alternator repair, computerized OBD diagnostics, and genuine auto spare parts. Certified automotive workshop services.",
    alternates: {
      canonical: baseUrl,
    },
    openGraph: {
      title: "Panjtan Pak Auto — Starter, Alternator & Auto Parts Specialist",
      description:
        "Expert starter motor & alternator repair, computerized OBD diagnostics, and genuine auto spare parts. Certified automotive workshop services.",
      url: baseUrl,
      siteName: "Panjtan Pak Auto",
      images: [{ url: ogImage, width: 1200, height: 630, alt: "Panjtan Pak Auto Workshop" }],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: "Panjtan Pak Auto — Starter, Alternator & Auto Parts Specialist",
      description:
        "Expert starter motor & alternator repair, computerized OBD diagnostics, and genuine auto spare parts.",
      images: [ogImage],
    },
    robots: {
      index: enableIndexing,
      follow: enableIndexing,
    },
  };
}

export default function HomePage() {
  return <HomePageClient />;
}
