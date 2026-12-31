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
import Breadcrumb from "../components/Breadcrumb";
import BlogImageSection from "../components/BlogImageSection";
import TableOfContents from "../components/TableOfContents";
import MobileTableOfContents from "../components/MobileTableOfContents";

// ── THEME ──────────────────────────────────────────────────────────────────────
// Change the colors for this whole blog here. Purple, sampled from the blog
// cover and banner images.
const THEME = {
  accent: "#9510ED", // main color (hero title highlight, buttons, borders)
  bright: "#A63CF5", // bright purple (progress bar, chart bars)
  accentText: "#6906B9", // darker purple for text, links and number badges (readable on white)
  accentOnDark: "#C084FC", // accent used for text/links in dark mode
  soft: "#F7EBFD", // light background for boxes and hero
  softDark: "rgba(149,16,237,0.14)", // soft background in dark mode
  border: "#E4C6FA", // card borders
  dark: "#230446", // dark box and hero (dark mode) background
  ctaFrom: "#5A07A3", // FinalCTA gradient start
  ctaTo: "#9510ED", // FinalCTA gradient end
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
const IMG = "/images/blogs/44-amazon-fba-calculator-india";

// Sub-headings inside a section (SectionQA only renders the H2)
const h3Class = "text-gray-900 dark:text-gray-50";
const h3Style: CSSProperties = {
  fontSize: 19,
  fontWeight: 800,
  lineHeight: 1.3,
  margin: "28px 0 12px",
};

// ── TOC Items ──────────────────────────────────────────────────────────────────
const tocItems = [
  { id: "s1", label: "Key Takeaways" },
  { id: "s2", label: "FBA Calculator" },
  { id: "s3", label: "How to Use It" },
  { id: "s4", label: "FBA Fees" },
  { id: "s5", label: "Easy Ship Charges" },
  { id: "s6", label: "Easy Ship vs FBA" },
  { id: "s7", label: "Reduce Your Fees" },
  { id: "s8", label: "Frequently Asked Questions" },
];

// ── Key Takeaways ──────────────────────────────────────────────────────────────
const keyTakeaways = [
  "Your real margin is the price minus Amazon fees, 18% GST and your own costs.",
  "FBA adds pick and pack, storage and removal charges to the usual selling fees.",
  "Easy Ship lets you keep stock while Amazon delivers it.",
  "Closing fees went up on September 7, 2026, so older calculations may be wrong.",
  "Run every SKU through the calculator, add your own costs and compare channels before setting a price.",
];

// ── Fee Table (s2) ─────────────────────────────────────────────────────────────
const feeColumns: TableColumn[] = [
  { key: "fee", label: "FEE" },
  { key: "covers", label: "WHAT IT COVERS" },
  { key: "applies", label: "WHEN IT APPLIES" },
];

const feeRows: TableRow[] = [
  {
    fee: { value: "Referral fee", className: "font-semibold" },
    covers: "A percentage set by category and price band",
    applies: "Every sale, starting at 0%",
  },
  {
    fee: { value: "Closing fee", className: "font-semibold" },
    covers: "A fixed amount per item",
    applies: "Every sale",
  },
  {
    fee: { value: "Weight handling fee", className: "font-semibold" },
    covers: "Delivery, based on weight and distance",
    applies: "FBA and Easy Ship",
  },
  {
    fee: { value: "Pick and pack, storage", className: "font-semibold" },
    covers: "Warehouse work and space",
    applies: "FBA",
  },
  {
    fee: { value: "GST at 18%", className: "font-semibold" },
    covers: "Tax on Amazon’s fees",
    applies: "All fees above",
  },
];

// ── Steps (s3) ─────────────────────────────────────────────────────────────────
const steps = [
  {
    title: "Find the product",
    description:
      "Open the calculator and search for a matching product, or enter the details yourself.",
  },
  {
    title: "Enter price and size",
    description:
      "Add the selling price, category, packed weight and length, width and height.",
  },
  {
    title: "Choose fulfilment",
    description: "Compare FBA with Easy Ship or Self Ship using the same price.",
  },
  {
    title: "Add your own costs",
    description:
      "Include product cost, packaging, inbound freight, ads and expected returns.",
  },
  {
    title: "Read the margin",
    description: "Subtract every cost and GST from the price.",
  },
];

// ── FBA Charges Table (s4) ─────────────────────────────────────────────────────
const fbaColumns: TableColumn[] = [
  { key: "charge", label: "FBA CHARGE" },
  { key: "rate", label: "PUBLISHED RATE, BEFORE GST" },
];

const fbaRows: TableRow[] = [
  {
    charge: {
      value: "Pick and pack, standard item up to 1 kg",
      className: "font-semibold",
    },
    rate: "₹17 per unit",
  },
  {
    charge: {
      value: "Each additional kg, up to 5 kg",
      className: "font-semibold",
    },
    rate: "₹5",
  },
  {
    charge: {
      value: "Pick and pack, heavy and bulky",
      className: "font-semibold",
    },
    rate: "₹26 per unit",
  },
  {
    charge: { value: "Storage", className: "font-semibold" },
    rate: "₹50 per cubic foot per month",
  },
  {
    charge: { value: "Removal, standard item", className: "font-semibold" },
    rate: "₹10 standard, ₹30 expedited",
  },
  {
    charge: { value: "Removal, heavy and bulky", className: "font-semibold" },
    rate: "₹100 per unit",
  },
];

// ── Easy Ship Examples Table (s5) ──────────────────────────────────────────────
const easyShipColumns: TableColumn[] = [
  { key: "example", label: "AMAZON’S EXAMPLE" },
  { key: "fee", label: "FEE BEFORE GST" },
];

const easyShipRows: TableRow[] = [
  {
    example: {
      value: "Weight handling, 350 g headphone",
      className: "font-semibold",
    },
    fee: "₹55",
  },
  {
    example: {
      value: "Weight handling, 3.5 kg electronic item",
      className: "font-semibold",
    },
    fee: "₹180",
  },
  {
    example: {
      value: "Closing fee, sandals at ₹299",
      className: "font-semibold",
    },
    fee: "₹2",
  },
  {
    example: {
      value: "Closing fee, sandals at ₹450",
      className: "font-semibold",
    },
    fee: "₹23",
  },
];

// ── Channel Comparison Table (s6) ──────────────────────────────────────────────
const compareColumns: TableColumn[] = [
  { key: "point", label: "POINT" },
  { key: "fba", label: "FBA" },
  { key: "easyShip", label: "EASY SHIP" },
  { key: "selfShip", label: "SELF SHIP" },
];

const compareRows: TableRow[] = [
  {
    point: { value: "Storage", className: "font-semibold" },
    fba: "Amazon",
    easyShip: "You",
    selfShip: "You",
  },
  {
    point: { value: "Packing", className: "font-semibold" },
    fba: "Amazon",
    easyShip: "You",
    selfShip: "You",
  },
  {
    point: { value: "Delivery", className: "font-semibold" },
    fba: "Amazon",
    easyShip: "Amazon",
    selfShip: "Your courier",
  },
  {
    point: { value: "Amazon shipping fee", className: "font-semibold" },
    fba: "Yes",
    easyShip: "Yes",
    selfShip: "No",
  },
  {
    point: {
      value: "Storage and pick and pack fee",
      className: "font-semibold",
    },
    fba: "Yes",
    easyShip: "No",
    selfShip: "No",
  },
  {
    point: { value: "Often suits", className: "font-semibold" },
    fba: "Fast moving stock",
    easyShip: "Sellers with own space",
    selfShip: "Sellers with cheap local courier",
  },
];

// ── Fee Reduction Checks (s7) ──────────────────────────────────────────────────
const reduceItems = [
  {
    title: "Shrink the packaging",
    description:
      "A smaller box can lower volumetric weight, weight handling and storage.",
  },
  {
    title: "Send stock in smaller batches",
    description:
      "Match inbound quantity to sales so that slow units do not collect storage charges.",
  },
  {
    title: "Check price bands",
    description:
      "A price just above ₹500 or ₹1,000 can change the closing or referral fee.",
  },
  {
    title: "Claim GST credit",
    description: (
      <>
        Registered sellers can usually claim input tax credit on fees, subject
        to{" "}
        <a
          href="https://cbic-gst.gov.in/"
          target="_blank"
          rel="noopener noreferrer"
          className={A}
        >
          GST rules
        </a>
        .
      </>
    ),
  },
  {
    title: "Review every SKU",
    description:
      "Move a product to another channel when the numbers no longer work.",
  },
];

// ── FAQs (s8) ──────────────────────────────────────────────────────────────────
const faqs = [
  {
    q: "What are Amazon FBA fees?",
    a: "Amazon FBA fees are the charges for using Fulfilment by Amazon, where Amazon stores, packs and delivers your stock. They include pick and pack, weight handling, storage and removal charges. Referral and closing fees apply on top, and Amazon adds 18% GST to these fees.",
  },
  {
    q: "What is Amazon Easy Ship?",
    a: "Amazon Easy Ship is a delivery service for Amazon.in sellers. You store and pack products at your own premises, and Amazon Logistics collects the order and delivers it to the buyer. It suits sellers who already have storage space and want Amazon to manage the last mile.",
  },
  {
    q: "Is the Amazon revenue calculator free to use?",
    a: "Amazon provides its revenue calculator through Seller Central as an estimating tool for sellers. Enter the category, price, weight, dimensions and fulfilment method to compare expected proceeds. Treat the result as an estimate, since actual charges depend on final measured weight, size and services used.",
  },
  {
    q: "Is Easy Ship cheaper than FBA?",
    a: "It depends on the product. Easy Ship has no Amazon storage or pick and pack fee, but you pay for your own space, staff and packaging. FBA can suit fast moving stock. Compare both in the calculator for every SKU before you decide which channel to use.",
  },
  {
    q: "How are Amazon Easy Ship charges calculated?",
    a: "Easy Ship charges depend on the chargeable weight of the parcel, using the higher of actual and volumetric weight. A closing fee based on the price band and any referral fee for the category are also deducted. Amazon then adds 18% GST to the fees charged.",
  },
];

export default function AmazonFbaCalculatorIndiaContent() {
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
          { label: "Amazon FBA Calculator India" },
        ]}
      />

      {/* HERO SECTION */}
      <HeroSection
        resolvedTheme={resolvedTheme}
        badgeText="Seller Tools & Strategy · Fee Guide · India"
        title={
          <>
            Amazon FBA Calculator India: Fees,{" "}
            <span style={{ color: THEME.accent }}>
              Easy Ship Charges and Real Profit
            </span>
          </>
        }
        description={
          <>
            Know what Amazon will deduct before you set a price. This guide
            covers FBA fees, Easy Ship charges and a simple way to check profit
            for every product.
          </>
        }
        authorName="Vikrant Singh"
        authorUrl="/author/vikrant-singh"
        publishDate="December 31, 2026"
        readTime="6 min read"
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
              The Amazon FBA calculator is a tool that estimates fees and
              proceeds from your price, category, weight, size and fulfilment
              method. Under FBA, expect referral, closing and weight handling
              fees, ₹17 pick and pack for a standard item up to 1 kg, ₹50 per
              cubic foot monthly storage and 18% GST.
            </>
          }
        />

        {/* Fee Breakdown Banner (image_1) */}
        <BlogImageSection
          imageSrc={`${IMG}/44_blog_image_1.webp`}
          altText="Amazon FBA Calculator India guide showing the fee breakdown: referral and closing fees, weight handling, Rs 17 pick and pack, Rs 50 per cubic foot storage and 18% GST"
          caption="The fees an Amazon India seller pays under FBA."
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
              A product can sell every day and still earn very little. Fees,
              shipping and GST leave your payout before money reaches you.
            </p>
            <p>
              This guide explains the Amazon FBA calculator India sellers use,
              the charges behind it and how Easy Ship compares.
            </p>

            {/* s2 — What is the calculator */}
            <div id="s2">
              <SectionQA
                title="What Is the Amazon FBA Calculator in India?"
                paragraph1={
                  <>
                    It is Amazon&rsquo;s{" "}
                    <a
                      href="https://sellercentral.amazon.in/fba/profitabilitycalculator/index?lang=en_IN"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={A}
                    >
                      revenue calculator
                    </a>
                    , which estimates your fees and proceeds before you list or
                    restock a product. Sellers also call it an Amazon FBA fee
                    calculator, an Amazon FBA fees calculator India tool or an
                    Amazon FBA profit calculator.
                  </>
                }
                paragraph2="As an Amazon fee calculator or Amazon seller fees calculator, it covers the selling charges. An Amazon fee calculator India sellers can trust must include these cost lines."
                resolvedTheme={resolvedTheme}
              />

              <DataTable columns={feeColumns} rows={feeRows} />

              <div style={{ margin: "0 -16px 28px" }}>
                <BlogImageSection
                  imageSrc={`${IMG}/44_blog_image_2.webp`}
                  altText="Flow chart showing how Amazon India fees, shipping charges, GST and seller costs reduce the selling price to profit per order"
                  caption="How a selling price becomes profit on Amazon India"
                />
              </div>

              <p>
                Current category rates are listed on Amazon&rsquo;s{" "}
                <a
                  href="https://sell.amazon.in/fees-and-pricing"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={A}
                >
                  fees and pricing page
                </a>
                . Many categories carry no referral fee up to ₹1,000, as our{" "}
                <Link
                  href="/resources/expert-blog/amazon-zero-referral-fee"
                  className={A}
                >
                  zero referral fee guide
                </Link>{" "}
                explains.
              </p>
            </div>

            {/* s3 — How to use it */}
            <div id="s3">
              <SectionQA
                title="How to Use Amazon FBA Calculator for Profit Checks"
                paragraph1="Keep your category, packed size, weight and landed cost ready."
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

              <p>
                An Amazon seller fees calculator India merchants use should end
                with profit, not only fees. Treat an Amazon FBA revenue
                calculator India estimate as a guide, and budget for{" "}
                <Link
                  href="/resources/expert-blog/cost-to-start-selling-on-amazon-india-2026"
                  className={A}
                >
                  startup and hidden selling costs
                </Link>{" "}
                as well.
              </p>
            </div>

            {/* s4 — FBA fees */}
            <div id="s4">
              <SectionQA
                title="What Are Amazon FBA Fees?"
                paragraph1={
                  <>
                    <a
                      href="https://sell.amazon.in/shipping-and-fulfillment/fulfillment-by-amazon"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={A}
                    >
                      Fulfilment by Amazon
                    </a>{" "}
                    means Amazon stores your stock, packs each order and
                    delivers it. Amazon India FBA charges therefore include
                    warehouse costs. These Amazon FBA charges sit on top of the
                    usual selling fees.
                  </>
                }
                resolvedTheme={resolvedTheme}
              />

              <DataTable columns={fbaColumns} rows={fbaRows} />

              <h3 className={h3Class} style={h3Style}>
                How to Calculate Amazon FBA Fees
              </h3>
              <p>
                Add the referral fee, closing fee, weight handling fee, pick and
                pack fee and storage. Then add 18% GST on the total.
              </p>
              <p>
                The Amazon FBA weight handling fee uses the higher of actual and
                volumetric weight. Volumetric weight in kg is length x width x
                height in cm, divided by 5,000.
              </p>

              <div style={{ margin: "0 -16px 28px" }}>
                <BlogImageSection
                  imageSrc={`${IMG}/44_blog_image_3.webp`}
                  altText="Box measuring 30 x 20 x 10 cm with actual weight of 700 g and volumetric weight of 1.2 kg for Amazon shipping"
                  caption="Amazon charges on the higher of actual and volumetric weight"
                />
              </div>

              <InfoBanner
                accentColor={THEME.accentText}
                backgroundColor={THEME.soft}
                title="Worked example: one box, two costs"
                content="A 30 x 20 x 10 cm box has a volumetric weight of 1.2 kg, even if it actually weighs 700 g. It also occupies about 0.21 cubic feet, so Amazon FBA storage fees come to roughly ₹10.60 per unit per month before GST."
              />

              <p>
                In Amazon&rsquo;s own example, a 700 g book sent regionally from
                Delhi to Chandigarh has a ₹54 weight handling fee. The Amazon FBA
                pick and pack fee of ₹17 takes these two lines to ₹71, or ₹83.78
                with GST.
              </p>
              <p>Other charges are extra.</p>

              <InfoBanner
                accentColor="#D97706"
                backgroundColor="#FFFBEB"
                title="Closing fee change"
                content="From September 7, 2026, closing fees rose by ₹1 for items up to ₹500 and by ₹3 above that. This covers FBA and Easy Ship."
              />
            </div>

            {/* s5 — Easy Ship charges */}
            <div id="s5">
              <SectionQA
                title="Amazon Easy Ship Charges in India"
                resolvedTheme={resolvedTheme}
              />

              <h3 className={h3Class} style={h3Style}>
                What Is Amazon Easy Ship?
              </h3>
              <p>
                With{" "}
                <a
                  href="https://sell.amazon.in/shipping-and-fulfillment/easy-ship"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={A}
                >
                  Amazon Easy Ship
                </a>
                , you keep and pack the stock while Amazon Logistics picks it up
                and delivers it. Amazon says it reaches over 99% of serviceable
                pincodes.
              </p>
              <p>
                Amazon Easy Ship charges are mainly the weight handling fee,
                deducted along with the closing fee and any referral fee.
                Amazon&rsquo;s published examples show how Amazon Easy Ship fees
                change with weight and price.
              </p>

              <DataTable columns={easyShipColumns} rows={easyShipRows} />

              <p>
                For an illustration, take a 350 g product priced at ₹450 in a 0%
                referral category, using the two matching example rates above.
              </p>

              <div style={{ margin: "0 -16px 28px" }}>
                <BlogImageSection
                  imageSrc={`${IMG}/44_blog_image_4.webp`}
                  altText="Donut chart of Amazon Easy Ship charges on a Rs 450 sale: Rs 55 weight handling, Rs 23 closing fee, Rs 14.04 GST and Rs 357.96 left"
                  caption="Illustrative Amazon Easy Ship deductions on a Rs 450 sale"
                />
              </div>

              <p>
                Total deductions are ₹92.04, leaving ₹357.96 before product
                cost, packaging, ads and returns.
              </p>
              <p>
                Amazon easy shipping charges differ by category, price and
                parcel. Use the calculator as your Amazon Easy Ship calculator
                by selecting Easy Ship as the fulfilment method.
              </p>
              <p>
                It also works as an Amazon Easy Ship fee calculator. For the
                latest Amazon Easy Ship charges India sellers should check the{" "}
                <a
                  href="https://sell.amazon.in/fees-and-pricing"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={A}
                >
                  official rate tables
                </a>
                .
              </p>
            </div>

            {/* s6 — Easy Ship vs FBA vs Self Ship */}
            <div id="s6">
              <SectionQA
                title="Amazon Easy Ship vs FBA vs Self Ship"
                resolvedTheme={resolvedTheme}
              />

              <div style={{ margin: "0 -16px 28px" }}>
                <BlogImageSection
                  imageSrc={`${IMG}/44_blog_image_5.webp`}
                  altText="Comparison of FBA, Easy Ship and Self Ship showing who handles storage, packing and delivery in India"
                  caption="FBA vs Easy Ship vs Self Ship responsibilities"
                />
              </div>

              <DataTable columns={compareColumns} rows={compareRows} />

              <p>
                The Easy Ship vs FBA decision is about total cost per order.
                Amazon Easy Ship vs FBA comparisons should include your rent,
                staff and packaging, which the fee table does not show.
              </p>
              <p>
                In the Amazon Easy Ship vs Self Ship choice, compare
                Amazon&rsquo;s weight handling fee with your courier quote.
                Amazon shipping charges for sellers in India also depend on the
                delivery distance for some channels.
              </p>
            </div>

            {/* s7 — Reduce fees */}
            <div id="s7">
              <SectionQA
                title="How to Reduce Amazon FBA Fees"
                resolvedTheme={resolvedTheme}
              />

              <div className="nc-fix">
                <NumberedCards
                  items={reduceItems}
                  numberColor={THEME.accentText}
                  backgroundColor={THEME.soft}
                  borderColor={THEME.border}
                  variant="icon"
                />
              </div>

              <p>
                Price affects margin too. Check rival prices with our{" "}
                <Link
                  href="/free-tools/free-competitor-price-checker"
                  className={A}
                >
                  free competitor price checker
                </Link>{" "}
                or explore the{" "}
                <Link href="/features/price-optimization-feature" className={A}>
                  price optimisation feature
                </Link>
                .
              </p>
              <p>
                Read the{" "}
                <Link
                  href="/resources/expert-blog/how-to-sell-on-amazon-india-fba-beginners-2026"
                  className={A}
                >
                  FBA tutorial for beginners
                </Link>{" "}
                and{" "}
                <Link
                  href="/resources/expert-blog/how-to-list-a-new-product-on-amazon-india"
                  className={A}
                >
                  product listing guide
                </Link>
                .
              </p>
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
              Sources: Amazon.in{" "}
              <a
                href="https://sell.amazon.in/fees-and-pricing"
                target="_blank"
                rel="noopener noreferrer"
                className={A}
              >
                Fees and Pricing
              </a>
              ,{" "}
              <a
                href="https://sell.amazon.in/shipping-and-fulfillment/fulfillment-by-amazon"
                target="_blank"
                rel="noopener noreferrer"
                className={A}
              >
                Fulfilment by Amazon
              </a>{" "}
              and{" "}
              <a
                href="https://sell.amazon.in/shipping-and-fulfillment/easy-ship"
                target="_blank"
                rel="noopener noreferrer"
                className={A}
              >
                Easy Ship
              </a>{" "}
              pages, checked December 29, 2026. Fees change, so confirm current
              rates in Seller Central before pricing.
            </p>
          </article>
        </main>
      </div>

      {/* Bottom Final CTA */}
      <FinalCTA
        title="Price Every Product With Confidence"
        description="Insydz helps Amazon India and Flipkart sellers track competitor prices and make pricing decisions from marketplace data."
        primaryButtonText="Start Free on Insydz →"
        primaryButtonHref="/login"
        primaryColor={THEME.ctaFrom}
        secondaryColor={THEME.ctaTo}
      />
    </div>
  );
}
