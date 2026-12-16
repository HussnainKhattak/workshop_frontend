"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { fetchContactInfo } from "@/lib/api";

export interface ContactData {
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  openingHours: string;
  closingHours: string;
  workingDays: string;
  hours: string;
  workshopName: string;
}

const DEFAULT_CONTACT: ContactData = {
  phone: "+92 300 1234567",
  whatsapp: "+92 300 1234567",
  email: "info@panjtanpakauto.com",
  address: "123 Main Industrial Road",
  openingHours: "9:00 AM",
  closingHours: "7:00 PM",
  workingDays: "Monday \u2013 Saturday",
  hours: "Monday \u2013 Saturday: 9:00 AM \u2013 7:00 PM",
  workshopName: "Panjtan Pak Auto",
};

interface ContactContextType {
  contact: ContactData;
  isLoading: boolean;
  refreshContact: () => Promise<void>;
}

const ContactContext = createContext<ContactContextType>({
  contact: DEFAULT_CONTACT,
  isLoading: false,
  refreshContact: async () => {},
});

export function ContactProvider({ children }: { children: React.ReactNode }) {
  const [contact, setContact] = useState<ContactData>(DEFAULT_CONTACT);
  const [isLoading, setIsLoading] = useState(true);

  const loadContact = useCallback(async () => {
    try {
      const data = await fetchContactInfo();
      if (data) {
        const opening = data.openingHours || data.opening_hours || DEFAULT_CONTACT.openingHours;
        const closing = data.closingHours || data.closing_hours || DEFAULT_CONTACT.closingHours;
        const days = data.workingDays || data.working_days || DEFAULT_CONTACT.workingDays;
        const computedHours = data.hours || `${days}: ${opening} \u2013 ${closing}`;

        setContact({
          phone: data.phone || DEFAULT_CONTACT.phone,
          whatsapp: data.whatsapp || DEFAULT_CONTACT.whatsapp,
          email: data.email || DEFAULT_CONTACT.email,
          address: data.address || DEFAULT_CONTACT.address,
          openingHours: opening,
          closingHours: closing,
          workingDays: days,
          hours: computedHours,
          workshopName: data.workshop_name || data.name || DEFAULT_CONTACT.workshopName,
        });
      }
    } catch (err) {
      // Gracefully fall back to defaults without breaking the UI
      console.warn("Could not load contact info from backend, using defaults:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadContact();

    const handleUpdate = () => {
      loadContact();
    };

    window.addEventListener("contact-updated", handleUpdate);
    return () => {
      window.removeEventListener("contact-updated", handleUpdate);
    };
  }, [loadContact]);

  return (
    <ContactContext.Provider value={{ contact, isLoading, refreshContact: loadContact }}>
      {children}
    </ContactContext.Provider>
  );
}

export function useContactInfo() {
  return useContext(ContactContext);
}

