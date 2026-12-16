import React from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";
import ServiceDetailView from "@/app/components/workshop/ServiceDetailView";
import { WORKSHOP_SERVICES, getServiceBySlug, ServiceItem } from "@/app/data/servicesData";
import { fetchServiceBySlug, getServiceImageUrl } from "@/lib/api";
import { getSiteSettings, absoluteUrl } from "@/lib/seo";

interface ServicePageProps {
  params: Promise<{ slug: string }>;
}

export const instant = false;

async function resolveService(slug: string): Promise<ServiceItem | null> {
  // Query API first so admin updates and deletions are immediately reflected
  try {
    const apiItem = await fetchServiceBySlug(slug);
    if (apiItem) {
      const features = apiItem.features ? apiItem.features.split("\n").map((f) => f.trim()).filter(Boolean) : [];
      while (features.length < 2) features.push("Professional workshop service");
      const resolvedImg = getServiceImageUrl(apiItem) || "/images/workshop/gallery-1.jpg";
      return {
        id: apiItem.slug || String(apiItem.id),
        slug: apiItem.slug,
        title: apiItem.name,
        category: (apiItem.category?.name || "Routine Maintenance") as ServiceItem["category"],
        shortDescription: apiItem.short_description || "",
        fullDescription: apiItem.full_description || apiItem.short_description || "",
        startingPrice: Number(apiItem.starting_price || 0),
        estimatedTime: apiItem.estimated_duration || "1-2 Hours",
        warranty: apiItem.warranty_info || "Standard Warranty",
        rating: Number(apiItem.rating ?? 4.5),
        reviewsCount: Number(apiItem.reviews_count ?? 0),
        image: resolvedImg,
        galleryImages: [resolvedImg],
        keySpecs: apiItem.symptoms_addressed || "",
        features,
        symptoms: apiItem.symptoms_addressed ? apiItem.symptoms_addressed.split("·").map((s) => s.trim()).filter(Boolean) : [],
        processSteps: [],
        packages: [],
        faqs: [],
      };
    }
  } catch {
    // API item not found or backend unreachable, fallback to local static data
  }

  const local = getServiceBySlug(slug);
  if (local) return local;

  return null;
}

export async function generateMetadata({ params }: ServicePageProps): Promise<Metadata> {
  const { slug } = await params;
  const [service, siteSettings] = await Promise.all([
    resolveService(slug),
    getSiteSettings(),
  ]);

  if (!service) {
    return {
      title: "Service Not Found — Panjtan Pak Auto",
      robots: { index: false, follow: false },
    };
  }

  const { baseUrl, enableIndexing } = siteSettings;
  const rawImg = service.image || "/images/workshop/gallery-1.jpg";
  const absoluteImageUrl = absoluteUrl(baseUrl, rawImg);
  const pageUrl = absoluteUrl(baseUrl, `/services/${service.slug}`);

  return {
    title: `${service.title} | Workshop Services`,
    description: service.shortDescription || `${service.title} at Panjtan Pak Auto Workshop with certified technicians and written warranty.`,
    alternates: {
      canonical: pageUrl,
    },
    openGraph: {
      title: `${service.title} — Panjtan Pak Auto`,
      description: service.shortDescription || `${service.title} service with warranty.`,
      url: pageUrl,
      siteName: "Panjtan Pak Auto",
      images: [
        {
          url: absoluteImageUrl,
          alt: service.title,
        },
      ],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: `${service.title} — Panjtan Pak Auto`,
      description: service.shortDescription || `${service.title} service with warranty.`,
      images: [absoluteImageUrl],
    },
    robots: {
      index: enableIndexing,
      follow: enableIndexing,
    },
  };
}

export default async function ServiceDetailPage({ params }: ServicePageProps) {
  const { slug } = await params;
  const service = await resolveService(slug);

  if (!service) {
    notFound();
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900 font-sans selection:bg-blue-600 selection:text-white">
      {/* Top Navbar */}
      <Navbar />

      <main className="flex-1 w-full">
        <ServiceDetailView service={service} />
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}
