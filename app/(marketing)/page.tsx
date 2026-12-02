import { Metadata } from "next";
import LandingContent from "./landing-content";
import { graph, page, software, toScript } from "@/lib/schema";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Amazon & Flipkart Sellers Tool | Marketplace Intelligence Software",
  description:
    "Track competitor prices, research keywords, and win the Buy Box on Amazon & Flipkart. Get instant WhatsApp alerts with Insydz's seller dashboard. Try free.",
  alternates: {
    canonical: "https://insydz.com",
  },
  openGraph: {
    title: "Amazon & Flipkart Sellers Tool | Marketplace Intelligence Software",
    description:
      "Track competitor prices, research keywords, and win the Buy Box on Amazon & Flipkart. Get instant WhatsApp alerts with Insydz's seller dashboard. Try free.",
    url: "https://insydz.com",
    siteName: "Insydz",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "https://insydz.com/logo.png",
        width: 1200,
        height: 630,
        alt: "Insydz - Marketplace Intelligence Software",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Amazon & Flipkart Sellers Tool | Marketplace Intelligence Software",
    description:
      "Track competitor prices, research keywords, and win the Buy Box on Amazon & Flipkart. Get instant WhatsApp alerts with Insydz's seller dashboard. Try free.",
    images: ["https://insydz.com/logo.png"],
  },
};

const homepageSchema = graph(
  page({
    path: "/",
    name: "Amazon & Flipkart Sellers Tool | Marketplace Intelligence Software",
    description:
      "Track competitor prices, research keywords, and win the Buy Box on Amazon & Flipkart. Get instant WhatsApp alerts with Insydz's seller dashboard. Try free.",
    crumbs: [{ name: "Home", path: "/" }],
  }),
  software()
);

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: toScript(homepageSchema) }}
      />
      <LandingContent />
    </>
  );
}
