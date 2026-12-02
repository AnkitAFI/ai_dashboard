import { Metadata } from "next";
import CareersContent from "./careers-content";
import { graph, page, toScript } from "@/lib/schema";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Careers at Insydz — Join Our Team of Builders",
  description:
    "Work at Insydz and help build the intelligence layer for Indian e-commerce. Explore open roles in product, engineering, and growth at India's leading analytics platform.",
  alternates: {
    canonical: "https://insydz.com/about/careers",
  },
  openGraph: {
    title: "Careers at Insydz — Join Our Team of Builders",
    description:
      "Work at Insydz and help build the intelligence layer for Indian e-commerce. Explore open roles in product, engineering, and growth at India's leading analytics platform.",
    url: "https://insydz.com/about/careers",
    siteName: "Insydz",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "https://insydz.com/logo.png",
        width: 1200,
        height: 630,
        alt: "Careers at Insydz",
      },
    ],
  },
};

const careersSchema = graph(
  page({
    path: "/about/careers",
    name: "Careers at Insydz — Join Our Team of Builders",
    description:
      "Work at Insydz and help build the intelligence layer for Indian e-commerce. Explore open roles in product, engineering, and growth at India's leading analytics platform.",
    type: "AboutPage",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Careers", path: "/about/careers" },
    ],
  })
);

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: toScript(careersSchema) }}
      />
      <CareersContent />
    </>
  );
}
