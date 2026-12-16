"use client";

import React, { useState } from "react";
import Navbar from "../Navbar";
import HeroSection from "../HeroSection";
import BrandsSection from "../BrandsSection";
import PopularServicesSection from "../PopularServicesSection";
import NetworkSection from "../NetworkSection";
import GallerySection from "../GallerySection";
import ReviewsSection from "../ReviewsSection";
import FaqSection from "../FaqSection";
import CtaSection from "../CtaSection";
import ContactSection from "../ContactSection";
import Footer from "../Footer";
import BookingModal from "../BookingModal";
import { useAuth } from "../../context/AuthContext";

export default function HomePageClient() {
  const { requireAuth, openSignup } = useAuth();
  const [isBookingOpen, setIsBookingOpen] = useState(false);
  const [selectedService, setSelectedService] = useState("Vehicle Maintenance");

  const handleOpenBooking = (service?: string) => {
    requireAuth(
      () => {
        if (service) setSelectedService(service);
        setIsBookingOpen(true);
      },
      { message: "Please log in to book a service." }
    );
  };

  const handleSearchFilter = (make: string, service: string, location: string) => {
    if (service) {
      setSelectedService(service);
    }
  };

  const handleScrollToServices = () => {
    const el = document.getElementById("services");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900 font-sans selection:bg-blue-600 selection:text-white">
      {/* Top announcement & Main Navbar */}
      <Navbar
        onBookServiceClick={() => handleOpenBooking()}
        onSignupClick={() => openSignup()}
      />

      <main className="flex-1 w-full">
        {/* Hero Section */}
        <HeroSection
          onSearch={handleSearchFilter}
          onBookServiceClick={() => handleOpenBooking()}
        />

        {/* Brands We Service */}
        <BrandsSection />

        {/* Popular Services */}
        <PopularServicesSection
          onSelectService={(serviceName) => handleOpenBooking(serviceName)}
        />

        {/* About Our Workshop (Quality Assured) */}
        <NetworkSection onExploreServices={handleScrollToServices} />

        {/* Workshop Gallery (Actual Work) */}
        <GallerySection />

        {/* Customer Reviews */}
        <ReviewsSection />

        {/* Frequently Asked Questions */}
        <FaqSection />

        {/* Ready to Service Your Car CTA Banner */}
        <CtaSection
          onBookServiceClick={() => handleOpenBooking()}
          onViewServicesClick={handleScrollToServices}
        />

        {/* Contact Information & Direct Message */}
        <ContactSection />
      </main>

      {/* Footer */}
      <Footer />

      {/* Interactive Booking Modal */}
      <BookingModal
        isOpen={isBookingOpen}
        onClose={() => setIsBookingOpen(false)}
        defaultService={selectedService}
      />
    </div>
  );
}

