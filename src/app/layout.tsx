import type { Metadata, Viewport } from "next";
import {
  Cormorant_Garamond,
  Lora,
  Playfair_Display,
  Plus_Jakarta_Sans,
  Reenie_Beanie,
} from "next/font/google";
import { PwaInstallGate } from "@/components/PwaInstallGate";
import { PwaRegistrar } from "@/components/PwaRegistrar";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const lora = Lora({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-lora",
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-cormorant",
  display: "swap",
});

const reenieBeanie = Reenie_Beanie({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-reenie-beanie",
  display: "swap",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-playfair",
  display: "swap",
});

export const metadata: Metadata = {
  title: "rangkai. - Buat Video Quote Estetik",
  description:
    "Buat video Reels dan Shorts dengan teks quote estetik secara mudah langsung dari HP.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "rangkai.",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/icon-192.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0C0C0E",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`dark ${plusJakarta.variable} ${lora.variable} ${cormorant.variable} ${reenieBeanie.variable} ${playfair.variable}`}
    >
      <body className="antialiased selection:bg-[#E6A96B]/30 selection:text-white">
        <script
          dangerouslySetInnerHTML={{
            __html:
              "window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__rangkaiInstallPrompt=e;});",
          }}
        />
        <PwaRegistrar />
        <PwaInstallGate>{children}</PwaInstallGate>
      </body>
    </html>
  );
}
