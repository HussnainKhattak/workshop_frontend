"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { fetchPublicServices, type ApiServiceListItem } from "@/lib/api";

interface PopularServicesSectionProps {
  onSelectService: (serviceName: string) => void;
}

interface DisplayService {
  id: number;
  category: string;
  title: string;
  description: string;
  specs: string;
}

export default function PopularServicesSection({ onSelectService }: PopularServicesSectionProps) {
  const [services, setServices] = useState<DisplayService[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function loadServices() {
      try {
        setIsLoading(true);
        // Fetch services placed specifically on the Home Page
        const data = await fetchPublicServices({ placement: "HOME" });

        if (isMounted && data) {
          const mapped: DisplayService[] = data.map((item: ApiServiceListItem) => {
            const specs =
              item.symptoms_addressed ||
              [
                item.estimated_duration ? `Time: ${item.estimated_duration}` : null,
                item.warranty_info ? `Warranty: ${item.warranty_info}` : null,
              ]
                .filter(Boolean)
                .join(" · ") ||
              "Professional Workshop Service";

            return {
              id: item.id,
              category: item.category?.name || "Routine Care",
              title: item.name,
              description: item.short_description || "Professional automotive service tailored to your vehicle.",
              specs,
            };
          });
          setServices(mapped);
        }
      } catch (err) {
        console.error("Failed to load workshop services from API:", err);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadServices();

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <section id="services" className="w-full py-16 bg-slate-50/60 border-b border-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-xs font-bold tracking-widest text-blue-600 uppercase mb-2 block">
            Comprehensive Care
          </span>
          <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">
            Popular Services
          </h2>
          <p className="mt-2 text-sm sm:text-base text-slate-600">
            Professional services for your vehicle, all in one place.
          </p>
        </div>

        {/* 6 Services Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {isLoading ? (
            // Skeleton Loaders
            Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={`skeleton-${idx}`}
                className="flex flex-col justify-between bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs animate-pulse"
              >
                <div>
                  <div className="h-6 w-24 bg-slate-200 rounded-md mb-4" />
                  <div className="h-6 w-3/4 bg-slate-200 rounded-md mb-2" />
                  <div className="h-4 w-full bg-slate-100 rounded-md mb-2" />
                  <div className="h-4 w-5/6 bg-slate-100 rounded-md mb-4" />
                </div>
                <div>
                  <div className="h-9 w-full bg-slate-100 rounded-lg mb-4" />
                  <div className="h-4 w-28 bg-slate-200 rounded-md" />
                </div>
              </div>
            ))
          ) : services.length === 0 ? (
            <div className="col-span-full py-12 text-center text-slate-400 bg-white border border-slate-200 rounded-2xl">
              No workshop services currently available.
            </div>
          ) : (
            services.map((srv) => (
              <div
                key={srv.id}
                className="flex flex-col justify-between bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs hover:shadow-lg hover:border-blue-300 transition-all group"
              >
                <div>
                  {/* Category Badge */}
                  <div className="inline-block px-2.5 py-1 rounded-md bg-slate-100 group-hover:bg-blue-50 text-[11px] font-semibold text-slate-600 group-hover:text-blue-600 transition-colors mb-4 border border-slate-200/60">
                    {srv.category}
                  </div>

                  {/* Title */}
                  <h3 className="text-lg font-bold text-slate-900 mb-2 group-hover:text-blue-600 transition-colors">
                    {srv.title}
                  </h3>

                  {/* Description */}
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-4">
                    {srv.description}
                  </p>
                </div>

                <div>
                  {/* Specs / Highlights */}
                  <div className="py-2.5 px-3 bg-slate-50 rounded-lg text-xs font-medium text-slate-700 mb-4 border border-slate-100 flex items-center justify-between">
                    <span>{srv.specs}</span>
                  </div>

                  {/* View Service Link */}
                  <button
                    type="button"
                    onClick={() => onSelectService(srv.title)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 group-hover:translate-x-0.5 transition-all cursor-pointer"
                  >
                    <span>View Service</span>
                    <span aria-hidden="true">&rarr;</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* View All Services CTA Button */}
        <div className="mt-12 text-center">
          <Link
            href="/services"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-sm font-bold shadow-xs hover:shadow transition-all group"
          >
            <span>Explore All 7+ Specialized Workshop Services</span>
            <span className="text-blue-600 group-hover:translate-x-1 transition-transform">
              &rarr;
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}
