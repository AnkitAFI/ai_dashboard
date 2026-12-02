import { Metadata } from "next";
import WhatIsAnAsinOnAmazonContent from "./what-is-an-asin-on-amazon-content";

export const dynamic = "force-static";

const PAGE_URL =
  "https://insydz.com/resources/expert-blog/what-is-an-asin-on-amazon";

const TITLE = "What Is an ASIN on Amazon and How Do You Create One? | Insydz";

const HEADLINE = "What Is an ASIN on Amazon and How Do You Create One?";

const DESCRIPTION =
  "An ASIN is the 10 character code Amazon gives every catalogue product. Learn how to find, match and create ASINs on Amazon India, with SKU and GTIN explained.";

const ARTICLE_DESCRIPTION =
  "A practical guide to finding, matching and creating ASINs on Amazon India.";

const KEYWORDS = [
  "what is an asin on amazon",
  "how to find asin on amazon india",
  "how to create an asin on amazon",
  "asin vs sku vs gtin",
  "gtin exemption amazon india",
];

const COVER_IMAGE =
  "https://insydz.com/images/blogs/41-what-is-an-asin-on-amazon/41_blog_cover_image.webp";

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

const schemaWhatIsAnAsin = {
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
          name: "Resources",
          item: "https://insydz.com/resources",
        },
        {
          "@type": "ListItem",
          position: 3,
          name: "Expert Blog",
          item: "https://insydz.com/resources/expert-blog",
        },
        {
          "@type": "ListItem",
          position: 4,
          name: "What Is an ASIN on Amazon",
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
      datePublished: "2026-12-01",
      dateModified: "2026-12-01",
      mainEntityOfPage: PAGE_URL,
      inLanguage: "en-IN",
      keywords: KEYWORDS,
      articleSection: "Seller Guide",
      wordCount: 1070,
      timeRequired: "PT5M",
    },
    {
      "@type": "FAQPage",
      "@id": `${PAGE_URL}#faq`,
      mainEntity: [
        {
          "@type": "Question",
          name: "Can two sellers use the same ASIN?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. Two sellers offering the exact same branded product can use the same ASIN and set their own prices and quantities. A price change alone doesn’t require a new product page.",
          },
        },
        {
          "@type": "Question",
          name: "What is the difference between a parent ASIN and a child ASIN?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "A parent ASIN groups related variations, such as one pillow-cover design in several colours. A child ASIN identifies the specific variation a customer can buy. Use the child ASIN when recording which colour or size you stock.",
          },
        },
        {
          "@type": "Question",
          name: "Can I create an ASIN without a UPC?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes, if you have another accepted product identifier, such as an EAN, or Amazon approves a GTIN exemption for the relevant brand and category. First check for an existing product page. Adding an offer to an exact match follows a simpler route.",
          },
        },
      ],
    },
    {
      "@type": "HowTo",
      "@id": `${PAGE_URL}#howto`,
      name: "How to create an ASIN on Amazon India",
      description:
        "Four steps to find, match or create an ASIN for your product on Amazon India.",
      step: [
        {
          "@type": "HowToStep",
          position: 1,
          name: "Search for your product in Seller Central",
          text: "Open Catalogue → Add Products. If the retail pack carries an EAN or UPC barcode, start with that number.",
          url: `${PAGE_URL}#step1`,
        },
        {
          "@type": "HowToStep",
          position: 2,
          name: "Choose the right listing route",
          text: "If the exact product and pack already exist, select the matching product and add your price, stock and offer details. If your exact product is missing from the catalogue, choose the option to add a product that Amazon does not already sell.",
          url: `${PAGE_URL}#step2`,
        },
        {
          "@type": "HowToStep",
          position: 3,
          name: "Enter the product identifier",
          text: "Enter the Global Trade Item Number (GTIN), such as the EAN or UPC beneath the barcode on the retail pack you’ll ship.",
          url: `${PAGE_URL}#step3`,
        },
        {
          "@type": "HowToStep",
          position: 4,
          name: "Complete the listing and check the live page",
          text: "Enter the title, images, specifications, price and available quantity, submit the listing, then find the ASIN in the product details.",
          url: `${PAGE_URL}#step4`,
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
          __html: JSON.stringify(schemaWhatIsAnAsin),
        }}
      />
      <WhatIsAnAsinOnAmazonContent />
    </>
  );
}
