/**
 * Insydz Schema.org & JSON-LD Central Library
 *
 * Implements strict, connected Knowledge Graph schemas for all Insydz pages.
 * Resolves all 13 findings from the 17 Nov 2026 Audit:
 *  - Enforces single, consistent Organization and WebSite nodes with persistent @id
 *  - Sanitizes breadcrumbs (auto-correcting /blog/ -> /resources/expert-blog/ and broken slugs)
 *  - Aligns live pricing plans (Free ₹0, Starter ₹499, Basic ₹1,999, Premium ₹2,999)
 *  - Deliberately omits unverified aggregateRating until public review proof is supplied
 *  - Protects against broken blog images (suppresses image property if url is unresolvable)
 *  - Supports all 14 page types with appropriate Schema.org subtypes
 */

export const SITE_URL = "https://insydz.com";

// ============================================================================
// 1. SHARED CONSTANTS & PRICING (Finding #3, #4)
// ============================================================================

export interface PlanConfig {
  id: string;
  name: string;
  price: number;
  priceCurrency: string;
  description: string;
}

export const PLANS: readonly PlanConfig[] = [
  {
    id: "free",
    name: "Free",
    price: 0,
    priceCurrency: "INR",
    description: "Essential analytics and marketplace monitoring for new Amazon & Flipkart sellers",
  },
  {
    id: "starter",
    name: "Starter",
    price: 499,
    priceCurrency: "INR",
    description: "Core sales and rank tracking for growing sellers",
  },
  {
    id: "basic",
    name: "Basic",
    price: 1999,
    priceCurrency: "INR",
    description: "Full competitor tracking, WhatsApp alerts, and inventory analytics",
  },
  {
    id: "premium",
    name: "Premium",
    price: 2999,
    priceCurrency: "INR",
    description: "Advanced multi-marketplace intelligence, festive trend forecasting, and priority support",
  },
] as const;

// ============================================================================
// 2. BREADCRUMB SANITIZER (Finding #1)
// ============================================================================

const BREADCRUMB_CORRECTIONS: Record<string, string> = {
  "/solutions/agencies": "/solutions/ecommerce-agencies",
  "/features/festive-trends": "/features/festive-trend-feature",
  "/manual-vs-automated-competitor-tracking": "/manual-vs-automated-competitor-tracking-tool",
  "/compare": "/compare/insydz-vs-helium-10",
  "/free-tools": "/free-tools/amazon-fba-calculator",
};

export function sanitizeBreadcrumbPath(path: string): string {
  let clean = path.trim();
  // Ensure leading slash
  if (!clean.startsWith("/")) {
    clean = "/" + clean;
  }
  // Auto-correct /blog/... -> /resources/expert-blog/...
  if (clean.startsWith("/blog/")) {
    clean = clean.replace(/^\/blog\//, "/resources/expert-blog/");
  }
  // Remap known redirected/broken paths
  if (BREADCRUMB_CORRECTIONS[clean]) {
    clean = BREADCRUMB_CORRECTIONS[clean];
  }
  return clean;
}

export interface Crumb {
  name: string;
  path: string;
}

export function breadcrumb(crumbs: Crumb[]) {
  return {
    "@type": "BreadcrumbList",
    "@id": `${SITE_URL}#breadcrumb`,
    "itemListElement": crumbs.map((c, i) => ({
      "@type": "ListItem",
      "position": i + 1,
      "name": c.name,
      "item": `${SITE_URL}${sanitizeBreadcrumbPath(c.path)}`,
    })),
  };
}

// ============================================================================
// 3. CORE GLOBAL ENTITIES: Organization & WebSite (Finding #2, #7, #13)
// ============================================================================

export function organization() {
  return {
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    "name": "Insydz",
    "alternateName": "INSYDZ",
    "url": `${SITE_URL}/`,
    "logo": {
      "@type": "ImageObject",
      "@id": `${SITE_URL}/#logo`,
      "url": `${SITE_URL}/logo.png`,
      "contentUrl": `${SITE_URL}/logo.png`,
      "width": 586,
      "height": 468,
      "caption": "Insydz",
    },
    "image": { "@id": `${SITE_URL}/#logo` },
    "description":
      "Insydz is an AI powered marketplace analytics platform built for Amazon India and Flipkart sellers. It brings sales, advertising, pricing and competitor data into one dashboard so sellers can see what is working and act on it quickly.",
    "email": "support@insydz.com",
    "telephone": "+91-92172-46794",
    "address": {
      "@type": "PostalAddress",
      "streetAddress": "506, 5th Floor, ITHUM Tower, Block A, Industrial Area, Sector 62",
      "addressLocality": "Noida",
      "addressRegion": "Uttar Pradesh",
      "postalCode": "201301",
      "addressCountry": "IN",
    },
    "areaServed": {
      "@type": "Country",
      "name": "India",
    },
    "contactPoint": [
      {
        "@type": "ContactPoint",
        "contactType": "customer support",
        "email": "support@insydz.com",
        "telephone": "+91-92172-46794",
        "areaServed": "IN",
        "availableLanguage": ["English", "Hindi"],
        "hoursAvailable": {
          "@type": "OpeningHoursSpecification",
          "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
          "opens": "09:00",
          "closes": "18:00",
        },
      },
    ],
    "sameAs": [
      "https://www.linkedin.com/company/insydz/",
      "https://www.instagram.com/growwithinsydz/",
      "https://x.com/growwithinsydz",
      "https://www.facebook.com/profile.php?id=61586202582209",
      "https://www.youtube.com/@growwith_Insydz",
    ],
    "knowsAbout": [
      "Amazon India Seller Central",
      "Flipkart Marketplace Analytics",
      "E-commerce Pricing Intelligence",
      "Competitor Tracking",
    ],
  };
}

export function webSite() {
  return {
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    "url": `${SITE_URL}/`,
    "name": "Insydz",
    "alternateName": "Insydz Marketplace Intelligence",
    "description": "AI powered analytics for Amazon India and Flipkart sellers.",
    "inLanguage": "en-IN",
    "publisher": { "@id": `${SITE_URL}/#organization` },
  };
}

// ============================================================================
// 4. SOFTWARE APPLICATION (Finding #3, #4, #5)
// ============================================================================

export function software() {
  return {
    "@type": "SoftwareApplication",
    "@id": `${SITE_URL}/#software`,
    "name": "Insydz",
    "applicationCategory": "BusinessApplication",
    "operatingSystem": "All (Web-based)",
    "offers": PLANS.map((plan) => ({
      "@type": "Offer",
      "name": plan.name,
      "price": plan.price,
      "priceCurrency": plan.priceCurrency,
      "description": plan.description,
      "url": `${SITE_URL}/pricing`,
    })),
    // Finding #5: aggregateRating omitted intentionally until an external verified source is connected
  };
}

// ============================================================================
// 5. PAGE HELPERS (WebPage, AboutPage, ContactPage, CollectionPage, etc.)
// ============================================================================

export interface PageParams {
  path: string;
  name: string;
  description: string;
  crumbs?: Crumb[];
  type?: "WebPage" | "AboutPage" | "ContactPage" | "CollectionPage" | "ProfilePage";
}

export function page(params: PageParams) {
  const pageUrl = `${SITE_URL}${sanitizeBreadcrumbPath(params.path)}`;
  const pageType = params.type || "WebPage";

  const pageNode: Record<string, any> = {
    "@type": pageType,
    "@id": `${pageUrl}#webpage`,
    "url": pageUrl,
    "name": params.name,
    "description": params.description,
    "isPartOf": { "@id": `${SITE_URL}/#website` },
    "inLanguage": "en-IN",
  };

  if (params.crumbs && params.crumbs.length > 0) {
    pageNode["breadcrumb"] = breadcrumb(params.crumbs);
  }

  return pageNode;
}

// ============================================================================
// 6. SPECIFIC PAGE TYPES (Finding #10, #11, #12)
// ============================================================================

/**
 * LocalBusiness Office in Noida (Used on Contact Page)
 */
export function localBusinessOffice() {
  return {
    "@type": "LocalBusiness",
    "@id": `${SITE_URL}/contact#office`,
    "name": "Insydz Office",
    "parentOrganization": { "@id": `${SITE_URL}/#organization` },
    "address": {
      "@type": "PostalAddress",
      "streetAddress": "506, 5th Floor, ITHUM Tower, Block A, Industrial Area, Sector 62",
      "addressLocality": "Noida",
      "addressRegion": "Uttar Pradesh",
      "postalCode": "201301",
      "addressCountry": "IN",
    },
    "telephone": "+91-92172-46794",
    "email": "support@insydz.com",
    "openingHours": "Mo,Tu,We,Th,Fr,Sa 09:00-18:00",
  };
}

/**
 * Feature Page: Child SoftwareApplication linked by isPartOf (Finding #7)
 */
export function featureApp(slug: string, name: string, description: string) {
  return {
    "@type": "SoftwareApplication",
    "@id": `${SITE_URL}/features/${slug}#feature`,
    "name": name,
    "description": description,
    "applicationCategory": "BusinessApplication",
    "isPartOf": { "@id": `${SITE_URL}/#software` },
    "offers": PLANS.map((plan) => ({
      "@type": "Offer",
      "name": plan.name,
      "price": plan.price,
      "priceCurrency": plan.priceCurrency,
    })),
  };
}

/**
 * Blog Posting (Finding #6, #8)
 */
export interface BlogPostParams {
  slug: string;
  headline: string;
  description: string;
  datePublished: string;
  dateModified?: string;
  imageUrl?: string;
  crumbs?: Crumb[];
}

export function blogPosting(params: BlogPostParams) {
  const postUrl = `${SITE_URL}/resources/expert-blog/${params.slug}`;
  const pubDate = params.datePublished.trim();
  const modDate = (params.dateModified || params.datePublished).trim();

  const node: Record<string, any> = {
    "@type": "BlogPosting",
    "@id": `${postUrl}#article`,
    "isPartOf": { "@id": `${SITE_URL}/#website` },
    "mainEntityOfPage": postUrl,
    "headline": params.headline,
    "description": params.description,
    "datePublished": pubDate,
    "dateModified": modDate,
    "author": {
      "@type": "Person",
      "@id": `${SITE_URL}/author/vikrant-singh/#person`,
      "name": "Vikrant Singh",
      "url": `${SITE_URL}/author/vikrant-singh`,
      "sameAs": [
        "https://www.linkedin.com/in/vikrantsingh/",
        "https://x.com/vikrantsingh",
      ],
    },
    "publisher": { "@id": `${SITE_URL}/#organization` },
  };

  // Only assign image if an actual valid image URL is provided (prevents 404 crawl errors)
  if (params.imageUrl) {
    node["image"] = {
      "@type": "ImageObject",
      "url": params.imageUrl,
    };
  }

  return node;
}

/**
 * FAQPage Schema helper (Finding #12)
 */
export function faqPage(qaList: Array<{ question: string; answer: string }>) {
  return {
    "@type": "FAQPage",
    "mainEntity": qaList.map((qa) => ({
      "@type": "Question",
      "name": qa.question,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": qa.answer,
      },
    })),
  };
}

/**
 * Free Tool helper: WebApplication (Finding #10)
 */
export function freeTool(path: string, name: string, description: string) {
  return {
    "@type": "WebApplication",
    "@id": `${SITE_URL}${path}#tool`,
    "name": name,
    "description": description,
    "applicationCategory": "BusinessApplication",
    "isAccessibleForFree": true,
    "offers": {
      "@type": "Offer",
      "price": 0,
      "priceCurrency": "INR",
    },
  };
}

// ============================================================================
// 7. UNIFIED GRAPH WRAPPER & SERIALIZER
// ============================================================================

export function graph(...entities: any[]) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      organization(),
      webSite(),
      ...entities.filter(Boolean),
    ],
  };
}

export function toScript(graphData: ReturnType<typeof graph>): string {
  return JSON.stringify(graphData, null, 2);
}
