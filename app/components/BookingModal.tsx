"use client";

import React, { useState, useEffect, useRef } from "react";
import { XIcon, CheckIcon } from "./Icons";
import { useAuth } from "@/app/context/AuthContext";
import { createBooking, ApiError } from "@/lib/api";
import {
  isValidPhone,
  isValidDateDDMMYYYY,
  isPastDateDDMMYYYY,
  convertDDMMYYYYToBackend,
  convertBackendToDDMMYYYY,
} from "@/lib/validation";

interface BookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultService?: string;
}

export default function BookingModal({
  isOpen,
  onClose,
  defaultService = "Vehicle Maintenance",
}: BookingModalProps) {
  const { user, requireAuth } = useAuth();
  const [carMake, setCarMake] = useState("Toyota");
  const [carModel, setCarModel] = useState("Corolla 2021");
  const [service, setService] = useState(defaultService);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("10:00");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [minDate, setMinDate] = useState<string | undefined>(undefined);

  const datePickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMinDate(new Date().toISOString().split("T")[0]);
  }, []);

  useEffect(() => {
    if (defaultService) {
      setService(defaultService);
    }
  }, [defaultService]);

  useEffect(() => {
    if (user) {
      if (user.full_name && !name) setName(user.full_name);
      if (user.phone && !phone) setPhone(user.phone.replace(/\D/g, "").slice(0, 11));
    }
  }, [user, name, phone]);

  if (!isOpen) return null;

  const handleNativeDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const isoVal = e.target.value;
    if (isoVal) {
      setDate(convertBackendToDDMMYYYY(isoVal));
      setSubmitError(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    requireAuth(
      async () => {
        // 1. Vehicle Make validation
        if (!carMake.trim()) {
          setSubmitError("Please select a vehicle make.");
          return;
        }

        // 2. Date validation
        const trimmedDate = date.trim();
        if (!trimmedDate) {
          setSubmitError("Please enter a valid appointment date.");
          return;
        }
        if (!isValidDateDDMMYYYY(trimmedDate)) {
          setSubmitError("Please enter a valid appointment date in DD/MM/YYYY format.");
          return;
        }
        if (isPastDateDDMMYYYY(trimmedDate)) {
          setSubmitError("Appointment date cannot be in the past. Please select today or a future date.");
          return;
        }

        // 3. Time validation
        if (!time.trim()) {
          setSubmitError("Please enter a valid appointment time.");
          return;
        }

        // 4. Phone validation: exactly 11 digits
        const cleanPhone = phone.replace(/\D/g, "");
        if (cleanPhone.length !== 11) {
          setSubmitError("Phone number must contain exactly 11 digits.");
          return;
        }

        try {
          setIsSubmitting(true);
          const backendDate = convertDDMMYYYYToBackend(trimmedDate);
          await createBooking({
            service_name: service,
            customer_name: name.trim() || user?.full_name || "Valued Customer",
            customer_phone: cleanPhone,
            customer_email: user?.email || undefined,
            vehicle_make: carMake,
            vehicle_model: carModel,
            preferred_date: backendDate,
            preferred_time: time,
          });
          setIsSubmitted(true);
        } catch (err: unknown) {
          const msg =
            err instanceof ApiError
              ? err.message
              : err instanceof Error
              ? err.message
              : "Failed to record booking. Please try again.";
          setSubmitError(msg);
        } finally {
          setIsSubmitting(false);
        }
      },
      { message: "Please log in to book a service." }
    );
  };

  const handleReset = () => {
    setIsSubmitted(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 bg-slate-900 text-white">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
            <h3 className="font-semibold text-base sm:text-lg tracking-tight">Book a Service at Panjtan Pak Auto</h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <XIcon className="w-5 h-5" />
          </button>
        </div>

        {isSubmitted ? (
          <div className="p-6 sm:p-8 text-center space-y-4">
            <div className="w-14 sm:w-16 h-14 sm:h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
              <CheckIcon className="w-7 sm:w-8 h-7 sm:h-8" />
            </div>
            <h4 className="text-lg sm:text-xl font-bold text-slate-900">Booking Confirmed!</h4>
            <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
              Thank you, <span className="font-semibold text-slate-800">{name || "Valued Customer"}</span>. Your service appointment for{" "}
              <span className="font-semibold text-blue-600">{service}</span> at{" "}
              <span className="font-semibold text-slate-800">Panjtan Pak Auto</span> is scheduled for{" "}
              <span className="font-semibold text-slate-800">{date} at {time}</span>.
            </p>
            <div className="p-3.5 sm:p-4 bg-slate-50 rounded-xl text-left text-xs text-slate-600 space-y-1.5 border border-slate-100">
              <div className="flex justify-between">
                <span className="text-slate-500">Vehicle:</span>
                <span className="font-medium text-slate-800">{carMake} {carModel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Location:</span>
                <span className="font-medium text-slate-800">Panjtan Pak Auto — Service Bay</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Service Guarantee:</span>
                <span className="font-medium text-emerald-600">30-Day Panjtan Pak Auto Warranty</span>
              </div>
            </div>
            <button
              onClick={handleReset}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-3.5 sm:space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Vehicle Make</label>
                <select
                  value={carMake}
                  onChange={(e) => setCarMake(e.target.value)}
                  className="w-full text-xs sm:text-sm border border-slate-200 rounded-lg p-2.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                >
                  <option value="Toyota">Toyota</option>
                  <option value="Honda">Honda</option>
                  <option value="Suzuki">Suzuki</option>
                  <option value="BMW">BMW</option>
                  <option value="Mercedes-Benz">Mercedes-Benz</option>
                  <option value="Audi">Audi</option>
                  <option value="Ford">Ford</option>
                  <option value="Hyundai">Hyundai</option>
                  <option value="Kia">Kia</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Model &amp; Year</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Corolla 2021"
                  value={carModel}
                  onChange={(e) => setCarModel(e.target.value)}
                  className="w-full text-xs sm:text-sm border border-slate-200 rounded-lg p-2.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Required Service</label>
              <select
                value={service}
                onChange={(e) => setService(e.target.value)}
                className="w-full text-xs sm:text-sm border border-slate-200 rounded-lg p-2.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
              >
                <option value="Vehicle Maintenance">Vehicle Maintenance (32 Points Inspection)</option>
                <option value="Engine Diagnostics">Engine Diagnostics &amp; OBD-II Scan</option>
                <option value="Brake Service">Brake Service &amp; Fluid Flush</option>
                <option value="AC &amp; Electrical">AC &amp; Electrical System Re-gas</option>
                <option value="Oil &amp; Filter Change">Oil &amp; Filter Change (OEM Spec)</option>
                <option value="Tyre &amp; Wheel Service">Tyre &amp; 3D Wheel Alignment</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Appointment Date</label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    placeholder="DD/MM/YYYY"
                    value={date}
                    maxLength={10}
                    onChange={(e) => {
                      const val = e.target.value.replace(/[^\d/]/g, "").slice(0, 10);
                      setDate(val);
                      if (submitError) setSubmitError(null);
                    }}
                    className="w-full text-xs sm:text-sm border border-slate-200 rounded-lg p-2.5 pr-10 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        datePickerRef.current?.showPicker();
                      } catch {
                        datePickerRef.current?.focus();
                      }
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-blue-600 p-1 cursor-pointer"
                    title="Choose from calendar"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </button>
                  <input
                    type="date"
                    ref={datePickerRef}
                    min={minDate}
                    onChange={handleNativeDateChange}
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden="true"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Preferred Time</label>
                <input
                  type="time"
                  required
                  value={time}
                  onChange={(e) => {
                    setTime(e.target.value);
                    if (submitError) setSubmitError(null);
                  }}
                  className="w-full text-xs sm:text-sm border border-slate-200 rounded-lg p-2.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Your Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Asad Ali"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full text-xs sm:text-sm border border-slate-200 rounded-lg p-2.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                <input
                  type="tel"
                  required
                  maxLength={11}
                  placeholder="03001234567"
                  value={phone}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/\D/g, "").slice(0, 11);
                    setPhone(clean);
                    if (submitError) setSubmitError(null);
                  }}
                  className="w-full text-xs sm:text-sm border border-slate-200 rounded-lg p-2.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold rounded-xl shadow-md transition-colors cursor-pointer"
              >
                {isSubmitting ? "Submitting Booking..." : "Confirm Appointment"}
              </button>
              {submitError && (
                <p className="mt-2 text-xs text-rose-600 text-center font-medium">{submitError}</p>
              )}
            </div>
            <p className="text-center text-[11px] text-slate-500">
              No advance payment required. Pay directly at the workshop after inspection.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
