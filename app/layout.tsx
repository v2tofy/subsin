import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Inter, Noto_Sans_Sinhala, Plus_Jakarta_Sans } from "next/font/google";
import "glisse/styles.css";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const notoSansSinhala = Noto_Sans_Sinhala({
  variable: "--font-noto-sinhala",
  subsets: ["sinhala"],
  weight: ["400", "500", "600", "700"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "SubSin",
  description:
    "Translate English .srt subtitles into natural spoken Sinhala in seconds with 100% locked timestamps and UTF-8 .si.srt output.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${inter.variable} ${notoSansSinhala.variable} antialiased`}
    >
      <body className="bg-[#F5F5F7] dark:bg-[#1C1C1E] text-[#1D1D1F] dark:text-white antialiased selection:bg-[#007AFF]/20 min-h-dvh flex flex-col">
        {children}
        <Script
          id="al5sm-ad-tag"
          strategy="afterInteractive"
        >{`(function(s){s.dataset.zone='12447217',s.src='https://al5sm.com/tag.min.js'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')))`}</Script>
        <Script
          id="n6wxm-vignette-tag"
          strategy="afterInteractive"
        >{`(function(s){s.dataset.zone='12447328',s.src='https://n6wxm.com/vignette.min.js'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')))`}</Script>
      </body>
    </html>
  );
}
