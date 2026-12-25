"use client";

import { useState, useEffect, useRef, Fragment } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Check, X, Loader2, AlertCircle, Crown, Zap, Building2, ArrowRight,
  Menu, X as XIcon, Sun, Moon, ChevronDown, ChevronUp, ShoppingBag, Store,
  Briefcase, Users, Target, Package, BarChart3, MessageCircle,
  Bell, Search, TrendingDown, TrendingUp, Code, Globe, Trophy,
  ArrowLeft, BookOpen, Video, FileText, Flame, Mail, LayoutGrid, Facebook, Instagram, Linkedin, Twitter, Sparkles
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface SubscriptionPlan {
  id: string;
  name: string;
  price?: number;
  oldPrice?: number;
  description: string;
  bestFor: string;
  features: string[];
  limitations: string[];
  icon: React.ReactNode;
  isPopular?: boolean;
  badge?: string;
}

const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: "free",
    name: "Free",
    price: 0,
    description: "Forever",
    bestFor: "New & growing sellers exploring insights",
    badge: "No Credit Card Required",
    icon: <Zap className="h-6 w-6" />,
    features: [
      "Basic Explorer Dashboard for Flipkart and Amazon",
      "Explore Categories - Preview 4 products per category",
      "Best Sellers - Preview 5 products (sales blurred)",
      "Niche Finder - 3 uses/month + limited data",
      "Top Competitors Score - 1 use/month",
      "Product Ideas - 1 use/month",
      "Best Price Finder - Calculator tab only",
      "Amazon Seller Integration",
      "Amazon Ads Integration",
      "View Campaigns, Orders and Revenue",
    ],
    limitations: [
      "Full Top 500 Best Sellers & Search",
      "Complete Category Catalog & Search",
      "Keyword Research",
      "AI Advisor",
      "Original Profit and Margins",
      "Restock Planner",
      "Review Automator",
      "Refund Finder",
      "Amazon Listing Tool",
      "Amazon Ads Automation",
      "Price Comparison Tracker (Competitor Price Alerts)",
    ],
  },
  {
    id: "starter",
    name: "Starter",
    price: 499,
    description: "per month",
    bestFor: "New sellers launching their first products",
    icon: <Zap className="h-6 w-6 text-emerald-500" />,
    features: [
      "Basic Explorer Dashboard for Flipkart and Amazon",
      "Explore Categories - Complete catalog & search across all pages",
      "Best Sellers - Full Top 500 with sales, search & Rank #1",
      "Niche Finder - 5 uses/month + full data",
      "Top Competitors Score - 5 uses/month",
      "Product Ideas - 5 uses/month",
      "Best Price Finder - Calculator tab + Cost Waterfall",
      "Price Comparison Tracker - 2 Products/month (up to 10 competitors) + Price Drop Alerts",
      "Keyword Research - 5 use/month",
      "AI Advisor - 5 uses/month",
      "Amazon Seller Integration",
      "Amazon Ads Integration",
      "View Campaigns, Orders and Revenue",
    ],
    limitations: [
      "Original Profit and Margins",
      "Restock Planner",
      "Review Automator",
      "Refund Finder",
      "Amazon Listing Tool",
      "Amazon Ads Automation",
    ],
  },
  {
    id: "basic",
    name: "Basic",
    price: 1999,
    oldPrice: 3999,
    description: "per month",
    bestFor: "Solo sellers getting serious",
    icon: <Crown className="h-6 w-6" />,
    features: [
      "Basic Explorer Dashboard for Flipkart and Amazon",
      "Explore Categories - Complete catalog & search across all pages",
      "Best Sellers - Full Top 500 with sales, search & Rank #1",
      "Niche Finder - 20 uses/month + full data",
      "Top Competitors Score - 10 uses/month",
      "Product Ideas - 20 uses/month",
      "Best Price Finder - Calculator tab + Cost Waterfall",
      "Price Comparison Tracker - 5 Products/month (up to 25 competitors) + Price Drop Alerts",
      "Keyword Research - 15 uses/month",
      "AI Advisor - 20 uses/month",
      "Amazon Seller Integration",
      "Amazon Ads Integration",
      "View Campaigns, Orders and Revenue",
    ],
    limitations: [
      "Original Profit and Margins",
      "Restock Planner",
      "Review Automator",
      "Refund Finder",
      "Amazon Listing Tool",
      "Amazon Ads Automation",
    ],
  },
  {
    id: "premium",
    name: "Premium",
    price: 2999,
    oldPrice: 7999,
    description: "per month",
    bestFor: "Full-time Amazon & Flipkart sellers",
    isPopular: true,
    icon: <Crown className="h-6 w-6" />,
    features: [
      "Basic Explorer Dashboard for Flipkart and Amazon",
      "Explore Categories - Complete catalog & search across all pages",
      "Best Sellers - Full Top 500 with sales, search & Rank #1",
      "Niche Finder - Unlimited uses/month + full data",
      "Top Competitors Score - Unlimited uses/month",
      "Product Ideas - Unlimited uses/month",
      "Best Price Finder - Calculator tab + Cost Waterfall + Scenarios + AI",
      "Keyword Research - 50 uses/month",
      "AI Advisor - Unlimited uses/month",
      "Amazon Seller Integration",
      "Amazon Ads Integration",
      "View Campaigns, Orders and Revenue",
      "Original Profit and Margins",
      "Restock Planner",
      "Review Automator",
      "Refund Finder",
      "Amazon Listing Tool - Direct Product Listing, Permission & Fee Check, Scheduled Launches & Live Fixes",
      "Price Comparison Tracker - 10 Products/month (up to 50 competitors) + Price Drop Alerts",
      "Amazon Ads - Bid Automation, Campaign Scheduling, Auto-Boost Winning Placements, Auto-Negate Bleeding Search Terms, Smart Budget Scaling",
    ],
    limitations: [],
  },
  {
    id: "enterprise",
    name: "Enterprise",
    description: "Custom pricing",
    bestFor: "Tailored solutions for large businesses",
    icon: <Building2 className="h-6 w-6 text-indigo-600" />,
    features: [
      "All Premium features",
      "White-label options",
      "Premium support",
      "Custom integrations",
    ],
    limitations: [],
  },
];

const FAQS = [
  {
    question: "Is the free plan really free forever?",
    answer: "Yes! Our free plan is completely free forever. No credit card required, no hidden charges. Start tracking your products and competitors right away, and upgrade only when you see real value.",
  },
  {
    question: "Do I need a credit card to start?",
    answer: "Absolutely not. You can start with our free plan without entering any payment information. Just sign up and start exploring Insydz immediately.",
  },
  {
    question: "Can I upgrade or downgrade anytime?",
    answer: "Yes, you have complete flexibility. Upgrade when you need more features, downgrade if you need to scale back. No long-term contracts, no penalties. Your data and settings remain safe.",
  },
  {
    question: "Is pricing different for Amazon / Flipkart sellers?",
    answer: "No, our pricing is the same for all marketplaces. Whether you sell on Amazon, Flipkart, you get the same great value and features at the same price.",
  },
  {
    question: "Are there any hidden charges?",
    answer: "None whatsoever. The price you see is exactly what you pay. No setup fees, no extra charges, no surprises. We believe in transparent, honest pricing.",
  },
  {
    question: "Can agencies manage multiple clients?",
    answer: "Yes! Our Professional and Enterprise plans are designed for agencies. You can manage multiple brands, give team access, and even get white-label options on the Enterprise plan.",
  },
];

interface FeatureComparisonRow {
  name: string;
  free: string | boolean;
  starter: string | boolean;
  basic: string | boolean;
  premium: string | boolean;
  enterprise: string | boolean;
}

const FEATURE_COMPARISON_ROWS: FeatureComparisonRow[] = [
  {
    name: "Basic Explorer Dashboard for Flipkart and Amazon",
    free: true,
    starter: true,
    basic: true,
    premium: true,
    enterprise: true,
  },
  {
    name: "Explore Categories",
    free: "Preview 4 products/category",
    starter: "Complete Catalog & Search",
    basic: "Complete Catalog & Search",
    premium: "Complete Catalog & Search",
    enterprise: "Included",
  },
  {
    name: "Best Sellers",
    free: "Preview 5 products (sales blurred)",
    starter: "Full Top 500 with sales, search & Rank #1",
    basic: "Full Top 500 with sales, search & Rank #1",
    premium: "Full Top 500 with sales, search & Rank #1",
    enterprise: "Included",
  },
  {
    name: "Niche Finder",
    free: "3 uses/month + limited data",
    starter: "5 uses/month + full data",
    basic: "20 uses/month + full data",
    premium: "Unlimited uses/month + full data",
    enterprise: "Included",
  },
  {
    name: "Top Competitors Score",
    free: "1 use/month",
    starter: "5 uses/month",
    basic: "10 uses/month",
    premium: "Unlimited uses/month",
    enterprise: "Included",
  },
  {
    name: "Product Ideas",
    free: "1 use/month",
    starter: "5 uses/month",
    basic: "20 uses/month",
    premium: "Unlimited uses/month",
    enterprise: "Included",
  },
  {
    name: "Best Price Finder",
    free: "Calculator tab only",
    starter: "Calculator tab + Cost Waterfall",
    basic: "Calculator tab + Cost Waterfall",
    premium: "Calculator tab + Cost Waterfall + Scenarios + AI",
    enterprise: "Included",
  },
  {
    name: "Keyword Research",
    free: false,
    starter: "5 use/month",
    basic: "15 uses/month",
    premium: "50 uses/month",
    enterprise: "Included",
  },
  {
    name: "AI Advisor",
    free: false,
    starter: "5 uses/month",
    basic: "20 uses/month",
    premium: "Unlimited uses/month",
    enterprise: "Included",
  },
  {
    name: "Amazon Seller Integration",
    free: true,
    starter: true,
    basic: true,
    premium: true,
    enterprise: true,
  },
  {
    name: "Amazon Ads Integration",
    free: true,
    starter: true,
    basic: true,
    premium: true,
    enterprise: true,
  },
  {
    name: "View Campaigns, Orders and Revenue",
    free: true,
    starter: true,
    basic: true,
    premium: true,
    enterprise: true,
  },
  {
    name: "Original Profit and Margins",
    free: false,
    starter: false,
    basic: false,
    premium: true,
    enterprise: true,
  },
  {
    name: "Restock Planner",
    free: false,
    starter: false,
    basic: false,
    premium: true,
    enterprise: true,
  },
  {
    name: "Review Automator",
    free: false,
    starter: false,
    basic: false,
    premium: true,
    enterprise: true,
  },
  {
    name: "Refund Finder",
    free: false,
    starter: false,
    basic: false,
    premium: true,
    enterprise: true,
  },
  {
    name: "Amazon Listing Tool",
    free: false,
    starter: false,
    basic: false,
    premium: "Direct Listing, Permission & Fee Check, Scheduling & Live Fixes",
    enterprise: true,
  },
  {
    name: "Price Comparison Tracker (Competitor Price Alerts)",
    free: false,
    starter: "2 Products/mo (10 rivals) + Alerts",
    basic: "5 Products/mo (25 rivals) + Alerts",
    premium: "10 Products/mo (50 rivals) + Alerts",
    enterprise: "Included",
  },
  {
    name: "Amazon Ads Automation",
    free: false,
    starter: false,
    basic: false,
    premium: "Bid, Scheduling, Placements, Auto-Negate, Smart Budget",
    enterprise: true,
  },
  {
    name: "White-label options",
    free: false,
    starter: false,
    basic: false,
    premium: false,
    enterprise: true,
  },
  {
    name: "Premium support",
    free: false,
    starter: false,
    basic: false,
    premium: false,
    enterprise: true,
  },
  {
    name: "Custom integrations",
    free: false,
    starter: false,
    basic: false,
    premium: false,
    enterprise: true,
  },
];

export default function PricingContent() {
  const router = useRouter();

  // Card expand/collapse states (matching subscription page)
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});

  const toggleCardExpanded = (planId: string) => {
    setExpandedCards((prev) => ({
      ...prev,
      [planId]: !prev[planId],
    }));
  };

  const INITIAL_VISIBLE_COUNT = 5;

  const handleGetStarted = () => {
    router.push("/login");
  };

  return (
    <div className="min-h-screen bg-white dark:bg-gray-950">
      {/* Hero Section */}
      <section className="pt-32 pb-20 px-4 sm:px-6 lg:px-8 bg-gradient-to-br from-orange-50 via-white to-red-50 dark:from-gray-900 dark:via-gray-950 dark:to-gray-900 relative overflow-hidden">
        {/* Decorative blobs */}
        <div className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/2 w-96 h-96 bg-orange-200/30 rounded-full blur-3xl"></div>
        <div className="absolute bottom-0 left-0 translate-y-1/2 -translate-x-1/2 w-96 h-96 bg-red-200/30 rounded-full blur-3xl"></div>

        <div className="max-w-7xl mx-auto text-center relative z-10">
          <Badge variant="outline" className="mb-4 border-orange-200 bg-orange-50 text-orange-600 dark:bg-orange-900/20 dark:text-orange-400 px-4 py-1">
            Simple, Transparent Pricing
          </Badge>
          <h1 className="text-4xl md:text-6xl font-extrabold mb-6 tracking-tight text-slate-900 dark:text-white">
            Choose the plan that fits your <br className="hidden md:block" />
            <span className="bg-gradient-to-r from-orange-600 to-red-600 bg-clip-text text-transparent">growth journey</span>
          </h1>
          <p className="text-lg text-slate-600 dark:text-slate-400 max-w-2xl mx-auto mb-10">
            From solo sellers to large enterprises, our tools are built to help you scale your Amazon and Flipkart business with confidence.
          </p>
        </div>
      </section>

      {/* Pricing Cards Section */}
      <section className="pt-12 pb-12 px-4 sm:px-6 lg:px-8 -mt-20 relative z-20">
        <div className="max-w-[90rem] mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6 items-stretch">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const isExpanded = expandedCards[plan.id] ?? false;
            const visibleFeatures = isExpanded ? plan.features : plan.features.slice(0, INITIAL_VISIBLE_COUNT);
            const remainingFeaturesCount = Math.max(0, plan.features.length - INITIAL_VISIBLE_COUNT);
            const hiddenItemsCount = remainingFeaturesCount + plan.limitations.length;

            return (
              <Card
                key={plan.id}
                className={`relative flex flex-col h-full border-2 transition-all duration-300 hover:shadow-2xl ${plan.isPopular
                  ? 'border-orange-500 scale-105 shadow-xl shadow-orange-500/10'
                  : 'border-slate-100 dark:border-slate-800 hover:border-orange-200'
                  }`}
              >
                {plan.isPopular && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap">
                    <Badge className="bg-gradient-to-r from-orange-500 to-amber-500 text-white px-4 py-1 shadow-md rounded-full flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider border-0">
                      <Sparkles className="h-3 w-3" /> Most Popular
                    </Badge>
                  </div>
                )}
                <CardHeader className="text-center pb-2">
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center mx-auto mb-4 ${plan.isPopular ? 'bg-orange-500 text-white' : 'bg-orange-50 text-orange-600 dark:bg-orange-900/20'
                    }`}>
                    {plan.icon}
                  </div>
                  <CardTitle className="text-2xl font-bold">{plan.name}</CardTitle>
                  <div className="mt-4 flex items-baseline justify-center h-10">
                    {plan.price !== undefined ? (
                      <>
                        <span className="text-4xl font-extrabold tracking-tight">₹{plan.price.toLocaleString()}</span>
                        <span className="ml-1 text-slate-500 font-medium">/{plan.id === 'free' ? 'forever' : 'mo'}</span>
                      </>
                    ) : (
                      <span className="text-2xl font-bold self-center">Contact Us</span>
                    )}
                  </div>
                  <div className="h-6 mt-2 flex items-center justify-center">
                    {plan.badge ? (
                      <div className="text-xs font-bold text-orange-600 uppercase tracking-wider">{plan.badge}</div>
                    ) : null}
                  </div>
                  <CardDescription className="mt-4 min-h-[40px] flex items-center justify-center">{plan.description}</CardDescription>
                </CardHeader>

                <CardContent className="flex-1 flex flex-col pt-6">
                  <div className="mb-6 min-h-[64px]">
                    <div className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Best For</div>
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{plan.bestFor}</p>
                  </div>

                  <div className="space-y-4 mb-8 flex-1">
                    <div className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">What's Included</div>
                    {visibleFeatures.map((feature, i) => (
                      <div key={i} className="flex items-start">
                        <Check className="h-5 w-5 text-green-500 mr-3 flex-shrink-0" />
                        <span className="text-sm text-slate-600 dark:text-slate-400">{feature}</span>
                      </div>
                    ))}
                    {isExpanded &&
                      plan.limitations.map((limitation, i) => (
                        <div key={i} className="flex items-start opacity-40">
                          <X className="h-5 w-5 text-slate-400 mr-3 flex-shrink-0" />
                          <span className="text-sm text-slate-400 line-through">{limitation}</span>
                        </div>
                      ))}

                    {hiddenItemsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleCardExpanded(plan.id)}
                        className={`w-full py-2 px-3 rounded-xl border border-dashed transition-all duration-200 text-xs font-semibold flex items-center justify-center gap-1.5 mt-2 ${
                          isExpanded
                            ? 'border-slate-300 dark:border-slate-700 bg-slate-100/60 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300'
                            : 'border-orange-200 dark:border-orange-900/60 bg-orange-50/60 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300 hover:bg-orange-100/70 dark:hover:bg-orange-900/50'
                        }`}
                      >
                        <span>
                          {isExpanded
                            ? 'Show less'
                            : `+ ${hiddenItemsCount} more features & limits`}
                        </span>
                        {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      </button>
                    )}
                  </div>

                  <div className="mt-auto">
                    <Button
                      className={`w-full h-12 rounded-xl font-bold text-base transition-all ${plan.isPopular
                        ? 'bg-orange-600 hover:bg-orange-700 text-white shadow-lg shadow-orange-600/20'
                        : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100'
                        }`}
                      onClick={() => router.push("/login")}
                    >
                      {plan.id === 'enterprise' ? 'Contact Sales' : 'Get Started'}
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Done-For-You Launchpad Add-on Section */}
      <section className="py-8 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="rounded-3xl p-6 sm:p-10 border-2 border-blue-200 dark:border-blue-900/60 bg-gradient-to-r from-blue-50/80 via-indigo-50/40 to-slate-50 dark:from-slate-900 dark:via-blue-950/20 dark:to-slate-900 shadow-xl flex flex-col lg:flex-row items-center justify-between gap-8">
          <div className="space-y-3 max-w-2xl text-left">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-600 text-white shadow-sm">
              <Sparkles className="w-3.5 h-3.5" /> Seller Account Setup
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Don&apos;t have an Amazon or Flipkart account yet?
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Our team sets up your seller account on <strong>Amazon India, Flipkart, and Meesho</strong> and lists your first <strong>5 products</strong> — so you can start selling online without any hassle.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1"><Check className="w-4 h-4 text-emerald-500" /> ₹999 per platform</span>
              <span className="flex items-center gap-1"><Check className="w-4 h-4 text-emerald-500" /> Includes 5 Free Listings</span>
              <span className="flex items-center gap-1"><Check className="w-4 h-4 text-emerald-500" /> WhatsApp Support & Setup</span>
            </div>
          </div>
          <div className="shrink-0 text-center lg:text-right w-full lg:w-auto">
            <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mb-3">
              ₹999 <span className="text-sm font-normal text-slate-500">/ platform (One-time)</span>
            </div>
            <Button
              onClick={() => router.push("/login?redirect=/seller/store")}
              className="h-12 px-8 rounded-xl font-bold text-base bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-600/25 transition-all w-full sm:w-auto"
            >
              Get Account Setup & 5 Listings <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        </div>
      </section>

      {/* Comparison Table Section */}
      <section className="pt-12 pb-12 px-4 sm:px-6 lg:px-8 bg-slate-50 dark:bg-gray-900/50">
        <div className="max-w-4xl mx-auto text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-bold mb-4">Compare Features</h2>
          <p className="text-slate-600 dark:text-slate-400">Detailed breakdown of what you get with each plan.</p>
        </div>

        <div className="max-w-5xl mx-auto overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-gray-950 shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-gray-900/70">
                  <th className="p-4 sm:p-6 text-sm font-bold text-slate-400 uppercase tracking-widest w-1/3">Feature</th>
                  {SUBSCRIPTION_PLANS.map(plan => (
                    <th key={plan.id} className="p-4 sm:p-6 text-center text-sm font-bold uppercase tracking-widest">
                      <span className={plan.isPopular ? 'text-orange-600' : ''}>{plan.name}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {FEATURE_COMPARISON_ROWS.map((feat, fIdx) => {
                  const renderVal = (val: string | boolean, isPopularCol: boolean) => {
                    if (val === true) {
                      return (
                        <Check
                          className={`h-5 w-5 mx-auto ${
                            isPopularCol ? "text-orange-600" : "text-emerald-600 dark:text-emerald-400"
                          }`}
                        />
                      );
                    }
                    if (val === false) {
                      return <X className="h-5 w-5 text-slate-300 dark:text-slate-600 mx-auto" />;
                    }
                    const isHighlighted =
                      typeof val === "string" && (val.includes("Unlimited") || val === "Included");
                    return (
                      <span
                        className={`text-xs sm:text-sm ${
                          isHighlighted
                            ? "font-bold text-orange-600 dark:text-orange-400"
                            : "font-medium text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {val}
                      </span>
                    );
                  };

                  return (
                    <tr
                      key={fIdx}
                      className="hover:bg-slate-50/50 dark:hover:bg-slate-900/40 transition-colors"
                    >
                      <td className="p-4 sm:p-5 text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100">
                        {feat.name}
                      </td>
                      <td className="p-4 sm:p-5 text-center text-xs sm:text-sm">
                        {renderVal(feat.free, false)}
                      </td>
                      <td className="p-4 sm:p-5 text-center text-xs sm:text-sm">
                        {renderVal(feat.starter, false)}
                      </td>
                      <td className="p-4 sm:p-5 text-center text-xs sm:text-sm bg-orange-50/30 dark:bg-orange-950/10">
                        {renderVal(feat.basic, true)}
                      </td>
                      <td className="p-4 sm:p-5 text-center text-xs sm:text-sm">
                        {renderVal(feat.premium, false)}
                      </td>
                      <td className="p-4 sm:p-5 text-center text-xs sm:text-sm">
                        {renderVal(feat.enterprise, false)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="pt-12 pb-12 px-4 sm:px-6 lg:px-8 bg-white dark:bg-gray-950">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">Frequently Asked Questions</h2>
            <p className="text-slate-600 dark:text-slate-400">Everything you need to know about our pricing and plans.</p>
          </div>

          <Accordion type="single" collapsible className="w-full">
            {FAQS.map((faq, i) => (
              <AccordionItem key={i} value={`item-${i}`} className="border-slate-200 dark:border-slate-800">
                <AccordionTrigger className="text-left text-lg font-semibold hover:text-orange-600 transition-colors">
                  {faq.question}
                </AccordionTrigger>
                <AccordionContent className="text-slate-600 dark:text-slate-400 text-base leading-relaxed pt-2">
                  {faq.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      {/* Final CTA Section */}
      <section className="pt-12 pb-12 px-4 sm:px-6 lg:px-8 bg-gradient-to-r from-orange-500 to-red-500 text-white overflow-hidden relative">
        <div className="absolute top-0 left-0 w-full h-full opacity-10">
          <div className="absolute top-0 left-0 w-96 h-96 bg-white rounded-full blur-3xl -translate-x-1/2 -translate-y-1/2"></div>
          <div className="absolute bottom-0 right-0 w-96 h-96 bg-white rounded-full blur-3xl translate-x-1/2 translate-y-1/2"></div>
        </div>

        <div className="max-w-4xl mx-auto text-center relative z-10">
          <h2 className="text-3xl md:text-5xl font-extrabold mb-8">Ready to grow your e-commerce business?</h2>
          <p className="text-xl mb-12 text-orange-50 font-medium opacity-90">
            Join 5,000+ sellers who are making data-driven decisions with Insydz. <br className="hidden md:block" />
            No credit card required to start.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Button
              size="lg"
              className="w-full sm:w-auto bg-white text-orange-600 hover:bg-orange-50 font-bold px-10 py-6 rounded-2xl text-lg shadow-2xl"
              onClick={() => router.push("/login")}
            >
              Start Free
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="w-full sm:w-auto border-2 border-white/30 bg-white/10 hover:bg-white/20 text-white font-bold px-10 py-6 rounded-2xl text-lg"
              onClick={() => router.push("/about/contact-us")}
            >
              Contact Sales
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
