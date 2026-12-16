import type { Metadata } from "next";
import WorkshopsPageClient from "@/app/components/workshop/WorkshopsPageClient";
import { getSiteSettings, absoluteUrl } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { baseUrl, enableIndexing } = await getSiteSettings();
  const pageUrl = `${baseUrl}/workshops`;
  const ogImage = absoluteUrl(baseUrl, "/images/workshop/network-facility.jpg");

  return {
    title: "Specialized Workshop Bays & Facilities",
    description:
      "Tour our 6 specialized automotive workshop bays in Lahore: starter & alternator dyno testing lab, computerized ECU diagnostics, express maintenance, brake rotor lathe, and AC repair facilities.",
    alternates: { canonical: pageUrl },
    openGraph: {
      title: "Specialized Workshop Bays & Facilities — Panjtan Pak Auto",
      description:
        "Tour our 6 specialized automotive workshop bays: electrical testing lab, ECU diagnostics, maintenance lane, and engine overhaul facilities.",
      url: pageUrl,
      siteName: "Panjtan Pak Auto",
      images: [{ url: ogImage, width: 1200, height: 630, alt: "Panjtan Pak Auto Workshop Bays" }],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: "Specialized Workshop Bays & Facilities — Panjtan Pak Auto",
      description:
        "Tour our 6 specialized automotive workshop bays: electrical testing lab, ECU diagnostics, maintenance lane, and engine overhaul facilities.",
      images: [ogImage],
    },
    robots: { index: enableIndexing, follow: enableIndexing },
  };
}

export default function WorkshopsPage() {
  return <WorkshopsPageClient />;
}
