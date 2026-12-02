import { Metadata } from "next";
import ProductResearchContent from "./product-research-content";
import { graph, page, featureApp, faqPage, toScript } from "@/lib/schema";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "AI Product Research Tool for Amazon India & Flipkart | Insydz",
  description: "Find profitable products with Insydz",
  alternates: {
    canonical: "https://insydz.com/features/product-research-feature",
  },
  openGraph: {
    title: "AI Product Research Tool for Amazon India & Flipkart | Insydz",
    description: "Find profitable products with Insydz",
    url: "https://insydz.com/features/product-research-feature",
    siteName: "Insydz",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "https://insydz.com/logo.png",
        width: 1200,
        height: 630,
        alt: "AI Product Research Tool for Amazon India & Flipkart | Insydz",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "AI Product Research Tool for Amazon India & Flipkart | Insydz",
    description: "Find profitable products with Insydz",
    images: ["https://insydz.com/logo.png"],
  },
};

const faqs = [
  {
    "question": "Insydz Product Research Tool",
    "answer": "Insydz AI analyzes millions of products across Amazon & Flipkart, evaluating demand, competition, pricing trends, and profit margins."
  },
  {
    "question": "Will I find products that aren't already saturated?",
    "answer": "Yes! Our AI identifies emerging trends and underserved niches before they become oversaturated."
  },
  {
    "question": "Can I filter by specific criteria?",
    "answer": "Absolutely. Filter by category, price range, competition level, profit margin, search volume, and more."
  },
  {
    "question": "Does this work for private label sellers?",
    "answer": "Yes! Perfect for private label sellers to discover new winning products."
  },
  {
    "question": "Is product research available on the free plan?",
    "answer": "Yes! Limited product research queries are included in the free plan."
  },
  {
    "question": "How is this different from manual research?",
    "answer": "Manual research takes weeks; AI analyzes thousands of data points in seconds to reveal hidden opportunities."
  }
];

const featureSchema = graph(
  page({
    path: "/features/product-research-feature",
    name: "AI Product Research Tool for Amazon India & Flipkart | Insydz",
    description: "Find profitable products with Insydz",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Features", path: "/features" },
      { name: "AI Product Research Tool for Amazon India & Flipkart", path: "/features/product-research-feature" },
    ],
  }),
  featureApp(
    "product-research-feature",
    "AI Product Research Tool for Amazon India & Flipkart",
    "Find profitable products with Insydz"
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
      <ProductResearchContent />
    </>
  );
}
