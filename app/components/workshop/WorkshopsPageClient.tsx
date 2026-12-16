"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";
import BookingModal from "@/app/components/BookingModal";
import { useAuth } from "@/app/context/AuthContext";
import { useContactInfo } from "@/app/context/ContactContext";
import {
  fetchPublicWorkshopBays,
  type ApiWorkshopBay,
} from "@/lib/api";
import {
  MapPinIcon,
  PhoneIcon,
  ClockIcon,
  ShieldCheckIcon,
  WrenchIcon,
  CheckIcon,
  EyeIcon,
  CpuChipIcon,
  BoltIcon,
} from "@/app/components/Icons";

/** Parse equipment items stored as newline-separated text or JSON array. */
function parseEquipment(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
    } catch {
      // Fall through to newline split
    }
  }
  return trimmed.split("\n").map((e) => e.trim()).filter(Boolean);
}

export default function WorkshopsPageClient() {
  const { requireAuth, openSignup } = useAuth();
  const { contact } = useContactInfo();
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);

  // Dynamic Workshop Bays state from database
  const [bays, setBays] = useState<ApiWorkshopBay[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function loadBays() {
      try {
        setIsLoading(true);
        setLoadError(null);
        const data = await fetchPublicWorkshopBays();
        if (isMounted) {
          setBays(data || []);
        }
      } catch (err) {
        if (isMounted) {
          console.error("Failed to load workshop bays:", err);
          setLoadError("Could not load workshop facilities. Please try again.");
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }
    loadBays();
    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900 font-sans selection:bg-blue-600 selection:text-white">
      {/* Top Navbar */}
      <Navbar
        onBookServiceClick={() =>
          requireAuth(() => setIsBookingModalOpen(true), {
            message: "Please log in to book a service.",
          })
        }
        onSignupClick={() => openSignup()}
      />

      <main className="flex-1 w-full">
        {/* Light Hero Section matching HeroSection.tsx */}
        <section className="relative w-full pt-10 pb-12 sm:pt-14 sm:pb-16 md:pt-16 md:pb-20 bg-gradient-to-b from-slate-50/80 via-white to-slate-50/40 border-b border-slate-100">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
            {/* Category Tag */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-100 mb-3 sm:mb-4">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse" />
              <span className="text-[11px] sm:text-xs font-bold tracking-widest text-blue-600 uppercase">
                Workshop Facilities
              </span>
            </div>

            {/* Main Heading */}
            <h1 className="text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-slate-900 max-w-3xl mx-auto leading-tight">
              Our Specialized Workshop Bays &amp; Facility
            </h1>

            {/* Subtitle */}
            <p className="mt-3 sm:mt-4 text-sm sm:text-base md:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
              Step inside the regional specialist center for Starter, Alternator, and Auto Electrical repairs. Six engineered service bays equipped with precision diagnostic machinery.
            </p>

            {/* Action Buttons */}
            <div className="mt-6 sm:mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 sm:gap-4 max-w-md sm:max-w-none mx-auto">
              <Link
                href="/book-service"
                className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-98 text-white font-semibold text-sm shadow-md hover:shadow-lg transition-all cursor-pointer text-center"
              >
                Book a Service
              </Link>

              <Link
                href="/services"
                className="px-6 py-3 rounded-xl border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm transition-colors text-center"
              >
                Explore Services &amp; Rates
              </Link>
            </div>

            {/* 4 Stats Cards */}
            <div className="mt-8 sm:mt-10 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 max-w-4xl mx-auto">
              <div className="p-3 sm:p-4 bg-white rounded-xl border border-slate-200/80 shadow-xs text-left">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-2 sm:mb-2.5">
                  <WrenchIcon className="w-4 h-4" />
                </div>
                <div className="text-xl sm:text-2xl md:text-3xl font-black text-blue-600">
                  {isLoading ? "..." : `${bays.length} Bays`}
                </div>
                <div className="text-[11px] sm:text-xs font-medium text-slate-500 mt-0.5 truncate">
                  Specialized Stations
                </div>
              </div>

              <div className="p-3 sm:p-4 bg-white rounded-xl border border-slate-200/80 shadow-xs text-left">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-2 sm:mb-2.5">
                  <ShieldCheckIcon className="w-4 h-4" />
                </div>
                <div className="text-xl sm:text-2xl md:text-3xl font-black text-blue-600">15+</div>
                <div className="text-[11px] sm:text-xs font-medium text-slate-500 mt-0.5 truncate">Certified Technicians</div>
              </div>

              <div className="p-3 sm:p-4 bg-white rounded-xl border border-slate-200/80 shadow-xs text-left">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-2 sm:mb-2.5">
                  <CpuChipIcon className="w-4 h-4" />
                </div>
                <div className="text-xl sm:text-2xl md:text-3xl font-black text-blue-600">100%</div>
                <div className="text-[11px] sm:text-xs font-medium text-slate-500 mt-0.5 truncate">Dyno Tested</div>
              </div>

              <div className="p-3 sm:p-4 bg-white rounded-xl border border-slate-200/80 shadow-xs text-left">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-2 sm:mb-2.5">
                  <BoltIcon className="w-4 h-4" />
                </div>
                <div className="text-xl sm:text-2xl md:text-3xl font-black text-blue-600">12,000+</div>
                <div className="text-[11px] sm:text-xs font-medium text-slate-500 mt-0.5 truncate">Vehicles Serviced</div>
              </div>
            </div>
          </div>
        </section>

        {/* Specialized Workshop Bays Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 md:py-16">
          <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-12">
            <span className="text-xs font-bold tracking-widest text-blue-600 uppercase mb-2 block">
              Facility Tour
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Explore Our Service Bays
            </h2>
            <p className="mt-2 text-xs sm:text-sm md:text-base text-slate-600">
              Each vehicle is routed to a purpose-built station equipped with specialized tools and supervised by certified technicians.
            </p>
          </div>

          {/* Loading Skeleton */}
          {isLoading && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs animate-pulse h-96 flex flex-col justify-between"
                >
                  <div>
                    <div className="w-full h-44 rounded-xl bg-slate-100 mb-4" />
                    <div className="h-5 bg-slate-200 rounded-md w-3/4 mb-3" />
                    <div className="h-3.5 bg-slate-100 rounded-md w-full mb-2" />
                    <div className="h-3.5 bg-slate-100 rounded-md w-5/6" />
                  </div>
                  <div className="pt-3 border-t border-slate-100 h-6 bg-slate-100 rounded-md w-1/2" />
                </div>
              ))}
            </div>
          )}

          {/* Error Message */}
          {!isLoading && loadError && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-8 text-center max-w-lg mx-auto">
              <p className="text-rose-700 text-sm font-medium">{loadError}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-4 py-2 px-4 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* Empty State */}
          {!isLoading && !loadError && bays.length === 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-12 text-center max-w-lg mx-auto shadow-xs">
              <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center mx-auto mb-4">
                <WrenchIcon className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">No Workshop Bays Found</h3>
              <p className="mt-2 text-xs sm:text-sm text-slate-500">
                Workshop stations are currently being updated. Please check back soon or contact our desk directly.
              </p>
              <Link
                href="/services"
                className="inline-block mt-5 py-2.5 px-5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors"
              >
                Browse Services
              </Link>
            </div>
          )}

          {/* Workshop Cards Grid */}
          {!isLoading && !loadError && bays.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
              {bays.map((bay) => {
                const equipmentList = parseEquipment(bay.equipment);
                const displayImage = bay.image_url || "/images/workshop/gallery-1.jpg";

                return (
                  <div
                    key={bay.id}
                    className="flex flex-col justify-between bg-white rounded-2xl p-4 sm:p-5 md:p-6 border border-slate-200/90 shadow-xs hover:shadow-lg hover:border-blue-300 transition-all group"
                  >
                    <div>
                      {/* Bay Image */}
                      <div className="relative w-full h-40 sm:h-44 rounded-xl overflow-hidden mb-4 bg-slate-100 border border-slate-100">
                        <Image
                          src={displayImage}
                          alt={bay.title}
                          fill
                          sizes="(max-width: 768px) 100vw, 33vw"
                          className="object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />

                        <div className="absolute top-2.5 sm:top-3 left-2.5 sm:left-3 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md bg-blue-600 text-white text-[10px] sm:text-[11px] font-bold tracking-wider">
                          {bay.bay_number}
                        </div>

                        {bay.category && (
                          <div className="absolute bottom-2.5 sm:bottom-3 left-2.5 sm:left-3 text-xs font-semibold text-slate-200">
                            {bay.category}
                          </div>
                        )}
                      </div>

                      {/* Title & Desc */}
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-2 group-hover:text-blue-600 transition-colors">
                        {bay.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-4">
                        {bay.description}
                      </p>

                      {/* Equipment Checklist */}
                      {equipmentList.length > 0 && (
                        <div className="py-2.5 px-3 bg-slate-50 rounded-lg text-xs font-medium text-slate-700 mb-4 border border-slate-100">
                          <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1.5">
                            Station Machinery:
                          </span>
                          <ul className="space-y-1">
                            {equipmentList.map((eq, i) => (
                              <li key={i} className="flex items-center gap-1.5 text-xs text-slate-600 min-w-0">
                                <CheckIcon className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                <span className="truncate min-w-0">{eq}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {bay.lead_technician && (
                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                        <span className="text-slate-500 font-medium">Station Lead:</span>
                        <span className="font-semibold text-slate-800">{bay.lead_technician}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Customer Lounge & Facility Amenities */}
        <section className="w-full bg-slate-50/60 border-y border-slate-100 py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              {/* Left Column: Features */}
              <div className="lg:col-span-7">
                <span className="text-xs font-bold tracking-widest text-blue-600 uppercase mb-2 block">
                  Customer Experience
                </span>
                <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight leading-tight">
                  Air-Conditioned Waiting Lounge with Live Bay Views
                </h2>
                <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                  While our specialists service your vehicle, relax in our executive customer lounge. We believe in 100% transparency, offering direct glass viewing windows overlooking each repair bay.
                </p>

                <div className="grid grid-cols-2 gap-4 mt-8 max-w-lg">
                  <div className="p-4 bg-white rounded-xl border border-slate-200/80 shadow-xs">
                    <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-2">
                      <ClockIcon className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-bold text-slate-900">Complimentary Cafe</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Tea, coffee, and water</div>
                  </div>

                  <div className="p-4 bg-white rounded-xl border border-slate-200/80 shadow-xs">
                    <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-2">
                      <CpuChipIcon className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-bold text-slate-900">High-Speed Wi-Fi</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Workstation &amp; charging</div>
                  </div>

                  <div className="p-4 bg-white rounded-xl border border-slate-200/80 shadow-xs">
                    <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-2">
                      <EyeIcon className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-bold text-slate-900">Live Glass Viewing</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Watch your vehicle repair</div>
                  </div>

                  <div className="p-4 bg-white rounded-xl border border-slate-200/80 shadow-xs">
                    <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-2">
                      <ShieldCheckIcon className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-bold text-slate-900">Warranty Receipt</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Official stamp &amp; test report</div>
                  </div>
                </div>
              </div>

              {/* Right Column: Contact & Timings matching ContactSection.tsx */}
              <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-8 shadow-xs">
                <span className="text-xs font-bold tracking-widest text-blue-600 uppercase mb-2 block">
                  Workshop Hours &amp; Location
                </span>
                <h3 className="text-xl font-bold text-slate-900 mb-6">
                  Visit Our Central Workshop
                </h3>

                <div className="space-y-4 text-xs sm:text-sm">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                      <MapPinIcon className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[11px] font-bold text-slate-500 uppercase block">Address</span>
                      <strong className="text-slate-900">{contact.address}</strong>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                      <PhoneIcon className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[11px] font-bold text-slate-500 uppercase block">Direct Line</span>
                      <strong className="text-slate-900">{contact.phone}</strong>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                      <ClockIcon className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[11px] font-bold text-slate-500 uppercase block">Operating Hours</span>
                      <strong className="text-slate-900 block">{contact.workingDays}: {contact.openingHours} &ndash; {contact.closingHours}</strong>
                      <span className="text-xs text-blue-600 font-medium">Sunday: On-Call Electrical Emergency</span>
                    </div>
                  </div>
                </div>

                <div className="mt-8 pt-6 border-t border-slate-100 flex gap-3">
                  <a
                    href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs text-center shadow-xs transition-colors"
                  >
                    Call Workshop
                  </a>
                  <Link
                    href="/book-service"
                    className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 font-semibold text-xs text-center transition-colors cursor-pointer"
                  >
                    Book Service
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <Footer />

      {/* Booking Modal */}
      <BookingModal
        isOpen={isBookingModalOpen}
        onClose={() => setIsBookingModalOpen(false)}
        defaultService="Starter Motor Diagnostics, Repair & Rebuild"
      />
    </div>
  );
}
