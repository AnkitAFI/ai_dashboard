import { Metadata } from "next";
import AIRecommendationsContent from "./ai-recommendations-content";
import { graph, page, featureApp, faqPage, toScript } from "@/lib/schema";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "AI Recommendations for Amazon & Flipkart Sellers | Insydz",
  description: "Get smart, actionable AI recommendations for pricing, keywords, and product strategy. Stop drowning in data and start taking actions that grow your business.",
  alternates: {
    canonical: "https://insydz.com/features/ai-recommendations-feature",
  },
  openGraph: {
    title: "AI Recommendations for Amazon & Flipkart Sellers | Insydz",
    description: "Get smart, actionable AI recommendations for pricing, keywords, and product strategy. Stop drowning in data and start taking actions that grow your business.",
    url: "https://insydz.com/features/ai-recommendations-feature",
    siteName: "Insydz",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "https://insydz.com/logo.png",
        width: 1200,
        height: 630,
        alt: "AI Recommendations for Amazon & Flipkart Sellers | Insydz",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "AI Recommendations for Amazon & Flipkart Sellers | Insydz",
    description: "Get smart, actionable AI recommendations for pricing, keywords, and product strategy. Stop drowning in data and start taking actions that grow your business.",
    images: ["https://insydz.com/logo.png"],
  },
};

const faqs = [
  {
    "question": "Insydz AI Recommendations",
    "answer": "Insydz analyzes product data, competitor activity, and market trends to generate actionable recommendations."
  },
  {
    "question": "Are recommendations updated automatically?",
    "answer": "Yes. Recommendations are updated daily based on market changes."
  },
  {
    "question": "Can I implement recommendations with one click?",
    "answer": "Many recommendations can be applied directly, while others include step-by-step guidance."
  },
  {
    "question": "What types of recommendations will I get?",
    "answer": "You will get recommendations for pricing, keywords, inventory, listing optimization, and competitor strategy."
  },
  {
    "question": "Is this available on the free plan?",
    "answer": "Yes. Basic AI recommendations are included in the free plan."
  },
  {
    "question": "How accurate are the AI recommendations?",
    "answer": "Recommendations are data-driven and based on patterns from successful seller strategies."
  }
];

const featureSchema = graph(
  page({
    path: "/features/ai-recommendations-feature",
    name: "AI Recommendations for Amazon & Flipkart Sellers | Insydz",
    description: "Get smart, actionable AI recommendations for pricing, keywords, and product strategy. Stop drowning in data and start taking actions that grow your business.",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Features", path: "/features" },
      { name: "AI Recommendations for Amazon & Flipkart Sellers", path: "/features/ai-recommendations-feature" },
    ],
  }),
  featureApp(
    "ai-recommendations-feature",
    "AI Recommendations for Amazon & Flipkart Sellers",
    "Get smart, actionable AI recommendations for pricing, keywords, and product strategy. Stop drowning in data and start taking actions that grow your business."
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
      <AIRecommendationsContent />
    </>
  );
}
