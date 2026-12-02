import { Metadata } from "next";
import ReviewAnalyticsContent from "./review-analytics-content";
import { graph, page, featureApp, faqPage, toScript } from "@/lib/schema";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "AI Review Analytics for Amazon India & Flipkart | Insydz",
  description: "Analyse Amazon & Flipkart reviews with Insydz. AI sentiment analysis reveals what customers really think so you improve products faster.",
  alternates: {
    canonical: "https://insydz.com/features/review-analytics-feature",
  },
  openGraph: {
    title: "AI Review Analytics for Amazon India & Flipkart | Insydz",
    description: "Analyse Amazon & Flipkart reviews with Insydz. AI sentiment analysis reveals what customers really think so you improve products faster.",
    url: "https://insydz.com/features/review-analytics-feature",
    siteName: "Insydz",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "https://insydz.com/logo.png",
        width: 1200,
        height: 630,
        alt: "AI Review Analytics for Amazon India & Flipkart | Insydz",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "AI Review Analytics for Amazon India & Flipkart | Insydz",
    description: "Analyse Amazon & Flipkart reviews with Insydz. AI sentiment analysis reveals what customers really think so you improve products faster.",
    images: ["https://insydz.com/logo.png"],
  },
};

const faqs = [
  {
    "question": "Insydz Review Analytics",
    "answer": "Insydz analyzes Amazon India and Flipkart reviews in Hindi, Hinglish, and English using AI to detect sentiment, extract topics, and rank complaints."
  },
  {
    "question": "Can I track multiple products at once?",
    "answer": "Yes. Insydz tracks multiple products across Amazon India and Flipkart. Free plan supports up to 25 products."
  },
  {
    "question": "Does it work for Amazon India and Flipkart?",
    "answer": "Yes. Insydz supports both Amazon India and Flipkart from a single dashboard."
  },
  {
    "question": "Can I get alerts for negative trends?",
    "answer": "Yes. Insydz sends WhatsApp alerts when negative sentiment or complaint frequency crosses your threshold."
  },
  {
    "question": "Is there a free plan?",
    "answer": "Yes. Insydz offers a free plan with review analytics for up to 25 products."
  },
  {
    "question": "Can I export insights?",
    "answer": "Yes. You can export reports including sentiment trends and complaint analysis as PDF or CSV."
  }
];

const featureSchema = graph(
  page({
    path: "/features/review-analytics-feature",
    name: "AI Review Analytics for Amazon India & Flipkart | Insydz",
    description: "Analyse Amazon & Flipkart reviews with Insydz. AI sentiment analysis reveals what customers really think so you improve products faster.",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Features", path: "/features" },
      { name: "AI Review Analytics for Amazon India & Flipkart", path: "/features/review-analytics-feature" },
    ],
  }),
  featureApp(
    "review-analytics-feature",
    "AI Review Analytics for Amazon India & Flipkart",
    "Analyse Amazon & Flipkart reviews with Insydz. AI sentiment analysis reveals what customers really think so you improve products faster."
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
      <ReviewAnalyticsContent />
    </>
  );
}
