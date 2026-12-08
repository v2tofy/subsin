import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About Us | SubSin",
  description:
    "Learn how SubSin translates English .srt subtitles into natural spoken Sinhala while keeping original timecodes intact.",
  alternates: {
    canonical: "/about",
  },
};

export default function AboutLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
