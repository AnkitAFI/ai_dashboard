import { Metadata } from "next";
import KeywordRankTrackingContent from "./keyword-rank-tracking-content";
import { graph, page, featureApp, faqPage, toScript } from "@/lib/schema";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Keyword & Rank Tracking for Amazon & Flipkart Sellers | Insydz",
  description: "Track keyword rankings on Amazon and Flipkart with Insydz. Monitor positions, find opportunities, and outrank competitors.",
  alternates: {
    canonical: "https://insydz.com/features/keyword-rank-tracking-feature",
  },
  openGraph: {
    title: "Keyword & Rank Tracking for Amazon & Flipkart Sellers | Insydz",
    description: "Track keyword rankings on Amazon and Flipkart with Insydz. Monitor positions, find opportunities, and outrank competitors.",
    url: "https://insydz.com/features/keyword-rank-tracking-feature",
    siteName: "Insydz",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "https://insydz.com/logo.png",
        width: 1200,
        height: 630,
        alt: "Keyword & Rank Tracking for Amazon & Flipkart Sellers | Insydz",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Keyword & Rank Tracking for Amazon & Flipkart Sellers | Insydz",
    description: "Track keyword rankings on Amazon and Flipkart with Insydz. Monitor positions, find opportunities, and outrank competitors.",
    images: ["https://insydz.com/logo.png"],
  },
};

const faqs = [
  {
    "question": "Insydz Keyword Rank Tracking",
    "answer": "Rankings are updated daily, with premium plans offering more frequent updates."
  },
  {
    "question": "Can I track competitor keywords too?",
    "answer": "Yes. Insydz identifies and tracks competitor keywords to help you find opportunities."
  },
  {
    "question": "Does this work for both Amazon and Flipkart?",
    "answer": "Yes. Insydz supports keyword tracking for both Amazon India and Flipkart."
  },
  {
    "question": "What if my product does not rank yet?",
    "answer": "Insydz suggests relevant keywords based on search volume and competition to help you start ranking."
  },
  {
    "question": "Is keyword tracking available on the free plan?",
    "answer": "Yes. Free plan includes limited keyword tracking with upgrade options."
  },
  {
    "question": "How does this help improve sales?",
    "answer": "Better rankings increase visibility and organic traffic, leading to more sales."
  }
];

const featureSchema = graph(
  page({
    path: "/features/keyword-rank-tracking-feature",
    name: "Keyword & Rank Tracking for Amazon & Flipkart Sellers | Insydz",
    description: "Track keyword rankings on Amazon and Flipkart with Insydz. Monitor positions, find opportunities, and outrank competitors.",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Features", path: "/features" },
      { name: "Keyword & Rank Tracking for Amazon & Flipkart Sellers", path: "/features/keyword-rank-tracking-feature" },
    ],
  }),
  featureApp(
    "keyword-rank-tracking-feature",
    "Keyword & Rank Tracking for Amazon & Flipkart Sellers",
    "Track keyword rankings on Amazon and Flipkart with Insydz. Monitor positions, find opportunities, and outrank competitors."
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
      <KeywordRankTrackingContent />
    </>
  );
}
