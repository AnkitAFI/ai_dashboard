import { Metadata } from "next";
import OurVisionContent from "./our-vision-content";
import { graph, page, toScript } from "@/lib/schema";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Our Vision — Building the Intelligence Layer for Indian E-commerce",
  description:
    "Discover the vision behind Insydz. We're building the intelligence backbone for Indian marketplace sellers to power smarter pricing, research, and growth decisions.",
  alternates: {
    canonical: "https://insydz.com/about/our-vision",
  },
  openGraph: {
    title: "Our Vision — Building the Intelligence Layer for Indian E-commerce",
    description:
      "Discover the vision behind Insydz. We're building the intelligence backbone for Indian marketplace sellers to power smarter pricing, research, and growth decisions.",
    url: "https://insydz.com/about/our-vision",
    siteName: "Insydz",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "https://insydz.com/logo.png",
        width: 1200,
        height: 630,
        alt: "Insydz Vision",
      },
    ],
  },
};

const visionSchema = graph(
  page({
    path: "/about/our-vision",
    name: "Our Vision — Building the Intelligence Layer for Indian E-commerce",
    description:
      "Discover the vision behind Insydz. We're building the intelligence backbone for Indian marketplace sellers to power smarter pricing, research, and growth decisions.",
    type: "AboutPage",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Our Vision", path: "/about/our-vision" },
    ],
  })
);

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: toScript(visionSchema) }}
      />
      <OurVisionContent />
    </>
  );
}
