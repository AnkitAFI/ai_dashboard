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

export const dynamic = "force-static";

// ── THEME ──────────────────────────────────────────────────────────────────────
// Change the colors for this whole blog here. Green is this blog's slot in the
// yellow, red, green, purple, blue colour rotation.
const THEME = {
  accent: "#15803D", // main color (buttons, highlights, links, progress bar)
  highlight: "#16A34A", // brighter green for the hero title highlight
  accentOnDark: "#4ADE80", // accent used for text/links in dark mode
  soft: "#F0FDF4", // light background for boxes
  softDark: "rgba(34,197,94,0.15)", // soft background in dark mode
  border: "#BBF7D0", // card borders
  dark: "#0B2A1A", // dark box and hero (dark mode) background
  ctaFrom: "#166534", // FinalCTA gradient start
  ctaTo: "#16A34A", // FinalCTA gradient end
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
  { id: "s2", label: "How to Find an ASIN" },
  { id: "s3", label: "How to Create an ASIN" },
  { id: "s4", label: "ASIN vs SKU vs GTIN" },
  { id: "s5", label: "Frequently Asked Questions" },
  { id: "s6", label: "Before You List" },
];

// ── Key Takeaways ──────────────────────────────────────────────────────────────
const keyTakeaways = [
  "Several sellers can share one ASIN when they offer the identical product.",
  "Check the brand, model, size, colour and pack quantity before matching your stock to a listing.",
  "Amazon assigns the ASIN. Your own inventory code is called a SKU.",
  "A product without a barcode may qualify for a GTIN exemption, depending on the brand and category.",
];

// ── Steps (s3) ─────────────────────────────────────────────────────────────────
// NOTE: NumberedCards `description` must be typed React.ReactNode for the links.
const step1 = [
  {
    symbol: "1",
    title: "Search for your product in Seller Central",
    description: (
      <>
        Open <strong>Catalogue → Add Products</strong>. If the retail pack
        carries an EAN or UPC barcode, start with that number. You can also
        search by product name or model. Open the closest result and compare it
        with the item in your hand. For the pillow covers, check the brand
        label, dimensions and number of pieces inside the pack.{" "}
        <a
          href="https://sell.amazon.com/blog/how-to-create-a-new-asin-amazon"
          target="_blank"
          rel="noopener noreferrer"
          className={A}
        >
          Amazon&rsquo;s guide to creating and matching ASINs
        </a>
      </>
    ),
  },
];

const step2 = [
  {
    symbol: "2",
    title: "Choose the right listing route",
    description:
      "A product can be new to your business and already familiar to Amazon. If you’re buying branded stock from a distributor, it’s worth trying the barcode and model number before starting a new detail page. Match what you find to the table below.",
  },
];

const step3 = [
  {
    symbol: "3",
    title: "Enter the product identifier",
    description: (
      <>
        For many new listings, Amazon asks for a{" "}
        <strong>Global Trade Item Number (GTIN)</strong>. An EAN or UPC is a
        type of GTIN. Check the number beneath the barcode on the retail pack
        you&rsquo;ll ship. If you sell a pair, make sure the identifier belongs
        to that pack rather than a single piece inside it.{" "}
        <a
          href="https://sellercentral.amazon.in/gp/help/external/200317470?language=en_IN"
          target="_blank"
          rel="noopener noreferrer"
          className={A}
        >
          Amazon India&rsquo;s product ID requirements
        </a>
        <br />
        <br />
        If you make your own pillow covers and the packaging has no barcode,
        check whether you can request a <strong>GTIN exemption</strong> for your
        brand and category. Follow the application prompts before completing the
        listing.{" "}
        <a
          href="https://sellercentral.amazon.in/help/hub/reference/external/G200317520?locale=en-IN"
          target="_blank"
          rel="noopener noreferrer"
          className={A}
        >
          Check Amazon India&rsquo;s category and exemption requirements
        </a>
        .
      </>
    ),
  },
];

const step4 = [
  {
    symbol: "4",
    title: "Complete the listing and check the live page",
    description: (
      <>
        Enter the title, images, specifications, price and available quantity.
        Describe the sellable unit clearly. &ldquo;Blue cotton pillow covers, 45
        &times; 70 cm, pack of 2&rdquo; tells a buyer something that
        &ldquo;premium blue pillow covers&rdquo; leaves open.
        <br />
        <br />
        Submit the listing. Once Amazon creates the catalogue entry, you can
        find its ASIN in the product details. Open the customer-facing page and
        check one thing before moving on: if someone ordered exactly
        what&rsquo;s shown, would your parcel meet that expectation?
      </>
    ),
  },
];

// ── Listing Route Table (step 2) ───────────────────────────────────────────────
const routeColumns: TableColumn[] = [
  { key: "find", label: "WHAT YOU FIND", cellClassName: "font-semibold" },
  { key: "todo", label: "WHAT TO DO" },
];

const routeRows: TableRow[] = [
  {
    find: "The exact product and pack already exist",
    todo: "Select the matching product and add your price, stock and offer details.",
  },
  {
    find: "The page shows another size or pack",
    todo: "Check the available variations for your exact item.",
  },
  {
    find: "Only a similar item from another brand appears",
    todo: "Search using your brand and product identifier. A visual resemblance is insufficient.",
  },
  {
    find: "Your exact product is missing from the catalogue",
    todo: "Choose the option to add a product that Amazon does not already sell, then select the relevant category.",
  },
];

// ── ASIN vs SKU vs GTIN Table (s4) ─────────────────────────────────────────────
const pill =
  "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold";

const compareColumns: TableColumn[] = [
  { key: "code", label: "CODE" },
  { key: "identifies", label: "WHAT IT IDENTIFIES" },
  { key: "use", label: "HOW YOU USE IT" },
];

const compareRows: TableRow[] = [
  {
    code: { type: "chip", label: "ASIN", className: pill },
    identifies: "A product in Amazon’s catalogue",
    use: "Find the exact product page or match your offer.",
  },
  {
    code: { type: "chip", label: "SKU", className: pill },
    identifies: "An item in your own stock records",
    use: "Use a code such as BLUE-COVER-2PK when picking or reordering stock.",
  },
  {
    code: { type: "chip", label: "GTIN", className: pill },
    identifies: "A trade item identified under a global standard",
    use: "Enter the applicable EAN or UPC when Amazon requests a product ID.",
  },
];

// ── FAQs (s5) ──────────────────────────────────────────────────────────────────
const faqs = [
  {
    q: "Can two sellers use the same ASIN?",
    a: "Yes. Two sellers offering the exact same branded product can use the same ASIN and set their own prices and quantities. A price change alone doesn’t require a new product page.",
  },
  {
    q: "What is the difference between a parent ASIN and a child ASIN?",
    a: "A parent ASIN groups related variations, such as one pillow-cover design in several colours. A child ASIN identifies the specific variation a customer can buy. Use the child ASIN when recording which colour or size you stock.",
  },
  {
    q: "Can I create an ASIN without a UPC?",
    a: "Yes, if you have another accepted product identifier, such as an EAN, or Amazon approves a GTIN exemption for the relevant brand and category. First check for an existing product page. Adding an offer to an exact match follows a simpler route.",
  },
];

export default function WhatIsAnAsinOnAmazonContent() {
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

        /* TOC links follow THEME */
        .toc-link{display:block;font-size:13px;font-weight:500;color:#64748B;padding:8px 16px;border-radius:6px;cursor:pointer;border:none;background:none;text-align:left;width:100%;transition:all .15s ease;margin-bottom:4px;line-height:1.4;border-left:3px solid transparent;font-family:'Sora',sans-serif}
        @media(min-width:1024px){.toc-link{font-size:14px;padding:8px 18px}}
        .toc-link:hover{color:var(--t-accent);background:var(--t-soft);border-left-color:var(--t-accent)}
        .toc-link.active{color:var(--t-accent);background:var(--t-soft);border-left-color:var(--t-accent)}
        .dark .toc-link{color:#9CA3AF}
        .dark .toc-link:hover{background:var(--t-soft-dark);color:var(--t-accent-dark);border-left-color:var(--t-accent-dark)}
        .dark .toc-link.active{background:var(--t-soft-dark);color:var(--t-accent-dark);border-left-color:var(--t-accent-dark)}

        #s1,#s2,#s3,#s4,#s5,#s6,#step1,#step2,#step3,#step4{scroll-margin-top:120px}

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
          { label: "Blog", href: "/resources/expert-blog" },
          { label: "What Is an ASIN on Amazon" },
        ]}
      />

      {/* HERO SECTION */}
      <HeroSection
        resolvedTheme={resolvedTheme}
        badgeText="Seller Guide · Amazon India"
        title={
          <>
            <span style={{ color: THEME.highlight }}>
              What Is an ASIN on Amazon
            </span>{" "}
            and How Do You Create One?
          </>
        }
        description={
          <>
            A practical guide to finding, matching and creating ASINs on Amazon
            India.
          </>
        }
        authorName="Vikrant Singh"
        authorUrl="/author/vikrant-singh"
        publishDate="December 2, 2026"
        readTime="5 min read"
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
              An ASIN, or <strong>Amazon Standard Identification Number</strong>
              , is a 10-character code Amazon assigns to a product in its
              catalogue. To get one on Amazon India, first check whether the
              exact item already has a product page. If it does, add your offer
              to that ASIN. If the product is new to the catalogue, create a
              listing in Seller Central and Amazon will assign the code.{" "}
              <a
                href="https://sell.amazon.in/sell-online/list-your-products"
                target="_blank"
                rel="noopener noreferrer"
                className={A}
              >
                Amazon India&rsquo;s product listing guide
              </a>
            </>
          }
        />

        {/* Code Snapshot Graphic (image_1) */}
        <BlogImageSection
          imageSrc="/images/blogs/41-what-is-an-asin-on-amazon/41_blog_image_1.webp"
          altText="One product, three codes: an example ASIN, SKU and GTIN for a pack of two blue cotton pillow covers"
          caption="The three codes this guide compares, shown with the pillow cover example."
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
              Imagine you&rsquo;re ready to sell a pair of blue cotton pillow
              covers. You find an Amazon listing with the same brand, colour and
              photograph. Then you notice two words in the title:{" "}
              <em>single piece</em>. Could you use that listing and mention the
              extra cover in your offer?
            </p>
            <p>
              That small difference changes the answer. A shopper selecting the
              existing product expects one cover. You need the catalogue entry
              for the pair. This is where understanding an ASIN helps most: it
              tells you exactly what the customer has chosen before price,
              delivery or seller enters the picture.
            </p>

            {/* s2 — How to find an ASIN */}
            <div id="s2">
              <SectionQA
                title="How to find an ASIN on Amazon India"
                paragraph1={
                  <>
                    Open the product on Amazon.in and select the size, colour or
                    pack you intend to sell. Scroll down to{" "}
                    <strong>Product information</strong> or{" "}
                    <strong>Product details</strong> and look for the field
                    labelled <strong>ASIN</strong>. You can often find the same
                    code in the page address. In an address ending in{" "}
                    <code>/dp/B0EXAMPLE1</code>, for instance,{" "}
                    <code>B0EXAMPLE1</code> is the ASIN. This code is
                    illustrative.{" "}
                    <a
                      href="https://sell.amazon.com/blog/what-is-an-asin"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={A}
                    >
                      Amazon&rsquo;s guide to finding and understanding ASINs
                    </a>
                  </>
                }
                paragraph2={
                  <>
                    Why select the variation first? A bedsheet page might open
                    on the single-bed option even though you searched for a
                    double. Copy the code too early and you could save the
                    single-bed ASIN against your double-bed stock. The same
                    detail matters in product research. When comparing prices in
                    the{" "}
                    <Link
                      href="/free-tools/free-amazon-product-analyzer"
                      className={A}
                    >
                      Insydz Amazon Product Analyzer
                    </Link>
                    , compare the same size and pack count.
                  </>
                }
                resolvedTheme={resolvedTheme}
              />
            </div>

            {/* s3 — How to create an ASIN */}
            <div id="s3">
              <SectionQA
                title="How to create an ASIN on Amazon India"
                resolvedTheme={resolvedTheme}
              />
            </div>

            <div id="step1">
              <NumberedCards
                items={step1}
                numberColor={THEME.accent}
                backgroundColor={THEME.soft}
                borderColor={THEME.border}
                variant="custom"
              />
            </div>

            <div id="step2">
              <NumberedCards
                items={step2}
                numberColor={THEME.accent}
                backgroundColor={THEME.soft}
                borderColor={THEME.border}
                variant="custom"
              />
            </div>

            <DataTable columns={routeColumns} rows={routeRows} />

            <div id="step3">
              <NumberedCards
                items={step3}
                numberColor={THEME.accent}
                backgroundColor={THEME.soft}
                borderColor={THEME.border}
                variant="custom"
              />
            </div>

            <div id="step4">
              <NumberedCards
                items={step4}
                numberColor={THEME.accent}
                backgroundColor={THEME.soft}
                borderColor={THEME.border}
                variant="custom"
              />
            </div>

            {/* s4 — ASIN vs SKU vs GTIN */}
            <div id="s4">
              <SectionQA
                title="ASIN vs SKU vs GTIN"
                resolvedTheme={resolvedTheme}
              />
            </div>

            <DataTable columns={compareColumns} rows={compareRows} />

            <p>
              A simple inventory sheet can hold all three. Give each sellable
              size and pack its own row. That way, the person packing an order
              can see the difference between a single cover and a pair even when
              the product photos look identical.
            </p>

            {/* s5 — FAQ */}
            <div id="s5">
              <SectionQA
                title="Frequently asked questions"
                resolvedTheme={resolvedTheme}
              />
              <FAQ faqs={faqs} accentColor={THEME.accent} />
            </div>

            {/* s6 — Before you list */}
            <div id="s6">
              <SectionQA
                title="Before you list your first product"
                paragraph1={
                  <>
                    Put the retail pack beside the screen. Read the label, count
                    the pieces and check the selected variation. If everything
                    matches, add your offer. If your product is missing, create
                    its listing and save the assigned ASIN alongside your SKU.
                    Those few minutes also give you a reliable starting point
                    for comparing prices once the listing goes live.{" "}
                    <Link href="/solutions/amazon-sellers" className={A}>
                      Explore Insydz tools for Amazon India sellers
                    </Link>{" "}
                    or{" "}
                    <Link href="/dashboard" className={A}>
                      open the seller dashboard
                    </Link>
                    .
                  </>
                }
                resolvedTheme={resolvedTheme}
              />
            </div>
          </article>
        </main>
      </div>

      {/* Bottom Final CTA */}
      <FinalCTA
        title="Compare Prices on the Exact Same Product"
        description="Start free and compare price, rank and review data on Amazon and Flipkart from one dashboard, with WhatsApp alerts for sudden changes. No card required."
        primaryButtonText="Start Free on Insydz →"
        primaryButtonHref="/login"
        primaryColor={THEME.ctaFrom}
        secondaryColor={THEME.ctaTo}
      />
    </div>
  );
}
