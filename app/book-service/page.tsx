import type { Metadata } from "next";
import BookServicePageClient from "@/app/components/workshop/BookServicePageClient";
import { getSiteSettings, absoluteUrl } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { baseUrl, enableIndexing } = await getSiteSettings();
  const pageUrl = `${baseUrl}/book-service`;
  const ogImage = absoluteUrl(baseUrl, "/logo.jpg");

  return {
    title: "Book Workshop Appointment & Get Quote",
    description:
      "Schedule your automotive service or request an instant PKR repair estimate with PKR 0 advance. Select your vehicle make, preferred service, and appointment time online.",
    alternates: {
      canonical: pageUrl,
    },
    openGraph: {
      title: "Book Workshop Appointment & Get Quote — Panjtan Pak Auto",
      description:
        "Schedule your automotive service or request an instant PKR repair estimate with PKR 0 advance.",
      url: pageUrl,
      siteName: "Panjtan Pak Auto",
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: "Book a Service — Panjtan Pak Auto",
        },
      ],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: "Book Workshop Appointment & Get Quote — Panjtan Pak Auto",
      description:
        "Schedule your automotive service or request an instant PKR repair estimate with PKR 0 advance.",
      images: [ogImage],
    },
    robots: {
      index: enableIndexing,
      follow: enableIndexing,
    },
  };
}

export default function BookServicePage() {
  return <BookServicePageClient />;
}
