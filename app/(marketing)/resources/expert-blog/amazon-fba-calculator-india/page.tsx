import { Metadata } from "next";
import AmazonFbaCalculatorIndiaContent from "./amazon-fba-calculator-india-content";

export const dynamic = "force-static";

const PAGE_URL =
  "https://insydz.com/resources/expert-blog/amazon-fba-calculator-india";

const TITLE = "Amazon FBA Calculator India: Fees & Easy Ship Charges";

const HEADLINE =
  "Amazon FBA Calculator India: Fees, Easy Ship Charges and Real Profit";

const DESCRIPTION =
  "Use the Amazon FBA calculator India sellers rely on. Understand FBA fees, Easy Ship charges, storage costs and real profit before you set a price.";

const ARTICLE_DESCRIPTION =
  "Use the Amazon FBA calculator India sellers rely on. Understand FBA fees, Easy Ship charges, storage costs and real profit before you set a price.";

const KEYWORDS = [
  "amazon fba calculator india",
  "amazon fba fees",
  "amazon easy ship charges",
  "amazon easy ship vs fba",
  "amazon fba fee calculator",
];

const COVER_IMAGE =
  "https://insydz.com/images/blogs/44-amazon-fba-calculator-india/44_blog_cover_image.webp";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: KEYWORDS,
  alternates: {
    canonical: PAGE_URL,
  },
  openGraph: {
    title: HEADLINE,
    description: DESCRIPTION,
    type: "article",
    url: PAGE_URL,
    images: [COVER_IMAGE],
  },
};

const schemaAmazonFbaCalculatorIndia = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://insydz.com/#organization",
      name: "Insydz",
      url: "https://insydz.com",
      logo: { "@type": "ImageObject", url: "https://insydz.com/logo.png" },
      sameAs: [
        "https://www.instagram.com/growwithinsydz",
        "https://www.linkedin.com/company/insydz/",
        "https://www.facebook.com/profile.php?id=61586202582209",
        "https://x.com/growwithinsydz",
      ],
      description:
        "AI powered marketplace analytics for Amazon India and Flipkart sellers.",
    },
    {
      "@type": "WebPage",
      "@id": PAGE_URL,
      url: PAGE_URL,
      name: HEADLINE,
      description: DESCRIPTION,
      isPartOf: {
        "@type": "WebSite",
        name: "Insydz",
        url: "https://insydz.com",
      },
      breadcrumb: { "@id": `${PAGE_URL}#breadcrumb` },
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${PAGE_URL}#breadcrumb`,
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: "https://insydz.com",
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Expert Blog",
          item: "https://insydz.com/resources/expert-blog",
        },
        {
          "@type": "ListItem",
          position: 3,
          name: "Amazon FBA Calculator India",
          item: PAGE_URL,
        },
      ],
    },
    {
      "@type": "BlogPosting",
      "@id": `${PAGE_URL}#article`,
      headline: HEADLINE,
      description: ARTICLE_DESCRIPTION,
      image: COVER_IMAGE,
      author: {
        "@type": "Person",
        name: "Vikrant Singh",
        url: "https://insydz.com/author/vikrant-singh",
      },
      publisher: { "@id": "https://insydz.com/#organization" },
      datePublished: "2026-12-31",
      dateModified: "2026-12-31",
      mainEntityOfPage: PAGE_URL,
      inLanguage: "en-IN",
      keywords: KEYWORDS,
      articleSection: "Seller Tools & Strategy",
      wordCount: 1480,
      timeRequired: "PT6M",
    },
    {
      "@type": "FAQPage",
      "@id": `${PAGE_URL}#faq`,
      mainEntity: [
        {
          "@type": "Question",
          name: "What are Amazon FBA fees?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Amazon FBA fees are the charges for using Fulfilment by Amazon, where Amazon stores, packs and delivers your stock. They include pick and pack, weight handling, storage and removal charges. Referral and closing fees apply on top, and Amazon adds 18% GST to these fees.",
          },
        },
        {
          "@type": "Question",
          name: "What is Amazon Easy Ship?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Amazon Easy Ship is a delivery service for Amazon.in sellers. You store and pack products at your own premises, and Amazon Logistics collects the order and delivers it to the buyer. It suits sellers who already have storage space and want Amazon to manage the last mile.",
          },
        },
        {
          "@type": "Question",
          name: "Is the Amazon revenue calculator free to use?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Amazon provides its revenue calculator through Seller Central as an estimating tool for sellers. Enter the category, price, weight, dimensions and fulfilment method to compare expected proceeds. Treat the result as an estimate, since actual charges depend on final measured weight, size and services used.",
          },
        },
        {
          "@type": "Question",
          name: "Is Easy Ship cheaper than FBA?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "It depends on the product. Easy Ship has no Amazon storage or pick and pack fee, but you pay for your own space, staff and packaging. FBA can suit fast moving stock. Compare both in the calculator for every SKU before you decide which channel to use.",
          },
        },
        {
          "@type": "Question",
          name: "How are Amazon Easy Ship charges calculated?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Easy Ship charges depend on the chargeable weight of the parcel, using the higher of actual and volumetric weight. A closing fee based on the price band and any referral fee for the category are also deducted. Amazon then adds 18% GST to the fees charged.",
          },
        },
      ],
    },
    {
      "@type": "HowTo",
      "@id": `${PAGE_URL}#howto`,
      name: "How to Use Amazon FBA Calculator for Profit Checks",
      description:
        "Keep your category, packed size, weight and landed cost ready.",
      step: [
        {
          "@type": "HowToStep",
          position: 1,
          name: "Find the product",
          text: "Open the calculator and search for a matching product, or enter the details yourself.",
          url: `${PAGE_URL}#s3`,
        },
        {
          "@type": "HowToStep",
          position: 2,
          name: "Enter price and size",
          text: "Add the selling price, category, packed weight and length, width and height.",
          url: `${PAGE_URL}#s3`,
        },
        {
          "@type": "HowToStep",
          position: 3,
          name: "Choose fulfilment",
          text: "Compare FBA with Easy Ship or Self Ship using the same price.",
          url: `${PAGE_URL}#s3`,
        },
        {
          "@type": "HowToStep",
          position: 4,
          name: "Add your own costs",
          text: "Include product cost, packaging, inbound freight, ads and expected returns.",
          url: `${PAGE_URL}#s3`,
        },
        {
          "@type": "HowToStep",
          position: 5,
          name: "Read the margin",
          text: "Subtract every cost and GST from the price.",
          url: `${PAGE_URL}#s3`,
        },
      ],
    },
  ],
};

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(schemaAmazonFbaCalculatorIndia),
        }}
      />
      <AmazonFbaCalculatorIndiaContent />
    </>
  );
}
