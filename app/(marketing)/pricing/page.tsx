import { Metadata } from "next";
import PricingContent from "./pricing-content";
import { graph, page, software, faqPage, toScript } from "@/lib/schema";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Insydz Pricing — Plans, Subscriptions & Free Trial",
  description:
    "View Insydz pricing plans, flexible monthly and annual subscriptions for solo sellers, agencies, and brands. Compare features and start your free trial today.",
  alternates: {
    canonical: "https://insydz.com/pricing",
  },
  openGraph: {
    title: "Insydz Pricing — Plans, Subscriptions & Free Trial",
    description:
      "View Insydz pricing plans, flexible monthly and annual subscriptions for solo sellers, agencies, and brands. Compare features and start your free trial today.",
    url: "https://insydz.com/pricing",
    siteName: "Insydz",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "https://insydz.com/logo.png",
        width: 1200,
        height: 630,
        alt: "Insydz Pricing",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Insydz Pricing — Plans, Subscriptions & Free Trial",
    description:
      "View Insydz pricing plans, flexible monthly and annual subscriptions for solo sellers, agencies, and brands. Compare features and start your free trial today.",
    images: ["https://insydz.com/logo.png"],
  },
};

const pricingFaqs = [
  {
    question: "Is the free plan really free forever?",
    answer:
      "Yes! Our free plan is completely free forever. No credit card required, no hidden charges. Start tracking your products and competitors right away, and upgrade only when you see real value.",
  },
  {
    question: "Do I need a credit card to start?",
    answer:
      "Absolutely not. You can start with our free plan without entering any payment information. Just sign up and start exploring Insydz immediately.",
  },
  {
    question: "Can I upgrade or downgrade anytime?",
    answer:
      "Yes, you have complete flexibility. Upgrade when you need more features, downgrade if you need to scale back. No long-term contracts, no penalties. Your data and settings remain safe.",
  },
];

const pricingSchema = graph(
  page({
    path: "/pricing",
    name: "Insydz Pricing — Plans, Subscriptions & Free Trial",
    description:
      "View Insydz pricing plans, flexible monthly and annual subscriptions for solo sellers, agencies, and brands. Compare features and start your free trial today.",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Pricing", path: "/pricing" },
    ],
  }),
  software(),
  faqPage(pricingFaqs)
);

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: toScript(pricingSchema) }}
      />
      <PricingContent />
    </>
  );
}
