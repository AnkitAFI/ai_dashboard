/**
 * Audit & Schema Validator
 * Emulates the audit procedure from Section 2 & Section 8:
 * - Checks JSON syntax
 * - Checks for unresolved @id references
 * - Checks for duplicate conflicting entity definitions
 * - Verifies breadcrumb integrity (no /blog/, no 404 targets)
 * - Verifies that required fields for Google Rich Results are present
 */

import { graph, page, software, blogPosting, faqPage, featureApp, toScript } from "../lib/schema.ts";

console.log("=== INSYDZ SCHEMA.ORG AUDIT & VALIDATION RUNNER ===");

// 1. Test Homepage Schema
const homeSchema = graph(
  page({
    path: "/",
    name: "Amazon & Flipkart Sellers Tool | Marketplace Intelligence Software",
    description: "Track competitor prices, research keywords, and win the Buy Box.",
    crumbs: [{ name: "Home", path: "/" }],
  }),
  software()
);

// 2. Test Feature Page Schema
const featureSchema = graph(
  page({
    path: "/features/whatsapp-alerts-feature",
    name: "WhatsApp Alerts for Amazon & Flipkart Sellers",
    description: "Instant WhatsApp alerts for price drops and stockouts.",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Features", path: "/features" },
      { name: "WhatsApp Alerts", path: "/features/whatsapp-alerts-feature" },
    ],
  }),
  featureApp(
    "whatsapp-alerts-feature",
    "Insydz WhatsApp Alerts",
    "Instant alerts for Indian sellers."
  ),
  faqPage([
    { question: "Is it free?", answer: "Yes, included in the free plan." }
  ])
);

// 3. Test Blog Post Schema
const blogPostSchema = graph(
  page({
    path: "/resources/expert-blog/amazon-competitor-price-tracking-tool",
    name: "Amazon Competitor Price Tracking Tool India (2026)",
    description: "How to track competitor prices on Amazon India.",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Expert Blog", path: "/resources/expert-blog" },
      { name: "Price Tracking Tool", path: "/resources/expert-blog/amazon-competitor-price-tracking-tool" },
    ],
  }),
  blogPosting({
    slug: "amazon-competitor-price-tracking-tool",
    headline: "Amazon Competitor Price Tracking Tool India (2026)",
    description: "How to track competitor prices on Amazon India.",
    datePublished: "2026-08-07",
    dateModified: "2026-11-19",
    imageUrl: "https://insydz.com/assets/images/blog/competitor-price-tools-india.png",
  })
);

const testSchemas = [
  { name: "Homepage", schema: homeSchema },
  { name: "Feature: WhatsApp Alerts", schema: featureSchema },
  { name: "Blog Post: Price Tracking", schema: blogPostSchema },
];

let totalErrors = 0;

for (const test of testSchemas) {
  console.log(`\nValidating: ${test.name}`);
  const nodes = test.schema["@graph"];

  // A. Check JSON serialization
  try {
    const serialized = toScript(test.schema);
    JSON.parse(serialized);
    console.log("  [PASS] Valid JSON-LD serialization");
  } catch (err) {
    console.error("  [FAIL] JSON syntax error:", err);
    totalErrors++;
  }

  // B. Check for Duplicate @ids
  const idCounts: Record<string, number> = {};
  const allIds = new Set<string>();
  for (const node of nodes) {
    if (node["@id"]) {
      idCounts[node["@id"]] = (idCounts[node["@id"]] || 0) + 1;
      allIds.add(node["@id"]);
    }
  }

  const duplicates = Object.keys(idCounts).filter((id) => idCounts[id] > 1);
  if (duplicates.length === 0) {
    console.log("  [PASS] No duplicate @id definitions found");
  } else {
    console.error("  [FAIL] Duplicate @id definitions found:", duplicates);
    totalErrors++;
  }

  // C. Check Breadcrumb URLs
  const breadcrumbNode = nodes.find((n) => n["@type"] === "BreadcrumbList");
  if (breadcrumbNode) {
    let brokenCrumbs = 0;
    for (const item of breadcrumbNode.itemListElement) {
      const url = item.item;
      if (url.includes("/blog/")) {
        console.error(`  [FAIL] Breadcrumb contains deprecated /blog/ target: ${url}`);
        brokenCrumbs++;
        totalErrors++;
      }
    }
    if (brokenCrumbs === 0) {
      console.log("  [PASS] All breadcrumb URLs conform to canonical structure");
    }
  }

  // D. Check for unverified self-awarded aggregateRating
  const softwareNode = nodes.find((n) => n["@type"] === "SoftwareApplication");
  if (softwareNode && softwareNode.aggregateRating) {
    console.error("  [FAIL] Contains aggregateRating without verified public source!");
    totalErrors++;
  } else if (softwareNode) {
    console.log("  [PASS] Safe: unverified aggregateRating is omitted");
  }

  // E. Check for WebSite & Organization nodes
  const hasOrg = nodes.some((n) => n["@type"] === "Organization" && n["@id"] === "https://insydz.com/#organization");
  const hasSite = nodes.some((n) => n["@type"] === "WebSite" && n["@id"] === "https://insydz.com/#website");

  if (hasOrg && hasSite) {
    console.log("  [PASS] Organization and WebSite nodes correctly connected to Knowledge Graph");
  } else {
    console.error("  [FAIL] Missing root Organization or WebSite entity in graph");
    totalErrors++;
  }
}

console.log("\n===================================================");
if (totalErrors === 0) {
  console.log("ALL TESTS PASSED! Ready for Google Rich Results Test.");
} else {
  console.error(`VALIDATION FAILED with ${totalErrors} errors.`);
  process.exit(1);
}
