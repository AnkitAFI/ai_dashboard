import { Metadata } from "next";
import WhatsAppAlertsContent from "./whatsapp-alerts-content";
import { graph, page, featureApp, faqPage, toScript } from "@/lib/schema";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "WhatsApp Alerts for Amazon & Flipkart Sellers | Insydz",
  description:
    "Get instant WhatsApp alerts for price drops, Buy Box changes, stockouts, and new reviews on Amazon & Flipkart with Insydz.",
  alternates: {
    canonical: "https://insydz.com/features/whatsapp-alerts-feature",
  },
  openGraph: {
    title: "WhatsApp Alerts for Amazon & Flipkart Sellers | Insydz",
    description:
      "Get instant WhatsApp alerts for price drops, Buy Box changes, stockouts, and new reviews on Amazon & Flipkart with Insydz.",
    url: "https://insydz.com/features/whatsapp-alerts-feature",
    siteName: "Insydz",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "https://insydz.com/logo.png",
        width: 1200,
        height: 630,
        alt: "Insydz WhatsApp Alerts",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "WhatsApp Alerts for Amazon & Flipkart Sellers | Insydz",
    description:
      "Get instant WhatsApp alerts for price drops, Buy Box changes, stockouts, and new reviews on Amazon & Flipkart with Insydz.",
    images: ["https://insydz.com/logo.png"],
  },
};

const whatsappFaqs = [
  {
    question: "How do I set up WhatsApp alerts for Amazon seller notifications?",
    answer:
      "Connect your WhatsApp by scanning a QR code inside your Insydz dashboard, choose alert types, set thresholds, and you're live.",
  },
  {
    question: "Which alerts can I receive on WhatsApp for my Amazon India store?",
    answer:
      "Price Change Alerts, Buy Box Lost Alert, Stockout Warnings, New Review Alerts, Rank Change Alerts, and AI Opportunity Alerts.",
  },
  {
    question: "Will I be spammed with too many WhatsApp messages?",
    answer:
      "No. You control alert frequency and thresholds. Most sellers get 3–8 targeted alerts per day.",
  },
  {
    question: "Does this work with WhatsApp Business?",
    answer:
      "Yes. Works with WhatsApp and WhatsApp Business; multiple numbers can be added for teams or VAs.",
  },
  {
    question: "Are WhatsApp alerts available on the free plan?",
    answer:
      "Yes. Free plan includes alerts for price changes, stockouts, basic Buy Box alerts, and review notifications.",
  },
  {
    question: "Can multiple team members receive the same WhatsApp alerts?",
    answer:
      "Yes. Paid plans allow multiple numbers with role-based alert assignments.",
  },
];

const whatsappSchema = graph(
  page({
    path: "/features/whatsapp-alerts-feature",
    name: "WhatsApp Alerts for Amazon & Flipkart Sellers | Insydz",
    description:
      "Get instant WhatsApp alerts for price drops, Buy Box changes, stockouts, and new reviews on Amazon & Flipkart with Insydz.",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Features", path: "/features" },
      { name: "WhatsApp Alerts", path: "/features/whatsapp-alerts-feature" },
    ],
  }),
  featureApp(
    "whatsapp-alerts-feature",
    "Insydz WhatsApp Alerts for Amazon & Flipkart Sellers",
    "Get instant WhatsApp alerts for price drops, Buy Box changes, stockouts, and new reviews on Amazon & Flipkart with Insydz."
  ),
  faqPage(whatsappFaqs)
);

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: toScript(whatsappSchema) }}
      />
      <WhatsAppAlertsContent />
    </>
  );
}
