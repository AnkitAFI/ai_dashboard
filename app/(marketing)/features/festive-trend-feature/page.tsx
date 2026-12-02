import { Metadata } from "next";
import FestiveTrendContent from "./festive-trend-content";
import { graph, page, featureApp, faqPage, toScript } from "@/lib/schema";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Festive Trend Insights for Ecommerce Sellers | Insydz",
  description: "Analyze festive season trends, product demand, pricing insights, and customer behavior with Insydz AI-powered ecommerce intelligence tools.",
  alternates: {
    canonical: "https://insydz.com/features/festive-trend-feature",
  },
  openGraph: {
    title: "Festive Trend Insights for Ecommerce Sellers | Insydz",
    description: "Analyze festive season trends, product demand, pricing insights, and customer behavior with Insydz AI-powered ecommerce intelligence tools.",
    url: "https://insydz.com/features/festive-trend-feature",
    siteName: "Insydz",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "https://insydz.com/logo.png",
        width: 1200,
        height: 630,
        alt: "Festive Trend Insights for Ecommerce Sellers | Insydz",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Festive Trend Insights for Ecommerce Sellers | Insydz",
    description: "Analyze festive season trends, product demand, pricing insights, and customer behavior with Insydz AI-powered ecommerce intelligence tools.",
    images: ["https://insydz.com/logo.png"],
  },
};

const faqs = [
  {
    "question": "Insydz",
    "answer": "Festive ecommerce trends refer to changes in product demand, pricing, customer behavior, and sales patterns during peak shopping seasons like Diwali and Dussehra."
  },
  {
    "question": "How can festive trend insights help sellers?",
    "answer": "They help identify high-demand products, optimize pricing, track competitors, and improve marketing strategies during peak seasons."
  },
  {
    "question": "What data does Insydz festive trend feature provide?",
    "answer": "Insights on product demand trends, keyword popularity, competitor pricing changes, and customer behavior."
  },
  {
    "question": "Is this feature useful for Amazon and Flipkart sellers?",
    "answer": "Yes, it is designed for both Amazon and Flipkart sellers to make data-driven decisions during high-demand periods."
  }
];

const featureSchema = graph(
  page({
    path: "/features/festive-trend-feature",
    name: "Festive Trend Insights for Ecommerce Sellers | Insydz",
    description: "Analyze festive season trends, product demand, pricing insights, and customer behavior with Insydz AI-powered ecommerce intelligence tools.",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Features", path: "/features" },
      { name: "Festive Trend Insights for Ecommerce Sellers", path: "/features/festive-trend-feature" },
    ],
  }),
  featureApp(
    "festive-trend-feature",
    "Festive Trend Insights for Ecommerce Sellers",
    "Analyze festive season trends, product demand, pricing insights, and customer behavior with Insydz AI-powered ecommerce intelligence tools."
  ),
  faqPage(faqs)
);

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: toScript(featureSchema) }}
      />
      <FestiveTrendContent />
    </>
  );
}
