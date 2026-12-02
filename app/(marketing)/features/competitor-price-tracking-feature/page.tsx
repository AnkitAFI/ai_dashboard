import { Metadata } from "next";
import CompetitorPriceTrackingContent from "./competitor-price-tracking-content";
import { graph, page, featureApp, faqPage, toScript } from "@/lib/schema";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Competitor Price Tracking for Amazon India & Flipkart | Insydz",
  description: "Monitor competitor prices in real time on Amazon & Flipkart with Insydz. Track price history, get instant WhatsApp alerts, and never lose the Buy Box again.",
  alternates: {
    canonical: "https://insydz.com/features/competitor-price-tracking-feature",
  },
  openGraph: {
    title: "Competitor Price Tracking for Amazon India & Flipkart | Insydz",
    description: "Monitor competitor prices in real time on Amazon & Flipkart with Insydz. Track price history, get instant WhatsApp alerts, and never lose the Buy Box again.",
    url: "https://insydz.com/features/competitor-price-tracking-feature",
    siteName: "Insydz",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "https://insydz.com/logo.png",
        width: 1200,
        height: 630,
        alt: "Competitor Price Tracking for Amazon India & Flipkart | Insydz",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Competitor Price Tracking for Amazon India & Flipkart | Insydz",
    description: "Monitor competitor prices in real time on Amazon & Flipkart with Insydz. Track price history, get instant WhatsApp alerts, and never lose the Buy Box again.",
    images: ["https://insydz.com/logo.png"],
  },
};

const faqs = [
  {
    "question": "Insydz Competitor Price Tracking",
    "answer": "Yes. Insydz tracks competitor prices on both Amazon India and Flipkart simultaneously from a single dashboard, with WhatsApp alerts for price changes on either marketplace. Most global price tracking tools cover Amazon only — Flipkart support is one of Insydz's core India-first advantages."
  },
  {
    "question": "How quickly does Insydz detect a competitor's price change?",
    "answer": "Insydz monitors competitor prices in real time. When a competing listing changes price, you receive a WhatsApp notification within minutes — including the AI-suggested reprice and confirmation that it stays above your margin floor. There's no waiting for a daily digest or checking a dashboard manually."
  },
  {
    "question": "Can I set a minimum price so I never reprice below my margin?",
    "answer": "Yes — this is one of Insydz's most important price tracking features. You set a floor price (your minimum acceptable margin) for each product. Every AI-suggested reprice automatically stays above that floor. Even during a competitor price war, Insydz will never suggest a reprice that puts you below cost. This prevents panic discounting during sale seasons."
  },
  {
    "question": "Does Insydz track competitor prices on Amazon India specifically?",
    "answer": "Yes — Insydz is built specifically for Amazon India (Amazon.in), not Amazon.com. Keyword volumes, demand data, fee calculations, and competitor pricing are all calibrated for the Indian marketplace. This is a key difference from global price tracking tools like Prisync or Competera, which are designed for Western markets."
  },
  {
    "question": "Is there a free plan for competitor price tracking?",
    "answer": "Yes. Insydz's free plan includes competitor price monitoring for up to 25 products — permanently, with no credit card required and no expiry date. You get real-time price alerts and the AI reprice suggestion feature. Paid plans (₹1,999/month and ₹2,999/month) expand the product limit and add Flipkart tracking."
  },
  {
    "question": "How is Insydz different from other price tracking tools like Prisync?",
    "answer": "Prisync is excellent for Western e-commerce retailers but designed for website-based price monitoring, not Indian marketplace sellers. Insydz is built for Amazon India and Flipkart: WhatsApp alerts (not email), INR reprice calculations with Amazon.in fee structures, Indian festive demand data in pricing suggestions, and dual-marketplace coverage from one dashboard."
  }
];

const featureSchema = graph(
  page({
    path: "/features/competitor-price-tracking-feature",
    name: "Competitor Price Tracking for Amazon India & Flipkart | Insydz",
    description: "Monitor competitor prices in real time on Amazon & Flipkart with Insydz. Track price history, get instant WhatsApp alerts, and never lose the Buy Box again.",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Features", path: "/features" },
      { name: "Competitor Price Tracking for Amazon India & Flipkart", path: "/features/competitor-price-tracking-feature" },
    ],
  }),
  featureApp(
    "competitor-price-tracking-feature",
    "Competitor Price Tracking for Amazon India & Flipkart",
    "Monitor competitor prices in real time on Amazon & Flipkart with Insydz. Track price history, get instant WhatsApp alerts, and never lose the Buy Box again."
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
      <CompetitorPriceTrackingContent />
    </>
  );
}
