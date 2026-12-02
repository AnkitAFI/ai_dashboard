import fs from "fs";
import path from "path";
import {
  graph,
  page,
  software,
  featureApp,
  blogPosting,
  faqPage,
  freeTool,
  localBusinessOffice,
  toScript,
  PLANS,
} from "../lib/schema";

const outDir = path.join(process.cwd(), "docs", "rendered-schema");
if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

// 01. Homepage
const home = graph(
  page({
    path: "/",
    name: "Amazon & Flipkart Sellers Tool | Marketplace Intelligence Software",
    description: "Track competitor prices, research keywords, and win the Buy Box on Amazon & Flipkart.",
    crumbs: [{ name: "Home", path: "/" }],
  }),
  software()
);
fs.writeFileSync(path.join(outDir, "01-home.json"), toScript(home));

// 02. Pricing
const pricing = graph(
  page({
    path: "/pricing",
    name: "Insydz Pricing — Plans, Subscriptions & Free Trial",
    description: "View Insydz pricing plans, flexible monthly and annual subscriptions for solo sellers and agencies.",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Pricing", path: "/pricing" },
    ],
  }),
  software(),
  faqPage([
    { question: "Is the free plan really free forever?", answer: "Yes, completely free forever." },
    { question: "Do I need a credit card to start?", answer: "No credit card required." },
  ])
);
fs.writeFileSync(path.join(outDir, "02-pricing.json"), toScript(pricing));

// 03. Feature: WhatsApp Alerts
const featureWhatsApp = graph(
  page({
    path: "/features/whatsapp-alerts-feature",
    name: "WhatsApp Alerts for Amazon & Flipkart Sellers",
    description: "Instant WhatsApp alerts for price drops, stockouts, and review changes.",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Features", path: "/features" },
      { name: "WhatsApp Alerts", path: "/features/whatsapp-alerts-feature" },
    ],
  }),
  featureApp(
    "whatsapp-alerts-feature",
    "Insydz WhatsApp Alerts",
    "Instant WhatsApp alerts for Amazon & Flipkart sellers."
  ),
  faqPage([
    { question: "Are WhatsApp alerts available on the free plan?", answer: "Yes, included in the free plan." },
  ])
);
fs.writeFileSync(path.join(outDir, "03-feature-whatsapp.json"), toScript(featureWhatsApp));

// 04. Blog Posting
const blogPost = graph(
  page({
    path: "/resources/expert-blog/amazon-competitor-price-tracking-tool",
    name: "Amazon Competitor Price Tracking Tool India (2026)",
    description: "Complete guide to automated competitor price tracking for Indian marketplace sellers.",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Expert Blog", path: "/resources/expert-blog" },
      { name: "Price Tracking Tool", path: "/resources/expert-blog/amazon-competitor-price-tracking-tool" },
    ],
  }),
  blogPosting({
    slug: "amazon-competitor-price-tracking-tool",
    headline: "Amazon Competitor Price Tracking Tool India (2026)",
    description: "Complete guide to automated competitor price tracking for Indian marketplace sellers.",
    datePublished: "2026-08-07",
    dateModified: "2026-11-19",
    imageUrl: "https://insydz.com/assets/images/blog/competitor-price-tools-india.png",
  })
);
fs.writeFileSync(path.join(outDir, "06-blog-post.json"), toScript(blogPost));

// 05. Contact Page with LocalBusiness Office
const contact = graph(
  page({
    path: "/about/contact-us",
    name: "Contact Us | Insydz",
    description: "Get in touch with the Insydz team in Noida, India.",
    type: "ContactPage",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Contact", path: "/about/contact-us" },
    ],
  }),
  localBusinessOffice()
);
fs.writeFileSync(path.join(outDir, "11-contact.json"), toScript(contact));

console.log(`Rendered schema files written to: ${outDir}`);
