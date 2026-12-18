import { Metadata } from "next";
import HowToListANewProductOnAmazonIndiaContent from "./how-to-list-a-new-product-on-amazon-india-content";

export const dynamic = "force-static";

const PAGE_URL =
  "https://insydz.com/resources/expert-blog/how-to-list-a-new-product-on-amazon-india";

const TITLE = "How to List a New Product on Amazon India: 5 Steps | Insydz";

const HEADLINE = "How to List a New Product on Amazon India?";

const DESCRIPTION =
  "List a new product on Amazon India in five steps. Find or create the page, add your product ID, images and price, and learn when you need a GTIN exemption.";

const ARTICLE_DESCRIPTION =
  "A step by step guide to listing a new product on Amazon India: Seller Central steps, product ID, GTIN exemption, category approval, fulfilment and listing quality.";

const KEYWORDS = [
  "how to list a new product on amazon india",
  "amazon seller central india",
  "amazon seller registration",
  "amazon product listing seo",
  "amazon seller flex",
];

const COVER_IMAGE =
  "https://insydz.com/images/blogs/43-how-to-list-a-new-product-on-amazon-india/43_blog_cover_image.webp";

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

const schemaHowToListANewProductOnAmazonIndia = {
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
          name: "How to List a New Product",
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
      datePublished: "2026-12-18",
      dateModified: "2026-12-18",
      mainEntityOfPage: PAGE_URL,
      inLanguage: "en-IN",
      keywords: KEYWORDS,
      articleSection: "Seller Guide",
      wordCount: 1650,
      timeRequired: "PT7M",
    },
    {
      "@type": "FAQPage",
      "@id": `${PAGE_URL}#faq`,
      mainEntity: [
        {
          "@type": "Question",
          name: "Can I list a product on Amazon India without a barcode?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Often, yes. If your product has no barcode, you can request a GTIN exemption in Seller Central, and Amazon says you can list once it reviews and approves the request. Amazon India’s seller blog links exemptions to Brand Registry, so check your eligibility first.",
          },
        },
        {
          "@type": "Question",
          name: "What if my product is already on Amazon India?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Match the existing page instead of creating a new one. Search by product name, UPC, EAN or ISBN, select the page that appears, then add your price and quantity. This avoids duplicate listings and places your offer where shoppers already look.",
          },
        },
        {
          "@type": "Question",
          name: "What size should my Amazon product images be?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Use at least 1,000 pixels on the longest side, because that size allows zoom, and aim for the 1,600 pixels that Amazon India recommends. The main image needs a pure white background. JPEG is the preferred file format, and TIFF is also accepted.",
          },
        },
        {
          "@type": "Question",
          name: "Do I need GST to list a product on Amazon India?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "For most products, yes. Amazon’s beginner guide says you enter your GST number and verify it with your GSTIN certificate during registration, so keep the certificate ready before you start. A few exempt products, such as books, do not need GST.",
          },
        },
      ],
    },
    {
      "@type": "HowTo",
      "@id": `${PAGE_URL}#howto`,
      name: "How to list a new product on Amazon India",
      description:
        "Five steps to list a new product on Amazon India from Seller Central.",
      step: [
        {
          "@type": "HowToStep",
          position: 1,
          name: "Open Add a Product",
          text: "Sign in to Seller Central and go to Inventory, then Add a Product.",
          url: `${PAGE_URL}#s3`,
        },
        {
          "@type": "HowToStep",
          position: 2,
          name: "Search for your product",
          text: "Search by product name, UPC, EAN or ISBN. If a page exists, select it and add your price and quantity.",
          url: `${PAGE_URL}#s3`,
        },
        {
          "@type": "HowToStep",
          position: 3,
          name: "Create a new listing",
          text: "If no page exists, choose to create a new listing and select the correct category.",
          url: `${PAGE_URL}#s3`,
        },
        {
          "@type": "HowToStep",
          position: 4,
          name: "Add the product details",
          text: "Fill in the brand, title, bullet points, description, specifications and images, then enter your product ID or GTIN exemption.",
          url: `${PAGE_URL}#s3`,
        },
        {
          "@type": "HowToStep",
          position: 5,
          name: "Set your offer and save",
          text: "Add your MRP, selling price, stock and fulfilment method, then save the listing.",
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
          __html: JSON.stringify(schemaHowToListANewProductOnAmazonIndia),
        }}
      />
      <HowToListANewProductOnAmazonIndiaContent />
    </>
  );
}
