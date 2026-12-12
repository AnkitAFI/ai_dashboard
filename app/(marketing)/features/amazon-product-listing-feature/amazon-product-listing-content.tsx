"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight, CheckCircle2, ChevronDown, ChevronRight, AlertCircle, ShieldAlert,
  Table2, AlertTriangle, IndianRupee, Search, FileText, Save, Layers, ShieldCheck,
  CalendarClock, Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";

type Fulfilment = "amazon" | "self";
type Launch = "now" | "later";

const painPoints = [
  {
    icon: <ShieldAlert className="w-6 h-6 sm:w-8 sm:h-8" />,
    title: "Unclear permission rules",
    description: "Many sellers buy stock first and learn later that Amazon approval is needed.",
  },
  {
    icon: <Table2 className="w-6 h-6 sm:w-8 sm:h-8" />,
    title: "Confusing spreadsheets",
    description: "Seller Central templates carry many columns that your category may never need.",
  },
  {
    icon: <AlertTriangle className="w-6 h-6 sm:w-8 sm:h-8" />,
    title: "Hard to read error codes",
    description: "A technical code rarely tells a new seller which exact detail to correct.",
  },
  {
    icon: <IndianRupee className="w-6 h-6 sm:w-8 sm:h-8" />,
    title: "Payout known too late",
    description: "Without a fee preview, your real bank payout is only clear after you list.",
  },
];

const steps = [
  {
    feature: "Permission Check Before You Stock",
    description:
      "Search any product on Amazon India by name, barcode or Amazon product ID. See if you are Eligible to List or if Amazon Approval Is Required.",
    icon: <Search className="w-7 h-7" />,
    color: "from-purple-600 to-indigo-500",
  },
  {
    feature: "Guided Form for New Products",
    description:
      "Type your category, such as T-Shirt or Water Bottle, and see only the boxes Amazon India actually asks for.",
    icon: <FileText className="w-7 h-7" />,
    color: "from-violet-600 to-fuchsia-600",
  },
  {
    feature: "Saved Company and Brand Details",
    description:
      "Save your brand name, manufacturer and packer address once. Fill them into every future product in one click.",
    icon: <Save className="w-7 h-7" />,
    color: "from-purple-500 to-pink-500",
  },
  {
    feature: "Sizes, Colors, Flavors and Packs",
    description:
      "Set up every variation in one simple table, each with its own price, stock and tracking code.",
    icon: <Layers className="w-7 h-7" />,
    color: "from-purple-600 to-pink-600",
  },
  {
    feature: "Fee and Competitor Preview",
    description:
      "See estimated commission, closing fee, shipping fee and bank payout, plus the main Amazon price and how many other sellers offer the item.",
    icon: <IndianRupee className="w-7 h-7" />,
    color: "from-violet-600 to-fuchsia-600",
  },
  {
    feature: "Check for Mistakes First",
    description:
      "Save a draft to finish later, or run the check before publishing. Every issue is explained in simple English, not error codes.",
    icon: <ShieldCheck className="w-7 h-7" />,
    color: "from-pink-500 to-red-500",
  },
  {
    feature: "Launch Now or Schedule",
    description:
      "Publish immediately, or pick an exact date and time in India time to launch products or update price and stock automatically.",
    icon: <CalendarClock className="w-7 h-7" />,
    color: "from-indigo-500 to-purple-600",
  },
  {
    feature: "My Amazon Products and Fixes",
    description:
      "See your live products, spot anything marked Needs Fix with the reason, and edit price, stock, title, description or keywords.",
    icon: <Wrench className="w-7 h-7" />,
    color: "from-pink-600 to-orange-500",
  },
];

const variations = [
  { variant: "Black, S", price: "₹499", stock: 40, sku: "BLK-S" },
  { variant: "Black, M", price: "₹499", stock: 60, sku: "BLK-M" },
  { variant: "Navy, S", price: "₹529", stock: 25, sku: "NVY-S" },
  { variant: "Navy, M", price: "₹529", stock: 35, sku: "NVY-M" },
];

const mistakes = [
  "Please enter the MRP printed on the box",
  "Please enter the Packer Name & Full Address",
  "Please choose a GST slab for this product",
];

const myProducts = [
  { name: "Cotton Round Neck T-Shirt", price: "₹499", stock: 40, fix: null },
  { name: "Steel Water Bottle 1 L", price: "₹349", stock: 18, fix: "Please enter the MRP printed on the box" },
  { name: "Herbal Tea Combo Pack", price: "₹279", stock: 52, fix: "Please enter the Packer Name & Full Address" },
];

const indiaPoints = [
  {
    title: "GST slab and HSN code, ready to choose",
    description:
      "Pick your tax slab from a simple dropdown and add the HSN code without searching tax tables.",
    chips: ["0%", "5%", "12%", "18%", "28%"],
  },
  {
    title: "Manufacturer, Packer and Importer in one place",
    description:
      "Add the Packer name and full address, Importer details for imported goods, and Country of origin. Save them once and reuse them on every product.",
  },
  {
    title: "Only the boxes your category needs",
    description:
      "Type T-Shirt or Water Bottle and see just the fields Amazon India asks for, including barcode, bullet points and search keywords.",
  },
  {
    title: "Mistakes explained in plain English",
    description:
      "Instead of an error code, you read exactly what is missing, for example: Please enter the MRP printed on the box.",
    highlight: true,
  },
];

const audiences = [
  {
    title: "New Indian Amazon sellers",
    description: "Sellers who find Seller Central confusing and want clear guidance from the first product.",
    cls: "bg-purple-50 border-purple-200 dark:bg-purple-900/20 dark:border-purple-800",
  },
  {
    title: "Sellers with many variations",
    description: "Brands launching products in multiple sizes, colors, flavors or pack sizes in one go.",
    cls: "bg-pink-50 border-pink-200 dark:bg-pink-900/20 dark:border-pink-800",
  },
  {
    title: "Sellers planning their stock",
    description: "Sellers who want to confirm permission and see the likely payout before investing in inventory.",
    cls: "bg-indigo-50 border-indigo-200 dark:bg-indigo-900/20 dark:border-indigo-800",
  },
];

const faqs = [
  {
    question: "How do I know if I can sell a product on Amazon India?",
    answer:
      "Search the product by name, barcode or Amazon product ID. Insydz checks with your connected Amazon account and tells you whether it is Eligible to List or whether Amazon Approval Is Required.",
  },
  {
    question: "Do I have to connect my Amazon seller account?",
    answer:
      "Yes. The permission check runs against your connected Amazon account, so the result reflects what you are able to list.",
  },
  {
    question: "Can I add many sizes, colors or flavors at once?",
    answer:
      "Yes. Set up every variation in one simple table, with a separate price, stock and tracking code for each.",
  },
  {
    question: "Does the fee estimate work for both ways of delivery?",
    answer: "Yes. It works whether Amazon delivers the order or you pack and ship it yourself.",
  },
  {
    question: "Can I schedule a launch?",
    answer:
      "Yes. Publish immediately, or pick an exact date and time in India time to launch products or update price and stock automatically.",
  },
  {
    question: "Can I fix products that are already live?",
    answer:
      "Yes. My Amazon Products and Fixes lists your live products, marks any item that Needs Fix with the reason in plain English, and lets you edit price, stock, title, description or keywords.",
  },
];

const feeRowsByMode: Record<Fulfilment, { label: string; value: string }[]> = {
  amazon: [
    { label: "Amazon commission", value: "₹60" },
    { label: "Closing fee", value: "₹20" },
    { label: "Shipping fee (Amazon delivers)", value: "₹58" },
    { label: "GST on fees", value: "₹25" },
  ],
  self: [
    { label: "Amazon commission", value: "₹60" },
    { label: "Closing fee", value: "₹20" },
    { label: "Shipping fee (you pack and ship)", value: "Paid to your courier" },
    { label: "GST on fees", value: "₹14" },
  ],
};

function ToggleButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex-1 min-h-[44px] rounded-full px-3 py-2 text-xs sm:text-sm font-bold border transition-all ${
        active
          ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white border-transparent shadow-md"
          : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-purple-400"
      }`}
    >
      {children}
    </button>
  );
}

function DemoCard({ eyebrow, title, children }: { eyebrow: string; title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white dark:bg-gray-900 border-2 border-purple-100 dark:border-gray-700 rounded-3xl p-5 sm:p-6 shadow-lg flex flex-col gap-4 min-w-0">
      <div>
        <p className="text-[11px] font-black tracking-wider uppercase text-purple-700 dark:text-purple-400">{eyebrow}</p>
        <h3 className="mt-1 text-lg font-bold text-gray-900 dark:text-white leading-snug">{title}</h3>
      </div>
      {children}
    </div>
  );
}

export default function AmazonProductListingFeaturePage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [fulfilment, setFulfilment] = useState<Fulfilment>("amazon");
  const [launch, setLaunch] = useState<Launch>("now");

  const toggleFaq = (index: number) => setOpenFaq(openFaq === index ? null : index);
  const payout = fulfilment === "amazon" ? "₹436" : "₹505";

  return (
    <div className="min-h-screen bg-white dark:bg-gray-950 pt-20">
      {/* ─── SECTION 1: HERO ─────────────────────────────────────────────────── */}
      <section className="relative pt-32 pb-20 px-4 overflow-hidden bg-gradient-to-br from-purple-50 via-white to-pink-50 dark:from-gray-900 dark:via-gray-950 dark:to-gray-900">
        <div className="absolute inset-0 opacity-20 pointer-events-none">
          <div className="absolute top-20 left-10 w-72 h-72 bg-purple-400 rounded-full blur-3xl" />
          <div className="absolute top-40 right-10 w-96 h-96 bg-pink-400 rounded-full blur-3xl" />
        </div>
        <div className="relative max-w-7xl mx-auto">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8 min-w-0">
              <div className="inline-flex items-center gap-2 bg-purple-100 border border-purple-300 rounded-full px-4 py-2">
                <span className="text-sm font-medium text-purple-700">Amazon product listing tool</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-gray-900 dark:text-white leading-tight">
                Amazon Product Listing
                <br />
                <span className="bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">
                  Check, Price and Launch
                </span>
                <br />
                Without Seller Central Confusion
              </h1>

              <p className="text-lg sm:text-xl text-gray-700 dark:text-gray-300 leading-relaxed">
                A guided tool inside Insydz that helps Indian sellers <strong>check permission to sell</strong>,
                estimate Amazon fees, and list on Amazon.in with confidence.{" "}
                <span className="text-purple-700 dark:text-purple-400 font-semibold">
                  No confusing spreadsheets. No technical error messages.
                </span>
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full sm:w-fit">
                <Link
                  href="/signup"
                  className="h-12 px-8 text-lg font-semibold border-2 border-transparent bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white rounded-full shadow-2xl hover:shadow-purple-500/50 transition-all inline-flex items-center justify-center whitespace-nowrap group"
                >
                  Start Listing Now
                  <ArrowRight className="ml-2 w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </Link>
                <Button
                  onClick={() => document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth" })}
                  size="lg"
                  variant="outline"
                  className="h-12 px-8 text-lg font-semibold border-2 border-purple-600 text-purple-700 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-900/20 rounded-full transition-all whitespace-nowrap"
                >
                  See How It Works →
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-4">
                {["GST and HSN built in", "Made for Amazon.in", "Plain English fixes"].map((item) => (
                  <div key={item} className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                    <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Listing check widget */}
            <div className="relative bg-white dark:bg-gray-900 border-2 border-purple-200 dark:border-purple-800 rounded-3xl p-5 sm:p-8 shadow-2xl transition-all hover:shadow-purple-500/10 mt-8 lg:mt-0 min-w-0">
              <div className="flex items-center justify-between gap-3 mb-6 pb-4 border-b border-gray-100 dark:border-gray-700">
                <h2 className="font-bold text-base text-gray-900 dark:text-white leading-relaxed">
                  Listing Check: Cotton T-Shirt
                </h2>
                <span className="text-xs bg-green-100 dark:bg-green-900/20 text-green-700 px-3 py-1 rounded-full font-black shadow-sm">
                  Draft
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-6">
                {[
                  { label: "Eligible to List", cls: "bg-green-50 border-green-200 text-green-800 dark:bg-green-900/20 dark:border-green-700 dark:text-green-400" },
                  { label: "Approval Required", cls: "bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-900/20 dark:border-amber-700 dark:text-amber-400" },
                  { label: "2 Fixes Needed", cls: "bg-red-50 border-red-200 text-red-700 dark:bg-red-900/20 dark:border-red-700 dark:text-red-400" },
                ].map((s) => (
                  <div key={s.label} className={`flex items-center justify-center text-center p-2 sm:p-3 border rounded-2xl text-[11px] sm:text-xs font-bold leading-tight shadow-sm ${s.cls}`}>
                    {s.label}
                  </div>
                ))}
              </div>

              <div className="space-y-2.5 mb-6">
                {[
                  { label: "Product details", pct: 100, color: "bg-green-500", status: "Done" },
                  { label: "GST and HSN", pct: 100, color: "bg-green-500", status: "Done" },
                  { label: "Packer details", pct: 45, color: "bg-amber-500", status: "Fix" },
                  { label: "Variations", pct: 80, color: "bg-purple-500", status: "Fix" },
                ].map((row) => (
                  <div key={row.label} className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-gray-600 dark:text-gray-400 w-24 sm:w-28 flex-shrink-0">{row.label}</span>
                    <div className="flex-1 bg-gray-100 dark:bg-gray-700 rounded-full h-2">
                      <div className={`${row.color} h-2 rounded-full`} style={{ width: `${row.pct}%` }} />
                    </div>
                    <span className="text-xs text-gray-500 w-9 text-right">{row.status}</span>
                  </div>
                ))}
              </div>

              <div className="bg-red-50 dark:bg-red-900/20 border-2 border-red-300 dark:border-red-700 rounded-2xl p-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-black text-red-700 dark:text-red-400 mb-1 leading-relaxed">Needs your attention</p>
                    <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed font-medium">
                      Please enter the Packer Name &amp; Full Address
                    </p>
                  </div>
                </div>
              </div>

              <div className="absolute -top-4 -right-2 sm:-right-4 bg-gradient-to-r from-purple-600 to-pink-600 rounded-2xl px-4 py-2 shadow-xl">
                <p className="text-white font-bold text-sm leading-relaxed">Pre launch check</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── SECTION 2: WHY SELLERS GET STUCK ───────────────────────────────── */}
      <section className="py-20 px-4 bg-white dark:bg-gray-950">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12 sm:mb-16">
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black mb-4 text-gray-900 dark:text-white leading-relaxed">
              Why Sellers Get Stuck on Seller Central
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-12 sm:mb-16">
            {painPoints.map((item) => (
              <div
                key={item.title}
                className="bg-gray-50 dark:bg-gray-900 border-2 border-gray-200 dark:border-gray-700 rounded-2xl p-6 hover:border-purple-400 hover:shadow-xl transition-all group flex flex-col items-center text-center h-full shadow-sm"
              >
                <div className="w-16 h-16 bg-gradient-to-br from-purple-600 to-pink-600 rounded-2xl flex items-center justify-center mb-5 text-white shadow-md group-hover:scale-110 transition-transform flex-shrink-0">
                  {item.icon}
                </div>
                <h3 className="font-bold text-gray-900 dark:text-white mb-3 text-base leading-relaxed">{item.title}</h3>
                <p className="text-gray-600 dark:text-gray-400 text-sm leading-relaxed flex-grow">{item.description}</p>
              </div>
            ))}
          </div>

          <div className="bg-gradient-to-r from-purple-100 to-pink-100 dark:from-purple-900/20 dark:to-pink-900/20 border-2 border-purple-400 dark:border-purple-600 rounded-3xl p-6 sm:p-8 text-center shadow-lg max-w-4xl mx-auto">
            <p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white mb-2 leading-relaxed">
              One missing field can stop a listing.{" "}
              <span className="text-purple-600">Insydz tells you which one.</span>
            </p>
            <p className="text-gray-600 dark:text-gray-400 leading-relaxed font-medium">
              Check every detail before you go live, not after Amazon asks you to start again.
            </p>
          </div>
        </div>
      </section>

      {/* ─── SECTION 3: HOW IT WORKS ─────────────────────────────────────────── */}
      <section id="how-it-works" className="py-20 px-4 bg-gray-50 dark:bg-gray-900 scroll-mt-24">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12 sm:mb-16">
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black mb-6 text-gray-900 dark:text-white leading-relaxed">
              How Amazon Product Listing Works
            </h2>
            <p className="text-lg sm:text-xl text-gray-700 dark:text-gray-300 max-w-3xl mx-auto leading-relaxed">
              Eight guided steps take you from the first permission check to a live product, without leaving Insydz.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {steps.map((item) => (
              <div
                key={item.feature}
                className="bg-white dark:bg-gray-800 border-2 border-gray-100 dark:border-gray-700 rounded-3xl p-6 text-center shadow-lg hover:border-purple-400 transition-all group flex flex-col h-full"
              >
                <div className={`w-14 h-14 bg-gradient-to-br ${item.color} rounded-2xl flex items-center justify-center mx-auto mb-5 text-white shadow-md group-hover:scale-105 transition-transform flex-shrink-0`}>
                  {item.icon}
                </div>
                <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-3 leading-snug">{item.feature}</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed mb-4 flex-grow">{item.description}</p>
                <p className="text-purple-600 dark:text-purple-400 flex items-center justify-center gap-2 text-xs font-black uppercase tracking-wider">
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── SECTION 4: SEE THE TOOL IN ACTION ──────────────────────────────── */}
      <section className="py-20 px-4 bg-white dark:bg-gray-950">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12 sm:mb-16">
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black mb-6 text-gray-900 dark:text-white leading-relaxed">
              See the Tool in Action
            </h2>
            <p className="text-base sm:text-lg text-gray-700 dark:text-gray-300 max-w-3xl mx-auto leading-relaxed">
              Sample screens with illustrative values. Your own products, fees and prices appear once your Amazon
              account is connected.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Permission check */}
            <DemoCard eyebrow="Permission check" title="Can I sell this product?">
              <div className="flex flex-col sm:flex-row gap-3">
                <label htmlFor="apl-search" className="sr-only">
                  Search by product name, barcode or Amazon product ID
                </label>
                <input
                  id="apl-search"
                  type="text"
                  readOnly
                  value="Stainless Steel Water Bottle 1 L"
                  className="flex-1 min-w-0 h-12 border-2 border-purple-200 dark:border-purple-800 rounded-xl px-4 text-sm text-gray-900 dark:text-white bg-purple-50/60 dark:bg-gray-800"
                />
                <span className="h-12 px-6 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 text-white text-sm font-bold inline-flex items-center justify-center">
                  Check
                </span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">Search by product name, barcode or Amazon product ID.</p>
              <div className="flex flex-col gap-3">
                {[
                  { name: "Stainless Steel Water Bottle 1 L", label: "Eligible to List", cls: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400" },
                  { name: "Whey Protein Powder 1 kg", label: "Amazon Approval Is Required", cls: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400" },
                ].map((r) => (
                  <div key={r.name} className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl px-4 py-3">
                    <span className="text-sm font-semibold text-gray-900 dark:text-white">{r.name}</span>
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${r.cls}`}>{r.label}</span>
                  </div>
                ))}
              </div>
            </DemoCard>

            {/* Fee estimate */}
            <DemoCard eyebrow="Fee estimate" title="What will reach my bank?">
              <div className="flex gap-2">
                <ToggleButton active={fulfilment === "amazon"} onClick={() => setFulfilment("amazon")}>Amazon delivers</ToggleButton>
                <ToggleButton active={fulfilment === "self"} onClick={() => setFulfilment("self")}>I pack and ship</ToggleButton>
              </div>
              <div className="text-sm">
                <div className="flex justify-between gap-3 py-2.5 border-b border-gray-100 dark:border-gray-800">
                  <span className="text-gray-600 dark:text-gray-400">Your selling price</span>
                  <strong className="text-gray-900 dark:text-white">₹599</strong>
                </div>
                {feeRowsByMode[fulfilment].map((row) => (
                  <div key={row.label} className="flex justify-between gap-3 py-2.5 border-b border-gray-100 dark:border-gray-800">
                    <span className="text-gray-600 dark:text-gray-400">{row.label}</span>
                    <span className="text-gray-900 dark:text-white text-right">{row.value}</span>
                  </div>
                ))}
                <div className="flex justify-between gap-3 mt-3 px-4 py-3 rounded-xl bg-gradient-to-r from-purple-50 to-pink-50 dark:from-purple-900/20 dark:to-pink-900/20">
                  <strong className="text-gray-900 dark:text-white">Approximate bank payout</strong>
                  <strong className="text-purple-700 dark:text-purple-400 text-base" aria-live="polite">{payout}</strong>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl px-4 py-3 text-xs text-gray-600 dark:text-gray-400">
                  Current main price on Amazon
                  <strong className="block text-base text-gray-900 dark:text-white">₹629</strong>
                </div>
                <div className="bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl px-4 py-3 text-xs text-gray-600 dark:text-gray-400">
                  Other sellers on this item
                  <strong className="block text-base text-gray-900 dark:text-white">7 sellers</strong>
                </div>
              </div>
            </DemoCard>

            {/* Variations */}
            <DemoCard eyebrow="Variations" title="Create every size and color together">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-xl px-4 py-3">
                <span className="text-xs text-gray-600 dark:text-gray-400">
                  Saved: <strong className="text-gray-900 dark:text-white">Brand, Manufacturer, Packer address</strong>
                </span>
                <span className="bg-purple-700 text-white rounded-full px-4 py-1.5 text-xs font-bold">Auto fill</span>
              </div>
              <div className="overflow-x-auto -mx-1 px-1">
                <table className="w-full min-w-[400px] text-sm text-left">
                  <thead>
                    <tr className="bg-gray-100 dark:bg-gray-800 text-[11px] font-bold tracking-wide uppercase text-gray-600 dark:text-gray-400">
                      <th className="px-3 py-2 rounded-l-lg font-bold">Color and size</th>
                      <th className="px-3 py-2 font-bold">Price</th>
                      <th className="px-3 py-2 font-bold">Stock</th>
                      <th className="px-3 py-2 rounded-r-lg font-bold">Tracking code</th>
                    </tr>
                  </thead>
                  <tbody className="text-gray-900 dark:text-gray-200">
                    {variations.map((v) => (
                      <tr key={v.sku} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                        <td className="px-3 py-2.5">{v.variant}</td>
                        <td className="px-3 py-2.5">{v.price}</td>
                        <td className="px-3 py-2.5">{v.stock}</td>
                        <td className="px-3 py-2.5 font-mono text-xs">{v.sku}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </DemoCard>

            {/* Check and launch */}
            <DemoCard eyebrow="Check and launch" title="Fix mistakes before going live">
              <div className="flex flex-col gap-2">
                {mistakes.map((m) => (
                  <div key={m} className="flex items-center gap-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl px-3 py-2.5 text-sm text-red-900 dark:text-red-300">
                    <span className="w-2 h-2 rounded-full bg-red-600 flex-shrink-0" />
                    {m}
                  </div>
                ))}
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <span className="flex-1 text-center border-2 border-purple-400 text-purple-700 dark:text-purple-400 rounded-full px-4 py-2.5 text-sm font-bold">
                  Save Draft
                </span>
                <span className="flex-[1.4] text-center bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-full px-4 py-2.5 text-sm font-bold">
                  Check for Mistakes First
                </span>
              </div>
              <div className="flex gap-2">
                <ToggleButton active={launch === "now"} onClick={() => setLaunch("now")}>Launch now</ToggleButton>
                <ToggleButton active={launch === "later"} onClick={() => setLaunch("later")}>Schedule for later</ToggleButton>
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl px-4 py-3" aria-live="polite">
                {launch === "now"
                  ? "Your product publishes as soon as the check passes."
                  : "Scheduled for 15 Dec 2026 at 10:00 AM (India time). Price and stock updates can be scheduled the same way."}
              </p>
            </DemoCard>
          </div>

          {/* My products */}
          <div className="mt-6 bg-white dark:bg-gray-900 border-2 border-purple-100 dark:border-gray-700 rounded-3xl p-5 sm:p-6 shadow-lg">
            <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
              <div>
                <p className="text-[11px] font-black tracking-wider uppercase text-purple-700 dark:text-purple-400">My Amazon products and fixes</p>
                <h3 className="mt-1 text-lg font-bold text-gray-900 dark:text-white leading-snug">
                  See what is live and fix what needs attention
                </h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {["Price", "Stock", "Title", "Description", "Keywords"].map((c) => (
                  <span key={c} className="bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 rounded-full px-3 py-1 text-[11px] font-semibold">{c}</span>
                ))}
              </div>
            </div>

            {/* Table on larger screens */}
            <div className="hidden md:block">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="bg-gray-100 dark:bg-gray-800 text-[11px] uppercase tracking-wide text-gray-600 dark:text-gray-400">
                    <th className="px-4 py-2 rounded-l-lg font-bold w-[35%]">Product</th>
                    <th className="px-4 py-2 font-bold">Price</th>
                    <th className="px-4 py-2 font-bold">Stock</th>
                    <th className="px-4 py-2 rounded-r-lg font-bold w-[40%]">Status</th>
                  </tr>
                </thead>
                <tbody className="text-gray-900 dark:text-gray-200">
                  {myProducts.map((p) => (
                    <tr key={p.name} className="border-b border-gray-100 dark:border-gray-800 last:border-0 align-middle">
                      <td className="px-4 py-3 font-semibold">{p.name}</td>
                      <td className="px-4 py-3">{p.price}</td>
                      <td className="px-4 py-3">{p.stock}</td>
                      <td className="px-4 py-3">
                        {p.fix ? (
                          <div className="flex flex-col items-start gap-1">
                            <span className="bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400 rounded-full px-3 py-0.5 text-xs font-bold">Needs Fix</span>
                            <span className="text-xs text-gray-600 dark:text-gray-400">{p.fix}</span>
                          </div>
                        ) : (
                          <span className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 rounded-full px-3 py-0.5 text-xs font-bold">Live</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Stacked cards on mobile */}
            <div className="md:hidden flex flex-col gap-3">
              {myProducts.map((p) => (
                <div key={p.name} className="border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 rounded-xl p-4">
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-semibold text-sm text-gray-900 dark:text-white">{p.name}</span>
                    {p.fix ? (
                      <span className="flex-shrink-0 bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400 rounded-full px-3 py-0.5 text-xs font-bold">Needs Fix</span>
                    ) : (
                      <span className="flex-shrink-0 bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 rounded-full px-3 py-0.5 text-xs font-bold">Live</span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">
                    Price {p.price} · Stock {p.stock}
                  </p>
                  {p.fix && <p className="mt-2 text-xs text-red-700 dark:text-red-400">{p.fix}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ─── SECTION 5: BUILT FOR INDIAN SELLERS ────────────────────────────── */}
      <section className="py-20 px-4 bg-gray-50 dark:bg-gray-900">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12 sm:mb-16">
            <h2 className="text-3xl lg:text-4xl font-black text-gray-900 dark:text-white mb-4 leading-relaxed">
              Built Around How Indian Sellers List
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {indiaPoints.map((point, i) => (
              <div
                key={point.title}
                className={`bg-white dark:bg-gray-800 border-2 rounded-2xl p-6 sm:p-8 hover:border-purple-400 transition-all shadow-sm hover:shadow-md ${
                  point.highlight ? "border-purple-400 dark:border-purple-600" : "border-gray-100 dark:border-gray-700"
                }`}
              >
                <div className="flex items-start gap-4 sm:gap-5">
                  <div className="w-8 h-8 bg-gradient-to-br from-red-500 to-pink-500 rounded-full flex items-center justify-center text-white font-black text-sm flex-shrink-0 mt-1 shadow-sm">
                    {i + 1}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-gray-900 dark:text-white mb-3 text-lg leading-relaxed">{point.title}</h3>
                    <p className="text-gray-600 dark:text-gray-400 text-sm leading-relaxed font-medium">{point.description}</p>
                    {point.chips && (
                      <div className="flex flex-wrap gap-2 mt-4">
                        {point.chips.map((c) => (
                          <span key={c} className="bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300 rounded-full px-3 py-1 text-xs font-bold">
                            {c}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── SECTION 6: WHO BENEFITS ────────────────────────────────────────── */}
      <section className="py-20 px-4 bg-white dark:bg-gray-950">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl lg:text-4xl font-black text-center text-gray-900 dark:text-white mb-12 sm:mb-16 leading-relaxed">
            Who Benefits Most
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {audiences.map((a) => (
              <div key={a.title} className={`border-2 rounded-3xl p-6 sm:p-8 ${a.cls}`}>
                <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-3">{a.title}</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">{a.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── FAQ ─── */}
      <section className="py-20 px-4 bg-gray-50 dark:bg-gray-900">
        <div className="max-w-3xl mx-auto">
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-center text-gray-900 dark:text-white mb-12 sm:mb-16 leading-relaxed">
            Amazon Product Listing – <span className="text-purple-600">FAQs</span>
          </h2>
          <div className="space-y-4">
            {faqs.map((faq, i) => (
              <div key={faq.question} className="bg-white dark:bg-gray-800 border-2 border-gray-100 dark:border-gray-700 rounded-2xl overflow-hidden hover:border-purple-400 transition-all shadow-sm">
                <button
                  onClick={() => toggleFaq(i)}
                  aria-expanded={openFaq === i}
                  className="w-full px-6 py-5 sm:py-6 flex items-center justify-between text-left hover:bg-gray-100 dark:hover:bg-gray-800/50 transition-colors gap-4"
                >
                  <span className="font-bold text-gray-900 dark:text-white text-sm sm:text-base md:text-lg leading-relaxed">{faq.question}</span>
                  {openFaq === i
                    ? <ChevronDown className="w-5 h-5 text-purple-600 flex-shrink-0" />
                    : <ChevronRight className="w-5 h-5 text-gray-400 flex-shrink-0" />}
                </button>
                {openFaq === i && (
                  <div className="px-6 pb-6 bg-purple-50/30 dark:bg-purple-900/10 border-t border-gray-50 dark:border-gray-800">
                    <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 leading-relaxed pt-5">{faq.answer}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="py-16 sm:py-24 px-4 bg-gradient-to-br from-purple-600 via-pink-600 to-purple-600 relative overflow-hidden">
        <div className="absolute inset-0 bg-[url('/grid.svg')] opacity-10" />
        <div className="relative max-w-4xl mx-auto text-center">
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-white mb-6 leading-tight">
            Stop Fighting Seller Central.
            <br />
            <span className="text-purple-100">List With Confidence.</span>
          </h2>
          <p className="text-white/90 text-lg sm:text-xl mb-10 leading-relaxed max-w-2xl mx-auto">
            Check permission, estimate fees and catch mistakes before your product goes live on Amazon.in.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/signup" className="bg-white hover:bg-gray-100 text-purple-700 font-black px-12 py-5 rounded-full shadow-2xl text-lg transition-all hover:scale-105 inline-flex items-center justify-center group">
              Start Listing
              <ArrowRight className="ml-2 w-6 h-6 group-hover:translate-x-1 transition-transform" />
            </Link>
            <Link href="/features" className="bg-purple-700 hover:bg-purple-800 text-white font-bold px-12 py-5 rounded-full border-2 border-purple-400 shadow-xl text-lg transition-all inline-flex items-center justify-center">
              Explore All Features →
            </Link>
          </div>
          <p className="text-white/80 mt-8 text-sm leading-relaxed">
            ✓ Made for Amazon.in &nbsp;·&nbsp; ✓ GST and HSN ready &nbsp;·&nbsp; ✓ Plain English fixes
          </p>
        </div>
      </section>

      {/* STICKY MOBILE CTA */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-white dark:bg-gray-900 border-t-2 border-purple-300 dark:border-purple-700 p-3 sm:p-4 shadow-2xl z-40" style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom, 0px))" }}>
        <Link href="/signup" className="block w-full">
          <Button className="w-full bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white font-bold py-4 rounded-full shadow-xl text-base transition-all">
            Start Listing Now
          </Button>
        </Link>
      </div>

      {/* Spacer so sticky CTA doesn't cover footer content */}
      <div className="lg:hidden h-20" />
    </div>
  );
}
