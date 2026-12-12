import { Metadata } from "next";
import AmazonProductListingContent from "./amazon-product-listing-content";

export const dynamic = "force-static";

const PAGE_URL = "https://insydz.com/features/amazon-product-listing-feature";
const DESCRIPTION =
  "List on Amazon.in without Seller Central confusion. Check permission to sell, preview Amazon fees and payout, add variations, and fix mistakes in plain English with Insydz.";

export const metadata: Metadata = {
  title: "Amazon Product Listing Tool for Indian Sellers | Insydz",
  description: DESCRIPTION,
  alternates: {
    canonical: PAGE_URL,
  },
};

const schemaSoftware = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "@id": "https://insydz.com/#amazon-product-listing",
  name: "Insydz Amazon Product Listing",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  url: PAGE_URL,
  description: DESCRIPTION,
  featureList: [
    "Permission check before you stock",
    "Guided category-specific listing form",
    "Saved brand, manufacturer and packer details",
    "Variations for sizes, colors, flavors and packs",
    "Amazon fee and payout preview",
    "Plain English mistake check before publishing",
    "Launch now or schedule in India time",
    "Live product fixes for price, stock, title, description and keywords",
    "GST slab and HSN code selection",
  ],
  creator: {
    "@id": "https://insydz.com/#organization",
  },
};

const schemaBreadcrumb = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: "https://insydz.com" },
    { "@type": "ListItem", position: 2, name: "Features", item: "https://insydz.com/features" },
    { "@type": "ListItem", position: 3, name: "Amazon Product Listing", item: PAGE_URL },
  ],
};

const faqEntries: [string, string][] = [
  [
    "How do I know if I can sell a product on Amazon India?",
    "Search the product by name, barcode or Amazon product ID. Insydz checks with your connected Amazon account and tells you whether it is Eligible to List or whether Amazon Approval Is Required.",
  ],
  [
    "Do I have to connect my Amazon seller account?",
    "Yes. The permission check runs against your connected Amazon account, so the result reflects what you are able to list.",
  ],
  [
    "Can I add many sizes, colors or flavors at once?",
    "Yes. Set up every variation in one simple table, with a separate price, stock and tracking code for each.",
  ],
  [
    "Does the fee estimate work for both ways of delivery?",
    "Yes. It works whether Amazon delivers the order or you pack and ship it yourself.",
  ],
  [
    "Can I schedule a launch?",
    "Yes. Publish immediately, or pick an exact date and time in India time to launch products or update price and stock automatically.",
  ],
  [
    "Can I fix products that are already live?",
    "Yes. My Amazon Products and Fixes lists your live products, marks any item that Needs Fix with the reason in plain English, and lets you edit price, stock, title, description or keywords.",
  ],
];

const schemaFAQ = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqEntries.map(([name, text]) => ({
    "@type": "Question",
    name,
    acceptedAnswer: { "@type": "Answer", text },
  })),
};

export default function Page() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaSoftware) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaBreadcrumb) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaFAQ) }} />
      <AmazonProductListingContent />
    </>
  );
}
