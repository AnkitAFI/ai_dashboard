import { Metadata } from "next";
import PriceOptimizationContent from "./price-optimization-content";
import { graph, page, featureApp, faqPage, toScript } from "@/lib/schema";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "AI Price Optimization Software for Amazon India & Flipkart | Insydz",
  description: "Maximise margins with Insydz AI price optimization software. Set dynamic pricing rules, win the Buy Box, and improve revenue automatically.",
  alternates: {
    canonical: "https://insydz.com/features/price-optimization-feature",
  },
  openGraph: {
    title: "AI Price Optimization Software for Amazon India & Flipkart | Insydz",
    description: "Maximise margins with Insydz AI price optimization software. Set dynamic pricing rules, win the Buy Box, and improve revenue automatically.",
    url: "https://insydz.com/features/price-optimization-feature",
    siteName: "Insydz",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "https://insydz.com/logo.png",
        width: 1200,
        height: 630,
        alt: "AI Price Optimization Software for Amazon India & Flipkart | Insydz",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "AI Price Optimization Software for Amazon India & Flipkart | Insydz",
    description: "Maximise margins with Insydz AI price optimization software. Set dynamic pricing rules, win the Buy Box, and improve revenue automatically.",
    images: ["https://insydz.com/logo.png"],
  },
};

const faqs = [
  {
    "question": "Insydz AI Price Optimization",
    "answer": "Insydz analyzes competitor prices, demand signals, and Buy Box probability to recommend optimal pricing while maintaining your margin."
  },
  {
    "question": "Will I lose the Buy Box if prices are optimized?",
    "answer": "No. Insydz maximizes Buy Box win probability and provides predictions for each recommended price."
  },
  {
    "question": "Can I set minimum profit margins?",
    "answer": "Yes. You can define a margin floor and Insydz will never recommend pricing below it."
  },
  {
    "question": "Does this work for seasonal products?",
    "answer": "Yes. Insydz accounts for Indian festive demand like Diwali and Big Billion Days in pricing recommendations."
  },
  {
    "question": "Is price optimization available on the free plan?",
    "answer": "Yes. Free plan includes basic AI pricing recommendations with limits on products."
  },
  {
    "question": "How is this different from competitor price tracking?",
    "answer": "Price tracking shows competitor prices, while optimization recommends the best price based on demand, margins, and Buy Box probability."
  }
];

const featureSchema = graph(
  page({
    path: "/features/price-optimization-feature",
    name: "AI Price Optimization Software for Amazon India & Flipkart | Insydz",
    description: "Maximise margins with Insydz AI price optimization software. Set dynamic pricing rules, win the Buy Box, and improve revenue automatically.",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Features", path: "/features" },
      { name: "AI Price Optimization Software for Amazon India & Flipkart", path: "/features/price-optimization-feature" },
    ],
  }),
  featureApp(
    "price-optimization-feature",
    "AI Price Optimization Software for Amazon India & Flipkart",
    "Maximise margins with Insydz AI price optimization software. Set dynamic pricing rules, win the Buy Box, and improve revenue automatically."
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
      <PriceOptimizationContent />
    </>
  );
}
