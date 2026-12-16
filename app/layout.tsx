import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import ShopContextProvider from "./context/ShopContext";
import { AuthProvider } from "./context/AuthContext";
import { ContactProvider } from "./context/ContactContext";
import { ToastProvider } from "./context/ToastContext";
import AuthModalWrapper from "./components/AuthModalWrapper";
import { getSiteSettings, absoluteUrl } from "@/lib/seo";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const { baseUrl, enableIndexing } = await getSiteSettings();
  const ogImage = absoluteUrl(baseUrl, "/logo.jpg");

  return {
    metadataBase: new URL(baseUrl),
    title: {
      default: "Panjtan Pak Auto — Starter, Alternator & Auto Parts Specialist",
      template: "%s | Panjtan Pak Auto",
    },
    description:
      "Expert starter motor & alternator repair, computerized OBD diagnostics, and genuine auto spare parts. Certified automotive workshop services.",
    alternates: {
      canonical: baseUrl,
    },
    openGraph: {
      title: "Panjtan Pak Auto — Starter, Alternator & Auto Parts Specialist",
      description:
        "Expert starter motor & alternator repair, computerized OBD diagnostics, and genuine auto spare parts.",
      url: baseUrl,
      siteName: "Panjtan Pak Auto",
      images: [{ url: ogImage, width: 1200, height: 630, alt: "Panjtan Pak Auto" }],
      locale: "en_PK",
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

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <ToastProvider>
          <AuthProvider>
            <ContactProvider>
              <ShopContextProvider>
                {children}
                <AuthModalWrapper />
              </ShopContextProvider>
            </ContactProvider>
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
