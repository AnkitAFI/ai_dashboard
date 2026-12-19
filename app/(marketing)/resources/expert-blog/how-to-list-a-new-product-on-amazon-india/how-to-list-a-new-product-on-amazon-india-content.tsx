"use client";

import { useState, useEffect } from "react";
import type { CSSProperties } from "react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { MarketingHeader } from "@/components/layout/MarketingHeader";
import KeyTakeawaysBox from "../components/KeyTakeawaysBox";
import InfoBanner from "../components/InfoBanner";
import FAQ from "../components/FAQ";
import FinalCTA from "../components/FinalCTA";
import HeroSection from "../components/HeroSection";
import SectionQA from "../components/SectionQA";
import DataTable, { TableColumn, TableRow } from "../components/DataTable";
import NumberedCards from "../components/NumberedCards";
import InsightCards from "../components/InsightCard";
import Breadcrumb from "../components/Breadcrumb";
import BlogImageSection from "../components/BlogImageSection";
import TableOfContents from "../components/TableOfContents";
import MobileTableOfContents from "../components/MobileTableOfContents";

// ── THEME ──────────────────────────────────────────────────────────────────────
// Change the colors for this whole blog here. Yellow is this blog's slot in the
// yellow, red, green, purple, blue colour rotation.
const THEME = {
  accent: "#CA8A04", // main color (hero title highlight, buttons, borders)
  bright: "#EAB308", // bright yellow (progress bar, chart bars)
  accentText: "#A16207", // darker yellow for text, links and number badges (readable on white)
  accentOnDark: "#FACC15", // accent used for text/links in dark mode
  soft: "#FEFCE8", // light background for boxes and hero
  softDark: "rgba(234,179,8,0.14)", // soft background in dark mode
  border: "#FDE68A", // card borders
  dark: "#1C1917", // dark box and hero (dark mode) background
  ctaFrom: "#854D0E", // FinalCTA gradient start
  ctaTo: "#CA8A04", // FinalCTA gradient end
};

// CSS variables so links, code chips, TOC and progress bar follow THEME too
const themeVars = {
  "--t-accent": THEME.accent,
  "--t-bright": THEME.bright,
  "--t-text": THEME.accentText,
  "--t-accent-dark": THEME.accentOnDark,
  "--t-soft": THEME.soft,
  "--t-soft-dark": THEME.softDark,
  "--t-border": THEME.border,
} as CSSProperties;

const A = "theme-link";

// ── TOC Items ──────────────────────────────────────────────────────────────────
const tocItems = [
  { id: "s1", label: "Key Takeaways" },
  { id: "s2", label: "What You Need Before You List" },
  { id: "s3", label: "How to List a New Product, Step by Step" },
  { id: "s4", label: "Barcode, GTIN Exemption and Category Approval" },
  { id: "s5", label: "Fulfilment Options and Costs" },
  { id: "s6", label: "How to Make Your Listing Easy to Find" },
  { id: "s7", label: "Why New Listings Get Rejected" },
  { id: "s8", label: "Frequently Asked Questions" },
];

// ── Key Takeaways ──────────────────────────────────────────────────────────────
const keyTakeaways = [
  "Registering an account does not put anything on sale. Your product reaches shoppers only after you create a listing.",
  "To list a new product, sign in to Seller Central, open Inventory, choose Add a Product and search for your item.",
  "If the product is already on Amazon, match the existing page and add your price and quantity instead of creating a duplicate.",
  "A product that is not yet on Amazon needs a product ID, such as a UPC, EAN or ISBN. Products without a barcode need a GTIN exemption, and some categories need approval first.",
  "Use a pure white background and at least 1,000 pixels on the longest side for the main image, with 1,600 recommended.",
];

// ── Related searches chart (s2) ────────────────────────────────────────────────
const searchBars = [
  { label: "Amazon Seller Central India", value: "6,600", width: 100 },
  { label: "Amazon seller registration", value: "4,400", width: 67 },
  { label: "Amazon Seller Flex", value: "4,400", width: 67 },
  { label: "Amazon seller charges", value: "1,600", width: 24 },
  { label: "Amazon FBA India", value: "720", width: 11 },
  { label: "Amazon SEO", value: "480", width: 7 },
];

// ── Steps (s3) ─────────────────────────────────────────────────────────────────
const steps = [
  {
    title: "Open Add a Product",
    description:
      "Sign in to Seller Central and go to Inventory, then Add a Product.",
  },
  {
    title: "Search for your product",
    description:
      "Search by product name, UPC, EAN or ISBN. If a page exists, select it and add your price and quantity.",
  },
  {
    title: "Create a new listing",
    description:
      "If no page exists, choose to create a new listing and select the correct category.",
  },
  {
    title: "Add the product details",
    description:
      "Fill in the brand, title, bullet points, description, specifications and images, then enter your product ID or GTIN exemption.",
  },
  {
    title: "Set your offer and save",
    description:
      "Add your MRP, selling price, stock and fulfilment method, then save the listing.",
  },
];

// ── Product ID Table (s4) ──────────────────────────────────────────────────────
const idColumns: TableColumn[] = [
  { key: "situation", label: "YOUR SITUATION" },
  { key: "action", label: "WHAT TO DO" },
  { key: "watch", label: "WATCH FOR" },
];

const idRows: TableRow[] = [
  {
    situation: { value: "Product has a barcode", className: "font-semibold" },
    action: "Get the barcode from GS1 India and enter it as the product ID.",
    watch: "Each variant needs its own barcode.",
  },
  {
    situation: { value: "Product has no barcode", className: "font-semibold" },
    action:
      "Request a GTIN exemption in Seller Central and list once Amazon approves it.",
    watch:
      "Amazon’s blog links exemptions to Brand Registry, so check eligibility first.",
  },
  {
    situation: {
      value: "Product is already on Amazon",
      className: "font-semibold",
    },
    action: "Match the existing page and add your offer.",
    watch: "A new page for an existing product creates a duplicate.",
  },
  {
    situation: {
      value: "Gated category or protected brand",
      className: "font-semibold",
    },
    action:
      "Submit the documents Amazon asks for, such as an invoice and a brand letter of authorisation.",
    watch: "Some categories also ask for an FSSAI or BIS licence.",
  },
];

// ── FAQs (s8) ──────────────────────────────────────────────────────────────────
const faqs = [
  {
    q: "Can I list a product on Amazon India without a barcode?",
    a: "Often, yes. If your product has no barcode, you can request a GTIN exemption in Seller Central, and Amazon says you can list once it reviews and approves the request. Amazon India’s seller blog links exemptions to Brand Registry, so check your eligibility first.",
  },
  {
    q: "What if my product is already on Amazon India?",
    a: "Match the existing page instead of creating a new one. Search by product name, UPC, EAN or ISBN, select the page that appears, then add your price and quantity. This avoids duplicate listings and places your offer where shoppers already look.",
  },
  {
    q: "What size should my Amazon product images be?",
    a: "Use at least 1,000 pixels on the longest side, because that size allows zoom, and aim for the 1,600 pixels that Amazon India recommends. The main image needs a pure white background. JPEG is the preferred file format, and TIFF is also accepted.",
  },
  {
    q: "Do I need GST to list a product on Amazon India?",
    a: "For most products, yes. Amazon’s beginner guide says you enter your GST number and verify it with your GSTIN certificate during registration, so keep the certificate ready before you start. A few exempt products, such as books, do not need GST.",
  },
];

const iconStyle: CSSProperties = {
  fontFamily: "'Sora', sans-serif",
  fontWeight: 800,
  fontSize: 15,
};

export default function HowToListANewProductOnAmazonIndiaContent() {
  const { resolvedTheme } = useTheme();
  const [activeSection, setActiveSection] = useState("s1");
  const [scrollPct, setScrollPct] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      setScrollPct(Math.min((window.scrollY / total) * 100, 100));
      let found = false;
      for (let i = tocItems.length - 1; i >= 0; i--) {
        const el = document.getElementById(tocItems[i].id);
        if (el && window.scrollY >= el.offsetTop - 130) {
          setActiveSection(tocItems[i].id);
          found = true;
          break;
        }
      }
      if (!found) {
        setActiveSection("s1");
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const go = (id: string) => {
    document
      .getElementById(id)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div
      className="min-h-screen bg-white dark:bg-gray-950 transition-colors"
      style={themeVars}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@300;400;500;600;700;800;900&family=Lora:ital,wght@0,400;0,600;1,400&display=swap');
        *,*::before,*::after{box-sizing:border-box}
        html{scroll-behavior:smooth}
        body{overflow-x:hidden}

        .read-progress{position:fixed;top:64px;left:0;height:3px;background:var(--t-bright);z-index:200;transition:width .1s linear;border-radius:0 2px 2px 0}
        @media(min-width:640px){.read-progress{top:72px}}
        @media(min-width:1024px){.read-progress{top:80px}}

        .article-layout{max-width:1240px;margin:0 auto;padding:32px 16px 60px;display:grid;grid-template-columns:1fr;gap:0;align-items:start}
        @media(min-width:768px){.article-layout{padding:40px 20px 70px;grid-template-columns:220px 1fr;gap:28px;align-items:start}}
        @media(min-width:1024px){.article-layout{padding:48px 24px 80px;grid-template-columns:280px 1fr;gap:40px;align-items:start}}
        @media(min-width:1280px){.article-layout{grid-template-columns:308px 1fr;gap:52px;align-items:start}}

        .toc-sidebar{display:none}
        @media(min-width:768px){.toc-sidebar{display:block;position:sticky;top:76px;background:#fff;border:1px solid #E5E7EB;border-radius:12px;padding:18px;box-shadow:0 1px 3px rgba(0,0,0,.07),0 4px 12px rgba(0,0,0,.05);max-height:calc(100vh - 96px);overflow-y:auto;align-self:start;height:fit-content}}
        @media(min-width:1024px){.toc-sidebar{top:80px;padding:22px}}
        .dark .toc-sidebar{background:#111827;border-color:#1f2937}

        .mobile-toc-btn{display:flex;width:100%;background:#fff;border:1px solid #E5E7EB;border-radius:12px;padding:12px 16px;font-family:'Sora',sans-serif;font-size:13px;font-weight:600;color:#111;cursor:pointer;align-items:center;justify-content:space-between;margin-bottom:14px}
        .dark .mobile-toc-btn{background:#111827;border-color:#1f2937;color:#f9fafb}
        @media(min-width:768px){.mobile-toc-btn{display:none}}
        .mobile-toc-panel{display:none;background:#fff;border:1px solid #E5E7EB;border-radius:12px;padding:14px;margin-bottom:20px}
        .dark .mobile-toc-panel{background:#111827;border-color:#1f2937}
        .mobile-toc-panel.open{display:block}

        .article-body{font-family:'Lora',serif;font-size:15px;line-height:1.78;color:#1E293B}
        @media(min-width:640px){.article-body{font-size:15.5px}}
        @media(min-width:1024px){.article-body{font-size:16px}}
        .dark .article-body{color:#d1d5db}

        .article-body p,.article-body li{font-family:'Lora',serif;margin-bottom:14px;font-size:14.5px;line-height:1.78}
        @media(min-width:640px){.article-body p{font-size:15px;margin-bottom:16px}}
        .article-body strong{font-weight:700;color:#0A0F1A}
        .dark .article-body strong{color:#f9fafb}

        .article-body h1,.article-body h2,.article-body h3,.article-body h4,.article-body th,.article-body td{font-family:'Sora',sans-serif}
        .article-body h2{font-family:'Sora',sans-serif;font-size:18px;font-weight:800;color:#0A0F1A;margin:40px 0 12px;padding-bottom:10px;border-bottom:2px solid #E5E7EB;letter-spacing:-.3px;line-height:1.3;scroll-margin-top:120px}
        @media(min-width:640px){.article-body h2{font-size:20px;margin:48px 0 14px}}
        @media(min-width:1024px){.article-body h2{font-size:22px;margin:52px 0 14px}}
        .dark .article-body h2{color:#f9fafb;border-color:#1f2937}
        .article-body h2:first-child{margin-top:0}

        /* Links and code chips follow THEME */
        .theme-link{color:var(--t-text);text-decoration:underline;text-underline-offset:3px;font-weight:600}
        .dark .theme-link{color:var(--t-accent-dark)}
        .article-body code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.88em;background:var(--t-soft);border:1px solid var(--t-border);color:var(--t-text);padding:1px 6px;border-radius:6px}
        .dark .article-body code{background:var(--t-soft-dark);color:var(--t-accent-dark)}

        /* Bullet lists follow THEME */
        .article-body ul.theme-list{list-style:disc;margin:4px 0 20px;padding-left:22px}
        .article-body ul.theme-list li{margin-bottom:10px}
        .article-body ul.theme-list li:last-child{margin-bottom:0}
        .article-body ul.theme-list li::marker{color:var(--t-accent)}
        .dark .article-body ul.theme-list li::marker{color:var(--t-accent-dark)}

        /* Related searches chart (s2) */
        .chart{margin:8px 0 8px}
        .bar-row{display:flex;align-items:center;gap:12px;margin:12px 0}
        .bar-label{width:200px;flex-shrink:0;font-family:'Sora',sans-serif;font-size:13px;font-weight:600;color:#0A0F1A}
        .dark .bar-label{color:#f9fafb}
        .bar-track{flex:1;background:var(--t-soft);border:1px solid var(--t-border);border-radius:8px;overflow:hidden;height:26px}
        .dark .bar-track{background:var(--t-soft-dark);border-color:#292524}
        .bar-fill{height:100%;background:linear-gradient(90deg,var(--t-accent),var(--t-bright));border-radius:8px}
        .bar-value{width:56px;text-align:right;font-family:'Sora',sans-serif;font-weight:800;font-size:14px;color:#0A0F1A}
        .dark .bar-value{color:#f9fafb}
        .article-body p.chart-caption{font-size:12px;line-height:1.6;color:#64748B;font-style:italic;margin:6px 0 20px}
        .dark .article-body p.chart-caption{color:#9CA3AF}
        @media(max-width:600px){.bar-label{width:120px;font-size:12px}}

        /* Table footnote (s4) */
        .article-body p.table-note{font-size:12px;line-height:1.6;color:#64748B;font-style:italic;margin:-18px 0 20px}
        .dark .article-body p.table-note{color:#9CA3AF}

        /* NumberedCards ships with 8-10px text on phones; keep steps readable */
        .nc-fix h3{font-size:clamp(14px,2vw,16px)!important}
        .nc-fix p{font-size:clamp(13px,1.6vw,14.5px)!important}
        .nc-fix div[style*="border-radius: 50%"]{font-size:14px!important;font-weight:700!important}

        /* TOC links follow THEME */
        .toc-link{display:block;font-size:13px;font-weight:500;color:#64748B;padding:8px 16px;border-radius:6px;cursor:pointer;border:none;background:none;text-align:left;width:100%;transition:all .15s ease;margin-bottom:4px;line-height:1.4;border-left:3px solid transparent;font-family:'Sora',sans-serif}
        @media(min-width:1024px){.toc-link{font-size:14px;padding:8px 18px}}
        .toc-link:hover{color:var(--t-text);background:var(--t-soft);border-left-color:var(--t-accent)}
        .toc-link.active{color:var(--t-text);background:var(--t-soft);border-left-color:var(--t-accent)}
        .dark .toc-link{color:#9CA3AF}
        .dark .toc-link:hover{background:var(--t-soft-dark);color:var(--t-accent-dark);border-left-color:var(--t-accent-dark)}
        .dark .toc-link.active{background:var(--t-soft-dark);color:var(--t-accent-dark);border-left-color:var(--t-accent-dark)}

        #s1,#s2,#s3,#s4,#s5,#s6,#s7,#s8{scroll-margin-top:120px}

        /* breadcrumb */
        .breadcrumb{background:#F5F8FF;border-bottom:1px solid #E5E7EB;padding:8px 0}
        .breadcrumb-inner{max-width:1240px;margin:0 auto;padding:0 16px;display:flex;align-items:center;gap:4px;font-size:11.5px;color:#94A3B8;flex-wrap:wrap;font-family:'Sora',sans-serif}
        @media(min-width:640px){.breadcrumb-inner{padding:0 20px;gap:6px;font-size:12.5px}}
        @media(min-width:1024px){.breadcrumb-inner{padding:0 24px}}
      `}</style>

      <div className="read-progress" style={{ width: `${scrollPct}%` }} />

      <MarketingHeader />

      <Breadcrumb
        items={[
          { label: "Home", href: "/" },
          { label: "Expert Blog", href: "/resources/expert-blog" },
          { label: "How to List a New Product" },
        ]}
      />

      {/* HERO SECTION */}
      <HeroSection
        resolvedTheme={resolvedTheme}
        badgeText="Seller Guide · Amazon India"
        title={
          <>
            <span style={{ color: THEME.accent }}>
              How to List a New Product
            </span>{" "}
            on Amazon India?
          </>
        }
        description={
          <>
            A step by step guide to creating your first listing in Seller
            Central, from product ID and approvals to images, fulfilment and
            search.
          </>
        }
        authorName="Vikrant Singh"
        authorUrl="/author/vikrant-singh"
        publishDate="December 18, 2026"
        readTime="7 min read"
        bgColor={{
          light: THEME.soft,
          dark: THEME.dark,
        }}
        highlightColor={THEME.accent}
      />

      <div style={{ maxWidth: 1240, margin: "24px auto 0", padding: "0 16px" }}>
        {/* Quick Answer Banner */}
        <InfoBanner
          accentColor={THEME.accentText}
          backgroundColor={THEME.soft}
          title="⚡ QUICK ANSWER"
          content={
            <>
              To list a new product on Amazon India, sign in to{" "}
              <strong>Amazon Seller Central</strong>, open Inventory, choose Add
              a Product and search for your item. If it is already on Amazon,
              add your price and quantity to that page, and if not, create a new
              listing with your category, brand, product ID, images and
              details. Products without a barcode need a GTIN exemption, and
              some categories need approval first.
            </>
          }
        />

        {/* Listing Checklist Graphic (image_1) */}
        <BlogImageSection
          imageSrc="/images/blogs/43-how-to-list-a-new-product-on-amazon-india/43_blog_image_1.webp"
          altText="Listing checklist card for a new Amazon India product, covering basics, product ID, images of at least 1,000 pixels and pricing"
          caption="The details to have ready before you open Add a Product."
        />

        {/* Key Takeaways Box */}
        <div
          style={{ maxWidth: 1240, margin: "0 auto", padding: "8px 12px 0" }}
        >
          <div id="s1">
            <KeyTakeawaysBox
              title="Key Takeaways"
              items={keyTakeaways}
              accentColor={THEME.accent}
              backgroundColor={THEME.dark}
            />
          </div>
        </div>
      </div>

      {/* ARTICLE LAYOUT */}
      <div className="article-layout">
        {/* Desktop Sidebar */}
        <TableOfContents
          tocItems={tocItems}
          activeSection={activeSection}
          go={go}
          resolvedTheme={resolvedTheme}
        />

        {/* MAIN */}
        <main style={{ minWidth: 0 }}>
          {/* Mobile TOC */}
          <MobileTableOfContents
            tocItems={tocItems}
            activeSection={activeSection}
            go={go}
            resolvedTheme={resolvedTheme}
          />

          <article className="article-body">
            <p>
              Registering an account does not put anything on sale. Your
              product reaches shoppers only after you create a listing, which is
              the product page plus your own offer on it. This guide follows the
              screens in the order you will meet them, so you can work through
              it with your own product open.
            </p>

            {/* s2 — Before you list */}
            <div id="s2">
              <SectionQA
                title="What Do You Need Before You List a Product?"
                paragraph1={
                  <>
                    Finish <strong>Amazon seller registration</strong> first,
                    because you cannot list from an account that is not active.
                    Our guide to the{" "}
                    <Link
                      href="/resources/expert-blog/cost-to-start-selling-on-amazon-india-2026"
                      className={A}
                    >
                      cost to start selling on Amazon India
                    </Link>{" "}
                    shows what you pay at this stage.
                  </>
                }
                paragraph2="Then gather the details that Amazon’s listing page asks for."
                resolvedTheme={resolvedTheme}
              />
              <ul className="theme-list" style={{ marginTop: -14 }}>
                <li>
                  <strong>Basics:</strong> category, brand name and a clear
                  product name.
                </li>
                <li>
                  <strong>Details:</strong> features, size, material and other
                  specifications.
                </li>
                <li>
                  <strong>Product ID:</strong> a UPC or EAN barcode, or an
                  approved GTIN exemption.
                </li>
                <li>
                  <strong>Images:</strong>{" "}
                  photos that meet Amazon&rsquo;s image rules, covered below.
                </li>
                <li>
                  <strong>Pricing:</strong> your MRP (Maximum Retail Price),
                  selling price and stock quantity.
                </li>
              </ul>

              <p>
                Do your <strong>Amazon product research</strong> before you
                start. Search Amazon.in to see whether a page for your product
                already exists, and study a competing item by its ASIN with the
                free{" "}
                <Link
                  href="/free-tools/free-amazon-product-analyzer"
                  className={A}
                >
                  Amazon product analyzer
                </Link>
                .
              </p>

              <div className="chart">
                {searchBars.map((bar) => (
                  <div className="bar-row" key={bar.label}>
                    <div className="bar-label">{bar.label}</div>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{ width: `${bar.width}%` }}
                      />
                    </div>
                    <div className="bar-value">{bar.value}</div>
                  </div>
                ))}
              </div>
              <p className="chart-caption">
                Average monthly searches in India. Source: Insydz keyword
                research, 2026. Our sheet has no entry for the listing phrase
                itself, so these are the closest related searches.
              </p>
            </div>

            {/* s3 — Steps */}
            <div id="s3">
              <SectionQA
                title="How Do You List a New Product on Amazon India, Step by Step?"
                paragraph1={
                  <>
                    Amazon India describes{" "}
                    <a
                      href="https://sell.amazon.in/sell-online/list-your-products"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={A}
                    >
                      two ways to list
                    </a>
                    . You can match your product to an existing page, or you can
                    create a new listing for something that is not yet on
                    Amazon.in. The five steps below cover both.
                  </>
                }
                resolvedTheme={resolvedTheme}
              />

              <div className="nc-fix">
                <NumberedCards
                  items={steps}
                  numberColor={THEME.accentText}
                  backgroundColor={THEME.soft}
                  borderColor={THEME.border}
                  variant="number"
                />
              </div>

              <InfoBanner
                accentColor="#16A34A"
                backgroundColor="#F0FDF4"
                title="Menu Names Can Change"
                content="Amazon has labelled this menu differently over time, such as Inventory then Add a Product, or Catalog then Add Products on other marketplaces. If your screen differs, look for the Add a Product search box."
              />

              <p>
                Selling many products? Amazon also offers bulk upload on
                desktop, with templates for new and existing ASINs. Every new
                page gets an ASIN (Amazon Standard Identification Number), which
                our{" "}
                <Link
                  href="/resources/expert-blog/what-is-an-asin-on-amazon"
                  className={A}
                >
                  ASIN guide
                </Link>{" "}
                explains.
              </p>
            </div>

            {/* s4 — Barcode, GTIN exemption, category approval */}
            <div id="s4">
              <SectionQA
                title="Do You Need a Barcode, GTIN Exemption or Category Approval?"
                paragraph1={
                  <>
                    A product that is not yet on Amazon needs a product ID, such
                    as a UPC, EAN or ISBN. Amazon India&rsquo;s{" "}
                    <a
                      href="https://sell.amazon.in/seller-blog/how-to-get-a-product-id-for-selling-on-amazon"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={A}
                    >
                      seller blog on product IDs
                    </a>{" "}
                    names GS1 India as the issuer Amazon accepts, and warns that
                    barcodes bought from resellers often lead to rejection. It
                    also says Amazon checks IDs against the GS1 database, so a
                    mismatch can suppress a listing even after it first goes
                    live.
                  </>
                }
                resolvedTheme={resolvedTheme}
              />

              <DataTable columns={idColumns} rows={idRows} />
              <p className="table-note">
                Requirements differ by category. Confirm the exact documents in
                Seller Central.
              </p>

              <p>
                Amazon calls restricted areas gated categories, and its
                indicative list includes baby products, food and grocery, health
                and medicine, pet products, toys and silver jewellery. Check your
                category before you order stock, because Amazon asks for the
                extra documents during listing.
              </p>
            </div>

            {/* s5 — Fulfilment */}
            <div id="s5">
              <SectionQA
                title="How Will You Fulfil Orders, and What Will It Cost?"
                paragraph1={
                  <>
                    At the offer stage you choose who stores and delivers the
                    product. Amazon India&rsquo;s{" "}
                    <a
                      href="https://sell.amazon.in/beginners-guide"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={A}
                    >
                      beginner guide
                    </a>{" "}
                    lists three options.
                  </>
                }
                resolvedTheme={resolvedTheme}
              />

              <InsightCards
                columns={3}
                marginBottom={24}
                cards={[
                  {
                    icon: <span style={iconStyle}>FBA</span>,
                    iconBg: "#FEF9C3",
                    iconColor: "#A16207",
                    title: "Fulfilled by Amazon",
                    borderColor: THEME.border,
                    minHeight: 200,
                    description:
                      "Amazon stores, packs and ships the order and handles customer queries. You pay storage, pick and pack fees.",
                  },
                  {
                    icon: <span style={iconStyle}>ES</span>,
                    iconBg: "#F0FDF4",
                    iconColor: "#16A34A",
                    title: "Easy Ship",
                    borderColor: THEME.border,
                    minHeight: 200,
                    description:
                      "Amazon collects the packed product from your location and delivers it. You pack the order, and there is no storage cost.",
                  },
                  {
                    icon: <span style={iconStyle}>SS</span>,
                    iconBg: "#F1F5F9",
                    iconColor: "#334155",
                    title: "Self Ship",
                    borderColor: THEME.border,
                    minHeight: 200,
                    description:
                      "You store, pack and deliver with a courier or your own staff. You pay Amazon only the closing and referral fees.",
                  },
                ]}
              />

              <p>
                Sellers with their own warehouse space can also look at{" "}
                <a
                  href="https://www.aboutamazon.in/md/news/small-business/simplifying-online-selling-with-innovation-in-fulfilment-channels"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={A}
                >
                  <strong>Amazon Seller Flex</strong>
                </a>
                , which lets you stock inventory on your own premises while
                Amazon delivers the orders. <strong>Amazon FBA India</strong>{" "}
                suits sellers who want Amazon to store the stock too.
              </p>

              <p>
                Fees depend on category and change from time to time, so check
                the current <strong>Amazon seller charges</strong> before you set
                your price. The beginner guide says referral fees start from 2%
                and vary by category, and the free{" "}
                <Link
                  href="/free-tools/free-competitor-price-checker"
                  className={A}
                >
                  competitor price checker
                </Link>{" "}
                shows what rival sellers charge for the same product.
              </p>
            </div>

            {/* s6 — Listing quality */}
            <div id="s6">
              <SectionQA
                title="How Do You Make a New Listing Easy to Find?"
                paragraph1={
                  <>
                    Shoppers find products through Amazon search, so the way you
                    write the listing matters as much as the details. This is
                    the practical side of <strong>Amazon SEO</strong>, also
                    called <strong>Amazon product listing SEO</strong>.
                    Amazon&rsquo;s{" "}
                    <a
                      href="https://www.aboutamazon.in/news/small-business/how-to-start-selling-on-amazon"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={A}
                    >
                      own selling guide
                    </a>{" "}
                    sets clear limits for the title and images.
                  </>
                }
                resolvedTheme={resolvedTheme}
              />
              <ul className="theme-list" style={{ marginTop: -14 }}>
                <li>
                  <strong>Title:</strong> use up to 200 characters including
                  spaces, and avoid ALL CAPS, special characters and promotional
                  words such as Best or Cheapest.
                </li>
                <li>
                  <strong>Main image:</strong> use a pure white background and
                  at least 1,000 pixels on the longest side, with 1,600
                  recommended. Add more images that show other angles and what
                  the buyer will receive.
                </li>
                <li>
                  <strong>Bullets and description:</strong> answer the questions
                  a buyer would ask, such as size, material and what is in the
                  box.
                </li>
                <li>
                  <strong>Search phrases:</strong> choose them with a keyword
                  tool first. Our guides to the{" "}
                  <Link
                    href="/resources/expert-blog/best-amazon-keyword-research-tool-india"
                    className={A}
                  >
                    best Amazon keyword research tool in India
                  </Link>{" "}
                  and to{" "}
                  <Link
                    href="/resources/expert-blog/find-competitor-keywords-amazon-india"
                    className={A}
                  >
                    finding competitor keywords
                  </Link>{" "}
                  show how.
                </li>
              </ul>
            </div>

            {/* s7 — Rejected or suppressed */}
            <div id="s7">
              <SectionQA
                title="Why Do New Listings Get Rejected or Suppressed?"
                paragraph1={
                  <>
                    Most problems trace back to four causes covered above: a
                    product ID that does not match the GS1 record, a duplicate
                    page, a main image that breaks the image rules, or missing
                    category documents. Check each one before you save. After
                    the listing goes live, add your ASIN to the{" "}
                    <Link href="/seller-dashboard" className={A}>
                      Insydz seller dashboard
                    </Link>{" "}
                    to keep an eye on it.
                  </>
                }
                resolvedTheme={resolvedTheme}
              />

              <InfoBanner
                accentColor={THEME.accentText}
                backgroundColor={THEME.soft}
                title="How This Guide Was Compiled"
                content={
                  <ul className="theme-list" style={{ margin: 0 }}>
                    <li>
                      Steps, image rules and fulfilment options follow Amazon
                      India&rsquo;s seller pages and guides on Amazon.in.
                    </li>
                    <li>
                      The GTIN exemption and Brand Registry link comes from an
                      Amazon India seller blog dated August 2025. Eligibility
                      can differ by category, so confirm it in Seller Central.
                    </li>
                    <li>
                      Fees, menus and category lists change often. Confirm each
                      step on your own account.
                    </li>
                    <li>
                      Seller Flex is reported by third party guides to be
                      offered by invitation, so check your eligibility with
                      Amazon.
                    </li>
                    <li>Last reviewed on December 18, 2026.</li>
                  </ul>
                }
              />
            </div>

            {/* s8 — FAQ */}
            <div id="s8">
              <SectionQA
                title="Frequently Asked Questions"
                resolvedTheme={resolvedTheme}
              />
              <FAQ faqs={faqs} accentColor={THEME.accentText} />
            </div>

            <p style={{ marginTop: 28 }}>
              Ready to launch? Add your first ASIN in the{" "}
              <Link href="/seller-dashboard" className={A}>
                Insydz seller dashboard
              </Link>{" "}
              to follow it, or explore the{" "}
              <Link href="/solutions/amazon-sellers" className={A}>
                Insydz tools for Amazon India sellers
              </Link>
              .
            </p>
          </article>
        </main>
      </div>

      {/* Bottom Final CTA */}
      <FinalCTA
        title="Follow Your First Listing"
        description="Start free and compare price, rank and review data on Amazon and Flipkart from one dashboard, with no card required."
        primaryButtonText="Start Free on Insydz →"
        primaryButtonHref="/login"
        primaryColor={THEME.ctaFrom}
        secondaryColor={THEME.ctaTo}
      />
    </div>
  );
}
