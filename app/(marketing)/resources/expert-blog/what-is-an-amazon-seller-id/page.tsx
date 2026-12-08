import { Metadata } from "next";
import WhatIsAnAmazonSellerIdContent from "./what-is-an-amazon-seller-id-content";

export const dynamic = "force-static";

const PAGE_URL =
  "https://insydz.com/resources/expert-blog/what-is-an-amazon-seller-id";

const TITLE = "What Is an Amazon Seller ID and Where Do You Find It? | Insydz";

const HEADLINE = "What Is an Amazon Seller ID, and Where Do You Find It?";

const DESCRIPTION =
  "An Amazon seller ID, or Merchant Token, identifies your seller account. Find yours in Seller Central, read any seller’s ID and learn what is safe to share.";

const ARTICLE_DESCRIPTION =
  "A plain guide to the Amazon seller ID, also called the Merchant Token: what it is, where to find yours in Seller Central and how to read another seller’s ID.";

const KEYWORDS = [
  "what is an amazon seller id",
  "how to find amazon seller id",
  "amazon merchant token",
  "amazon seller id vs asin vs sku",
  "how to verify seller on amazon",
];

const COVER_IMAGE =
  "https://insydz.com/images/blogs/42-what-is-an-amazon-seller-id/42_blog_cover_image.webp";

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

const schemaWhatIsAnAmazonSellerId = {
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
          name: "What Is an Amazon Seller ID",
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
      datePublished: "2026-12-07",
      dateModified: "2026-12-07",
      mainEntityOfPage: PAGE_URL,
      inLanguage: "en-IN",
      keywords: KEYWORDS,
      articleSection: "Seller Guide",
      wordCount: 1430,
      timeRequired: "PT6M",
    },
    {
      "@type": "FAQPage",
      "@id": `${PAGE_URL}#faq`,
      mainEntity: [
        {
          "@type": "Question",
          name: "Is an Amazon seller ID the same as a Merchant Token?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "In most cases, yes. Amazon’s forum team describes the Merchant Token as a unique seller identifier sometimes referred to as a Seller ID. Sellers also call it a Merchant ID, so treat the three names as one code on your account.",
          },
        },
        {
          "@type": "Question",
          name: "How long is an Amazon seller ID?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Most seller IDs are 13 to 14 uppercase letters and numbers, and many start with the letter A. A product ASIN is shorter at 10 characters, so length is a quick way to tell the two apart. Confirm your own code in Account Info.",
          },
        },
        {
          "@type": "Question",
          name: "Can I see another seller’s ID without Seller Central?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. Open any product page, click the seller name next to Sold by, and read the code after seller= in the address bar, which works for public seller profiles on Amazon.in. It shows the ID only, not private account details.",
          },
        },
        {
          "@type": "Question",
          name: "Is it safe to share my Amazon seller ID?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "It is generally safe to share with trusted tools, because the ID is not a password and appears in public profile addresses. Never share your login details or one time codes. Before you connect any tool, read what access it asks for.",
          },
        },
      ],
    },
    {
      "@type": "HowTo",
      "@id": `${PAGE_URL}#howto`,
      name: "How to find your Amazon seller ID in Seller Central",
      description:
        "Four steps to find your own seller ID, also called the Merchant Token, in Amazon Seller Central.",
      step: [
        {
          "@type": "HowToStep",
          position: 1,
          name: "Sign in to Seller Central",
          text: "Sign in with the seller account you want to check, on the marketplace where you sell.",
          url: `${PAGE_URL}#s4`,
        },
        {
          "@type": "HowToStep",
          position: 2,
          name: "Open Account Info",
          text: "Open the Settings menu at the top right and choose Account Info.",
          url: `${PAGE_URL}#s4`,
        },
        {
          "@type": "HowToStep",
          position: 3,
          name: "Select Merchant Token",
          text: "In the Business Information section, select Merchant Token.",
          url: `${PAGE_URL}#s4`,
        },
        {
          "@type": "HowToStep",
          position: 4,
          name: "Copy the code",
          text: "Copy the code shown on the page. That is your seller ID.",
          url: `${PAGE_URL}#s4`,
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
          __html: JSON.stringify(schemaWhatIsAnAmazonSellerId),
        }}
      />
      <WhatIsAnAmazonSellerIdContent />
    </>
  );
}
