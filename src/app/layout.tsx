import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Outfit } from "next/font/google";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Monospace",
  description:
    "A distraction-free, subject-oriented workspace for deep study. Notes, PDFs, tasks, and focus timer — all local, offline, and instant.",
  keywords: ["study app", "student workspace", "pdf reader", "notes", "focus timer", "offline"],
  authors: [{ name: "Monospace" }],
  manifest: "/manifest.json",
  icons: {
    // src/app/favicon.ico is served by the App Router file convention.
    icon: "/favicon.ico",
    apple: "/icons/icon-192.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Monospace",
  },
  openGraph: {
    title: "Monospace",
    description: "A distraction-free study workspace. Local-first, offline-ready.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0f0f10",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${outfit.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Apply the saved theme before first paint. The store lives in
            IndexedDB and hydrates asynchronously, which used to paint light
            first and then swap to dark. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var t=localStorage.getItem('monospace_theme');if(t==='dark'||t==='light'){document.documentElement.setAttribute('data-theme',t);}}catch(e){}})();",
          }}
        />
      </head>
      <body className="h-full bg-[var(--bg-primary)] text-[var(--text-primary)] transition-colors duration-200">
        <ServiceWorkerRegistrar />
        {children}
      </body>
    </html>
  );
}
