import { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://insydz.com";

  // Core static pages with appropriate priorities and change frequencies
  const staticRoutes: Array<{
    path: string;
    priority: number;
    changeFrequency: "daily" | "weekly" | "monthly" | "yearly";
    lastModified: Date;
  }> = [
    { path: "", priority: 1.0, changeFrequency: "daily", lastModified: new Date("2026-11-19") },
    { path: "/pricing", priority: 0.9, changeFrequency: "weekly", lastModified: new Date("2026-11-19") },
    { path: "/about/contact-us", priority: 0.7, changeFrequency: "monthly", lastModified: new Date("2026-11-19") },
    { path: "/about/our-vision", priority: 0.6, changeFrequency: "monthly", lastModified: new Date("2026-10-15") },
    { path: "/about/careers", priority: 0.6, changeFrequency: "monthly", lastModified: new Date("2026-10-15") },
    { path: "/author/vikrant-singh", priority: 0.7, changeFrequency: "monthly", lastModified: new Date("2026-11-19") },
    
    // Features
    { path: "/features", priority: 0.8, changeFrequency: "weekly", lastModified: new Date("2026-11-15") },
    { path: "/features/competitor-price-tracking-feature", priority: 0.8, changeFrequency: "weekly", lastModified: new Date("2026-11-19") },
    { path: "/features/review-analytics-feature", priority: 0.8, changeFrequency: "weekly", lastModified: new Date("2026-11-19") },
    { path: "/features/price-optimization-feature", priority: 0.8, changeFrequency: "weekly", lastModified: new Date("2026-11-19") },
    { path: "/features/keyword-rank-tracking-feature", priority: 0.8, changeFrequency: "weekly", lastModified: new Date("2026-11-19") },
    { path: "/features/product-research-feature", priority: 0.8, changeFrequency: "weekly", lastModified: new Date("2026-11-19") },
    { path: "/features/ai-recommendations-feature", priority: 0.8, changeFrequency: "weekly", lastModified: new Date("2026-11-19") },
    { path: "/features/whatsapp-alerts-feature", priority: 0.8, changeFrequency: "weekly", lastModified: new Date("2026-11-19") },
    { path: "/features/festive-trend-feature", priority: 0.8, changeFrequency: "weekly", lastModified: new Date("2026-11-19") },

    // Solutions
    { path: "/solutions", priority: 0.8, changeFrequency: "weekly", lastModified: new Date("2026-10-20") },
    { path: "/solutions/amazon-sellers", priority: 0.8, changeFrequency: "weekly", lastModified: new Date("2026-10-20") },
    { path: "/solutions/amazon-advertising", priority: 0.8, changeFrequency: "weekly", lastModified: new Date("2026-10-20") },
    { path: "/solutions/flipkart-sellers", priority: 0.8, changeFrequency: "weekly", lastModified: new Date("2026-10-20") },
    { path: "/solutions/ecommerce-agencies", priority: 0.8, changeFrequency: "weekly", lastModified: new Date("2026-11-19") },
    { path: "/solutions/brand-managers", priority: 0.8, changeFrequency: "weekly", lastModified: new Date("2026-10-20") },

    // Use cases
    { path: "/use-cases", priority: 0.7, changeFrequency: "monthly", lastModified: new Date("2026-10-01") },
    { path: "/use-cases/track-competitor-prices", priority: 0.7, changeFrequency: "monthly", lastModified: new Date("2026-10-01") },
    { path: "/use-cases/find-profitable-products", priority: 0.7, changeFrequency: "monthly", lastModified: new Date("2026-10-01") },
    { path: "/use-cases/analyze-customer-reviews", priority: 0.7, changeFrequency: "monthly", lastModified: new Date("2026-10-01") },
    { path: "/use-cases/improve-seo", priority: 0.7, changeFrequency: "monthly", lastModified: new Date("2026-10-01") },
    { path: "/use-cases/avoid-stockouts", priority: 0.7, changeFrequency: "monthly", lastModified: new Date("2026-10-01") },

    // Comparisons & Tools
    { path: "/compare/insydzvshelium", priority: 0.7, changeFrequency: "monthly", lastModified: new Date("2026-09-15") },
    { path: "/free-tools/free-amazon-product-analyzer", priority: 0.7, changeFrequency: "monthly", lastModified: new Date("2026-09-15") },
    { path: "/free-tools/free-review-sentiment-checker", priority: 0.7, changeFrequency: "monthly", lastModified: new Date("2026-09-15") },
    { path: "/free-tools/free-competitor-price-checker", priority: 0.7, changeFrequency: "monthly", lastModified: new Date("2026-09-15") },

    // Resources
    { path: "/resources/expert-blog", priority: 0.8, changeFrequency: "daily", lastModified: new Date("2026-11-19") },
    { path: "/resources/video-guides", priority: 0.7, changeFrequency: "monthly", lastModified: new Date("2026-11-19") },
    { path: "/terms-service", priority: 0.3, changeFrequency: "yearly", lastModified: new Date("2026-01-01") },
    { path: "/privacy-policy", priority: 0.3, changeFrequency: "yearly", lastModified: new Date("2026-01-01") },
  ];

  // Canonical active blog post slugs (excluding redirected duplicate paths)
  const canonicalBlogSlugs = [
    "agency-client-reporting-automation",
    "ai-review-intelligence-tool-for-amazon-and-flipkart-sellers",
    "amazon-competitor-price-tracking-tool",
    "amazon-great-freedom-festival-2026-seller-guide",
    "amazon-great-indian-festival-flipkart-big-billion-days-2026",
    "amazon-listing-hijacker-india",
    "amazon-listing-not-ranking-india",
    "amazon-private-label-india-2026",
    "amazon-review-analysis-guide-india",
    "amazon-seo-tool-india",
    "amazon-vine-program-india-2026",
    "amazon-vs-flipkart-india-seller",
    "amazon-zero-referral-fee",
    "analyze-amazon-reviews-tool-india",
    "best-amazon-keyword-research-tool-india",
    "best-amazon-seller-tools-india-2026",
    "best-competitor-price-tracking-tools-india",
    "best-flipkart-analytics-tool",
    "competitor-undercutting-amazon-india",
    "cost-to-start-selling-on-amazon-india-2026",
    "find-competitor-keywords-amazon-india",
    "flipkart-keyword-research-tool",
    "flipkart-seller-analytics-tool-india",
    "how-to-rank-page-1-amazon-india",
    "how-to-sell-on-amazon-india-fba-beginners-2026",
    "how-to-start-online-selling-business-india",
    "increase-sales-amazon-india-without-ad-spend",
    "insydz-vs-helium-10-india",
    "insydz-vs-sellerapp-india",
    "manual-vs-automated-competitor-tracking-tool",
    "negative-reviews-amazon-india",
    "raksha-bandhan-2026-seller-guide",
    "review-analysis-guide-india",
  ];

  const blogRoutes = canonicalBlogSlugs.map((slug) => ({
    url: `${baseUrl}/resources/expert-blog/${slug}`,
    lastModified: new Date("2026-11-19"),
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  const staticEntries = staticRoutes.map((route) => ({
    url: `${baseUrl}${route.path}`,
    lastModified: route.lastModified,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  return [...staticEntries, ...blogRoutes];
}
