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
// Change the colors for this whole blog here. Blue is this blog's slot in the
// yellow, red, green, purple, blue colour rotation. Colours are taken from the
// blog cover image.
const THEME = {
  accent: "#0252E3", // main color (buttons, highlights, links, progress bar)
  highlight: "#0B73F3", // brighter blue for the hero title highlight
  accentOnDark: "#5BA3FF", // accent used for text/links in dark mode
  soft: "#E9F3FE", // light background for boxes
  softDark: "rgba(11,115,243,0.15)", // soft background in dark mode
  border: "#BBD7FA", // card borders
  dark: "#0B2751", // dark box and hero (dark mode) background
  ctaFrom: "#0A4FC4", // FinalCTA gradient start
  ctaTo: "#0B73F3", // FinalCTA gradient end
};

// CSS variables so links, code chips, TOC and progress bar follow THEME too
const themeVars = {
  "--t-accent": THEME.accent,
  "--t-accent-dark": THEME.accentOnDark,
  "--t-soft": THEME.soft,
  "--t-soft-dark": THEME.softDark,
  "--t-border": THEME.border,
} as CSSProperties;

const A = "theme-link";

// ── TOC Items ──────────────────────────────────────────────────────────────────
const tocItems = [
  { id: "s1", label: "Key Takeaways" },
  { id: "s2", label: "What Is an Amazon Seller ID?" },
  { id: "s3", label: "When Will You Need Your Seller ID?" },
  { id: "s4", label: "How to Find Your Own Seller ID" },
  { id: "s5", label: "How to Find Another Seller’s ID" },
  { id: "s6", label: "Seller ID, ASIN, SKU and GSTIN" },
  { id: "s7", label: "How to Verify a Seller on Amazon" },
  { id: "s8", label: "Is It Safe to Share Your Seller ID?" },
  { id: "s9", label: "Frequently Asked Questions" },
];

// ── Key Takeaways ──────────────────────────────────────────────────────────────
const keyTakeaways = [
  "An Amazon seller ID, also called a Merchant Token, is the unique code that identifies your seller account. Amazon creates it when you finish registration.",
  "To find your own, open Seller Central, go to Settings, then Account Info, and select Merchant Token under Business Information.",
  "To find another seller’s ID, click Sold by on a product page and read the code after seller= in the address.",
  "A seller ID points to a shop, an ASIN to a product, a SKU to your own stock item and a GSTIN to your GST registration.",
  "The ID is not a password, so it is generally safe to share with trusted tools. Never share your login or one time codes.",
];

// ── Search interest chart (s2) ─────────────────────────────────────────────────
const searchBars = [
  { label: "Amazon Seller Central India", value: "6,600", width: 100 },
  { label: "Amazon seller registration", value: "4,400", width: 67 },
  { label: "Amazon seller ID", value: "210", width: 4 },
  { label: "How to verify seller on Amazon", value: "170", width: 3 },
  { label: "Amazon seller partner", value: "140", width: 2 },
];

// ── Steps (s4) ─────────────────────────────────────────────────────────────────
const steps = [
  {
    title: "Sign in to Seller Central",
    description:
      "Sign in with the seller account you want to check, on the marketplace where you sell.",
  },
  {
    title: "Open Account Info",
    description:
      "Open the Settings menu at the top right and choose Account Info.",
  },
  {
    title: "Select Merchant Token",
    description: "In the Business Information section, select Merchant Token.",
  },
  {
    title: "Copy the code",
    description: "Copy the code shown on the page. That is your seller ID.",
  },
];

// ── Code Comparison Table (s6) ─────────────────────────────────────────────────
const pill =
  "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 font-bold";

const compareColumns: TableColumn[] = [
  { key: "code", label: "CODE" },
  { key: "identifies", label: "WHAT IT IDENTIFIES" },
  { key: "format", label: "TYPICAL FORMAT" },
  { key: "where", label: "WHERE YOU FIND IT" },
];

const compareRows: TableRow[] = [
  {
    code: { type: "chip", label: "Seller ID", className: pill },
    identifies: "Your seller account",
    format: "13 to 14 characters, often starting with A",
    where: "Account Info, or the seller= part of a profile address",
  },
  {
    code: { type: "chip", label: "ASIN", className: pill },
    identifies: "One product in Amazon’s catalogue",
    format: "10 characters",
    where: "Product details on the product page",
  },
  {
    code: { type: "chip", label: "SKU", className: pill },
    identifies: "An item in your own stock",
    format: "Set by you",
    where: "Your inventory sheet or listing",
  },
  {
    code: { type: "chip", label: "GSTIN", className: pill },
    identifies: "Your GST registration",
    format: "15 characters",
    where: "GST certificate and invoices",
  },
];

// ── FAQs (s9) ──────────────────────────────────────────────────────────────────
const faqs = [
  {
    q: "Is an Amazon seller ID the same as a Merchant Token?",
    a: "In most cases, yes. Amazon’s forum team describes the Merchant Token as a unique seller identifier sometimes referred to as a Seller ID. Sellers also call it a Merchant ID, so treat the three names as one code on your account.",
  },
  {
    q: "How long is an Amazon seller ID?",
    a: "Most seller IDs are 13 to 14 uppercase letters and numbers, and many start with the letter A. A product ASIN is shorter at 10 characters, so length is a quick way to tell the two apart. Confirm your own code in Account Info.",
  },
  {
    q: "Can I see another seller’s ID without Seller Central?",
    a: "Yes. Open any product page, click the seller name next to Sold by, and read the code after seller= in the address bar, which works for public seller profiles on Amazon.in. It shows the ID only, not private account details.",
  },
  {
    q: "Is it safe to share my Amazon seller ID?",
    a: "It is generally safe to share with trusted tools, because the ID is not a password and appears in public profile addresses. Never share your login details or one time codes. Before you connect any tool, read what access it asks for.",
  },
];

export default function WhatIsAnAmazonSellerIdContent() {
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

        .read-progress{position:fixed;top:64px;left:0;height:3px;background:var(--t-accent);z-index:200;transition:width .1s linear;border-radius:0 2px 2px 0}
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
        .theme-link{color:var(--t-accent);text-decoration:underline;text-underline-offset:3px;font-weight:600}
        .dark .theme-link{color:var(--t-accent-dark)}
        .article-body code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.88em;background:var(--t-soft);border:1px solid var(--t-border);color:var(--t-accent);padding:1px 6px;border-radius:6px}
        .dark .article-body code{background:var(--t-soft-dark);color:var(--t-accent-dark)}

        /* Bullet lists follow THEME */
        .article-body ul.theme-list{list-style:disc;margin:4px 0 20px;padding-left:22px}
        .article-body ul.theme-list li{margin-bottom:10px}
        .article-body ul.theme-list li:last-child{margin-bottom:0}
        .article-body ul.theme-list li::marker{color:var(--t-accent)}
        .dark .article-body ul.theme-list li::marker{color:var(--t-accent-dark)}

        /* Search interest chart (s2) */
        .chart{margin:8px 0 8px}
        .bar-row{display:flex;align-items:center;gap:12px;margin:12px 0}
        .bar-label{width:200px;flex-shrink:0;font-family:'Sora',sans-serif;font-size:13px;font-weight:600;color:#0A0F1A}
        .dark .bar-label{color:#f9fafb}
        .bar-track{flex:1;background:var(--t-soft);border:1px solid var(--t-border);border-radius:8px;overflow:hidden;height:26px}
        .dark .bar-track{background:var(--t-soft-dark);border-color:#1f2937}
        .bar-fill{height:100%;background:linear-gradient(90deg,var(--t-accent),#60A5FA);border-radius:8px}
        .bar-value{width:56px;text-align:right;font-family:'Sora',sans-serif;font-weight:800;font-size:14px;color:#0A0F1A}
        .dark .bar-value{color:#f9fafb}
        .article-body p.chart-caption{font-size:12px;line-height:1.6;color:#64748B;font-style:italic;margin:6px 0 20px}
        .dark .article-body p.chart-caption{color:#9CA3AF}
        @media(max-width:600px){.bar-label{width:120px;font-size:12px}}

        /* Table footnote (s6) */
        .article-body p.table-note{font-size:12px;line-height:1.6;color:#64748B;font-style:italic;margin:-18px 0 20px}
        .dark .article-body p.table-note{color:#9CA3AF}

        /* NumberedCards ships with 8-10px text on phones; keep steps readable */
        .nc-fix h3{font-size:clamp(14px,2vw,16px)!important}
        .nc-fix p{font-size:clamp(13px,1.6vw,14.5px)!important}
        .nc-fix div[style*="border-radius: 50%"]{font-size:14px!important;font-weight:700!important}

        /* TOC links follow THEME */
        .toc-link{display:block;font-size:13px;font-weight:500;color:#64748B;padding:8px 16px;border-radius:6px;cursor:pointer;border:none;background:none;text-align:left;width:100%;transition:all .15s ease;margin-bottom:4px;line-height:1.4;border-left:3px solid transparent;font-family:'Sora',sans-serif}
        @media(min-width:1024px){.toc-link{font-size:14px;padding:8px 18px}}
        .toc-link:hover{color:var(--t-accent);background:var(--t-soft);border-left-color:var(--t-accent)}
        .toc-link.active{color:var(--t-accent);background:var(--t-soft);border-left-color:var(--t-accent)}
        .dark .toc-link{color:#9CA3AF}
        .dark .toc-link:hover{background:var(--t-soft-dark);color:var(--t-accent-dark);border-left-color:var(--t-accent-dark)}
        .dark .toc-link.active{background:var(--t-soft-dark);color:var(--t-accent-dark);border-left-color:var(--t-accent-dark)}

        #s1,#s2,#s3,#s4,#s5,#s6,#s7,#s8,#s9{scroll-margin-top:120px}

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
          { label: "What Is an Amazon Seller ID" },
        ]}
      />

      {/* HERO SECTION */}
      <HeroSection
        resolvedTheme={resolvedTheme}
        badgeText="Seller Guide · Amazon India"
        title={
          <>
            <span style={{ color: THEME.highlight }}>
              What Is an Amazon Seller ID,
            </span>{" "}
            and Where Do You Find It?
          </>
        }
        description={
          <>
            A plain guide to the code behind every Amazon seller account, and
            the quickest ways to find yours or a competitor&rsquo;s.
          </>
        }
        authorName="Vikrant Singh"
        authorUrl="/author/vikrant-singh"
        publishDate="December 8, 2026"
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
          accentColor={THEME.accent}
          backgroundColor={THEME.soft}
          title="⚡ QUICK ANSWER"
          content={
            <>
              An <strong>Amazon seller ID</strong>, also called a Merchant
              Token, is the unique code Amazon gives every seller account. To
              find yours, open Seller Central, go to Settings, then Account
              Info, and select Merchant Token under Business Information. To
              find another seller&rsquo;s ID, click Sold by on any product page
              and read the code after seller= in the address.
            </>
          }
        />

        {/* Seller ID Overview Graphic (image_1) */}
        <BlogImageSection
          imageSrc="/images/blogs/42-what-is-an-amazon-seller-id/42_blog_image_1.webp"
          altText="Seller ID overview card showing an example Amazon seller ID, with account details, marketplace profile and Seller Central access"
          caption="Where the seller ID sits in your Amazon seller account."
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
              Every Amazon seller account has one unique ID. Sellers usually
              meet it for the first time when a software tool or Seller Support
              asks for it. This guide explains what it is, where to find it and
              how it differs from the other codes you handle.
            </p>

            {/* s2 — What is an Amazon seller ID */}
            <div id="s2">
              <SectionQA
                title="What Is an Amazon Seller ID?"
                paragraph1={
                  <>
                    Your seller ID identifies your account across the
                    marketplace. Amazon&rsquo;s own forum team says{" "}
                    <a
                      href="https://sellercentral-europe.amazon.com/seller-forums/discussions/t/82392cdf-6537-400d-a377-d2a5a45616d4"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={A}
                    >
                      your Merchant Token is a unique seller identifier
                      sometimes referred to as a Seller ID
                    </a>
                    . Sellers also call it a Merchant ID.
                  </>
                }
                paragraph2={
                  <>
                    Amazon&rsquo;s developer documents use another word. They
                    call sellers and vendors{" "}
                    <a
                      href="https://developer-docs.amazon.com/sp-api/docs/terminology"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={A}
                    >
                      selling partners
                    </a>
                    , and their API identifies an account with a sellerId.
                  </>
                }
                paragraph3={
                  <>
                    You never apply for the code separately. Amazon creates it
                    when you finish <strong>Amazon seller registration</strong>,
                    and our{" "}
                    <Link
                      href="/resources/expert-blog/cost-to-start-selling-on-amazon-india-2026"
                      className={A}
                    >
                      cost to start selling on Amazon India
                    </Link>{" "}
                    guide shows what else you pay once the account is live.
                  </>
                }
                resolvedTheme={resolvedTheme}
              />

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
                research, 2026. Few people search for the ID itself, so most
                arrive here from a task such as registering or connecting a
                tool.
              </p>
            </div>

            {/* s3 — When will you need it */}
            <div id="s3">
              <SectionQA
                title="When Will You Need Your Seller ID?"
                paragraph1="Most requests fall into three situations. Knowing them helps you find the code before someone asks for it."
                resolvedTheme={resolvedTheme}
              />
              <ul className="theme-list" style={{ marginTop: -14 }}>
                <li>
                  <strong>Connecting a tool.</strong> Software that works with
                  your account often asks for the Merchant Token to link it.
                </li>
                <li>
                  <strong>Seller Support cases.</strong> Amazon may ask you to
                  confirm the code when it reviews your account.
                </li>
                <li>
                  <strong>Competitor research.</strong> Rival seller IDs let you
                  tell similar shop names apart in your category.
                </li>
              </ul>
            </div>

            {/* s4 — Find your own seller ID */}
            <div id="s4">
              <SectionQA
                title="How Do You Find Your Own Seller ID in Seller Central?"
                paragraph1={
                  <>
                    You need to sign in to{" "}
                    <strong>Amazon Seller Central</strong> on the marketplace
                    where you sell, which is Amazon.in for Indian sellers. Then
                    follow these four steps.
                  </>
                }
                resolvedTheme={resolvedTheme}
              />

              <div className="nc-fix">
                <NumberedCards
                  items={steps}
                  numberColor={THEME.accent}
                  backgroundColor={THEME.soft}
                  borderColor={THEME.border}
                  variant="number"
                />
              </div>

              <p>
                These are the steps Amazon staff give on the Seller Forums,
                where they note that both Individual and Professional accounts
                can view the token. If you cannot see it, check that you are in
                the right marketplace and that your user permissions allow
                access to account information.
              </p>

              <InfoBanner
                accentColor="#D97706"
                backgroundColor="#FFFBEB"
                title="Menu Names Can Change"
                content="If your screen looks different, search Merchant Token in the Seller Central help pages before you contact Seller Support."
              />
            </div>

            {/* s5 — Find another seller's ID */}
            <div id="s5">
              <SectionQA
                title="How Do You Find Another Seller’s ID?"
                paragraph1="You can read any seller’s ID from a public product page, with no Seller Central login. Open the product, click the seller name next to Sold by, and look at the address of the profile page."
                paragraph2={
                  <>
                    The ID is the text after <code>seller=</code>. In{" "}
                    <code>amazon.in/sp?seller=A1B2C3D4E5F6G7</code>, for
                    example, the ID is A1B2C3D4E5F6G7. This example is
                    illustrative.
                  </>
                }
                paragraph3={
                  <>
                    Sellers use this to tell apart two shops with similar names,
                    and to see who holds the Buy Box (the featured Add to Cart
                    offer). Once you know the rival sellers, the{" "}
                    <Link
                      href="/free-tools/free-competitor-price-checker"
                      className={A}
                    >
                      Insydz competitor price checker
                    </Link>{" "}
                    can help you follow their prices.
                  </>
                }
                resolvedTheme={resolvedTheme}
              />
            </div>

            {/* s6 — Seller ID vs ASIN vs SKU vs GSTIN */}
            <div id="s6">
              <SectionQA
                title="Seller ID, ASIN, SKU and GSTIN: What Is the Difference?"
                resolvedTheme={resolvedTheme}
              />

              <DataTable columns={compareColumns} rows={compareRows} />
              <p className="table-note">
                Seller ID length is typical, not guaranteed. It comes from
                public profile addresses, not an Amazon rule.
              </p>

              <p>
                A seller ID points to a shop, while an ASIN points to a product
                page. Several sellers can offer the same ASIN, each under their
                own ID. To study a product by its ASIN, try the free{" "}
                <Link
                  href="/free-tools/free-amazon-product-analyzer"
                  className={A}
                >
                  Amazon product analyzer
                </Link>
                . For a closer look at the product code, read our guide to{" "}
                <Link
                  href="/resources/expert-blog/what-is-an-asin-on-amazon"
                  className={A}
                >
                  what an ASIN is and how to create one
                </Link>
                .
              </p>
            </div>

            {/* s7 — How to verify a seller */}
            <div id="s7">
              <SectionQA
                title="How to Verify a Seller on Amazon"
                paragraph1={
                  <>
                    The phrase <strong>how to verify seller on Amazon</strong>{" "}
                    means two different things, so here are both.
                  </>
                }
                resolvedTheme={resolvedTheme}
              />

              <InsightCards
                columns={2}
                marginBottom={24}
                cards={[
                  {
                    icon: (
                      <span
                        style={{
                          fontFamily: "'Sora', sans-serif",
                          fontWeight: 800,
                          fontSize: 22,
                        }}
                      >
                        B
                      </span>
                    ),
                    iconBg: "#DBEAFE",
                    iconColor: "#1D4ED8",
                    title: "If you are buying",
                    borderColor: THEME.border,
                    minHeight: 200,
                    description: (
                      <>
                        Open the Sold by link and read the seller profile for
                        the star rating, feedback and return policy. Your
                        invoice also lists the seller&rsquo;s GSTIN, which you
                        can{" "}
                        <a
                          href="https://taxguru.in/goods-and-service-tax/how-verify-seller-items-ordered-amazon-flipkart-snapdeal.html"
                          target="_blank"
                          rel="noopener noreferrer"
                          className={A}
                        >
                          use to check who sold the item
                        </a>
                        .
                      </>
                    ),
                  },
                  {
                    icon: (
                      <span
                        style={{
                          fontFamily: "'Sora', sans-serif",
                          fontWeight: 800,
                          fontSize: 22,
                        }}
                      >
                        S
                      </span>
                    ),
                    iconBg: "#FEF3C7",
                    iconColor: "#D97706",
                    title: "If you are selling",
                    borderColor: THEME.border,
                    minHeight: 200,
                    description: (
                      <>
                        During registration you enter your GST number and verify
                        it by uploading the GSTIN certificate, then add an
                        active business bank account, as Amazon&rsquo;s{" "}
                        <a
                          href="https://sell.amazon.in/beginners-guide"
                          target="_blank"
                          rel="noopener noreferrer"
                          className={A}
                        >
                          beginner guide
                        </a>{" "}
                        explains. A few exempt products, such as books, do not
                        need GST.
                      </>
                    ),
                  },
                ]}
              />

              <p>
                Amazon says it{" "}
                <a
                  href="https://aboutamazon.in/news/retail/safe-shopping-on-amazon-heres-what-you-need-to-know"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={A}
                >
                  verifies seller identities
                </a>{" "}
                with a mix of technology and human review.
              </p>
            </div>

            {/* s8 — Is it safe to share */}
            <div id="s8">
              <SectionQA
                title="Is It Safe to Share Your Seller ID?"
                paragraph1="Generally yes, because the ID is not a password. It appears in public seller profile addresses, so anyone can see it. Share it only with tools you trust, and never share your login, password or one time code."
                paragraph2={
                  <>
                    If you want to see how a connection works, the{" "}
                    <Link href="/seller-dashboard" className={A}>
                      Insydz seller dashboard
                    </Link>{" "}
                    lets you connect an Amazon or Flipkart seller account, or
                    add ASINs to track.
                  </>
                }
                resolvedTheme={resolvedTheme}
              />

              <InfoBanner
                accentColor={THEME.accent}
                backgroundColor={THEME.soft}
                title="How This Guide Was Compiled"
                content={
                  <ul className="theme-list" style={{ margin: 0 }}>
                    <li>
                      The steps follow replies from Amazon staff on the Seller
                      Forums and Amazon&rsquo;s seller guides for Amazon.in.
                    </li>
                    <li>
                      ID length and format come from public seller profile
                      addresses and developer tools, so treat them as typical.
                    </li>
                    <li>
                      Amazon changes Seller Central menus from time to time.
                      Confirm each step on your own screen.
                    </li>
                    <li>Last reviewed on December 8, 2026.</li>
                  </ul>
                }
              />
            </div>

            {/* s9 — FAQ */}
            <div id="s9">
              <SectionQA
                title="Frequently Asked Questions"
                resolvedTheme={resolvedTheme}
              />
              <FAQ faqs={faqs} accentColor={THEME.accent} />
            </div>

            <p style={{ marginTop: 28 }}>
              Want to see who else sells your product and what they charge?
              Connect your account or add your ASINs in the{" "}
              <Link href="/seller-dashboard" className={A}>
                Insydz seller dashboard
              </Link>
              , or explore the{" "}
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
        title="See Who Else Sells Your Product"
        description="Start free and compare price, rank and review data on Amazon and Flipkart from one dashboard, with WhatsApp alerts for sudden changes. No card required."
        primaryButtonText="Start Free on Insydz →"
        primaryButtonHref="/login"
        primaryColor={THEME.ctaFrom}
        secondaryColor={THEME.ctaTo}
      />
    </div>
  );
}
