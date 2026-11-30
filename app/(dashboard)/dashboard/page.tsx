"use client";

import { useState, useEffect, Suspense } from "react";
import { API_BASE_URL } from "@/lib/config";
import MetricsCards from "@/components/dashboard/metrics-cards";
import ExplorerKpiCards from "@/components/dashboard/explorer-kpi-cards";
import FastSellingProductsCard from "@/components/dashboard/fast-selling-products-card";
import BestOpportunityCategoriesCard from "@/components/dashboard/best-opportunity-categories-card";
import ChartsGrid from "@/components/dashboard/charts-grid";
import ProductRankings from "@/components/dashboard/product-rankings";
import AIRecommendations from "@/components/dashboard/ai-recommendations";
import SellerDashboardView from "@/components/dashboard/seller-dashboard-view";
import ExplorerHeroBanner from "@/components/dashboard/explorer-hero-banner";
import GuidedJourneyBar from "@/components/dashboard/guided-journey-bar";
import SellerSetupModal from "@/components/seller/seller-setup-modal";
import { Button } from "@/components/ui/button";
import {
  TrendingDown,
  TrendingUp,
  Star,
  Package,
  AlertCircle,
  Crown,
  Monitor,
  Sparkles,
  ArrowRight,
  Wallet,
} from "lucide-react";
import { useFilters } from "@/components/dashboard/filters-context";
import { useSubscriptionLimits } from "@/hooks/use-subscription-limits";
import { useSubscriptionSync } from "@/hooks/use-subscription-sync";
import { useAuth } from "@/lib/auth-context";
import OnboardingModal, {
  OnboardingData,
} from "@/components/modals/onboarding-modal";
import { toast } from "@/hooks/use-toast";
import { useAlerts, Notification } from "@/components/dashboard/alert-context";
import { useRouter } from "next/navigation";
import { analytics } from "@/lib/analytics";

type AlertType =
  | "price_drop"
  | "price_increase"
  | "review_spike"
  | "sales_spike"
  | "new_product"
  | string;
type SeverityType = "high" | "medium" | "low" | string;

// Maps onboarding marketplace id → filter table value
const MARKETPLACE_FILTER_MAP: Record<string, string> = {
  amazon_india: "amazon",
  flipkart: "flipkart",
  both: "amazon", // default to amazon when both
};

function DashboardContent() {
  const router = useRouter();
  const { selectedAlert, isAlertDialogOpen, closeAlertDialog } = useAlerts();
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isSetupModalOpen, setIsSetupModalOpen] = useState(false);

  const [sidebarMode, setSidebarMode] = useState<string>("explorer");

  const { limits, canAccessFeature, currentTier } = useSubscriptionLimits();
  const { updateSubscriptionInDB } = useSubscriptionSync();
  const { user, refreshUser } = useAuth();

  const { filters, setFilters } = useFilters();
  const BASE_URL = API_BASE_URL;

  const selectedSource = filters.table || "amazon";

  // Open onboarding if not completed
  useEffect(() => {
    if (user && !user.onboardingCompleted) {
      setIsOnboardingOpen(true);
    }
  }, [user]);

  // Sync sidebar mode from localStorage
  useEffect(() => {
    const handleStorageChange = () => {
      if (typeof window !== "undefined") {
        setSidebarMode(localStorage.getItem("sidebar-mode") || "explorer");
      }
    };
    handleStorageChange();
    window.addEventListener("storage", handleStorageChange);
    const interval = setInterval(() => {
      if (typeof window !== "undefined") {
        const current = localStorage.getItem("sidebar-mode") || "explorer";
        setSidebarMode((prev) => (prev !== current ? current : prev));
      }
    }, 500);
    return () => {
      window.removeEventListener("storage", handleStorageChange);
      clearInterval(interval);
    };
  }, []);

  const handleOnboardingComplete = async (data: OnboardingData) => {
    if (!user) return;
    try {
      const res = await fetch(`${BASE_URL}/api/auth/onboarding`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          onboarding_goal: data.onboarding_goal,
          onboarding_marketplace: data.onboarding_marketplace,
          onboarding_details: data.onboarding_details,
          seller_id: data.seller_id || null,
        }),
      });

      if (res.ok) {
        setIsOnboardingOpen(false);
        refreshUser();

        // ── Apply selections as live dashboard filters ──
        if (data.onboarding_goal === "new_seller") {
          // Force explorer mode for new sellers
          localStorage.setItem("sidebar-mode", "explorer");
          window.dispatchEvent(new Event("sidebar-mode-changed"));

          const tableValue =
            MARKETPLACE_FILTER_MAP[data.onboarding_marketplace] ?? "amazon";

          const newFilters: Record<string, string> = {
            table: tableValue,
          };

          // Apply category only if user actually picked one (not skipped)
          if (
            data.onboarding_details &&
            data.onboarding_details !== "general"
          ) {
            newFilters.category = data.onboarding_details;
          }

          setFilters((prev: typeof filters) => ({ ...prev, ...newFilters }));

          toast({
            title: "Dashboard personalized!",
            description:
              data.onboarding_details !== "general"
                ? `Showing ${data.onboarding_details} on ${tableValue.charAt(0).toUpperCase() + tableValue.slice(1)}.`
                : "Your dashboard is ready. Explore away!",
          });
        } else if (
          data.onboarding_goal === "existing_seller" &&
          data.onboarding_details === "skipped"
        ) {
          // Skipped seller ID — land on explorer mode
          localStorage.setItem("sidebar-mode", "explorer");
          window.dispatchEvent(new Event("sidebar-mode-changed"));

          analytics.track("onboarding_completed", {
            goal: "existing_seller",
            seller_id_skipped: true,
            marketplace: data.onboarding_marketplace,
          });

          toast({
            title: "You're all set!",
            description:
              "You can add your Seller ID anytime from the Seller Dashboard.",
          });
        } else {
          // existing_seller with connected store — default to explorer mode now since seller dashboard is deprecated
          localStorage.setItem("sidebar-mode", "explorer");
          window.dispatchEvent(new Event("sidebar-mode-changed"));

          toast({
            title: "Profile updated",
            description: "Your dashboard is being personalized.",
          });
        }
      }
    } catch (err) {
      console.error("Error updating profile:", err);
    }
  };

  const handleUpgradeClick = () => {
    window.location.href = "/subscription";
  };

  const getAlertIcon = (type: AlertType) => {
    switch (type) {
      case "price_drop":
        return <TrendingDown className="w-4 h-4 text-red-500" />;
      case "price_increase":
        return <TrendingUp className="w-4 h-4 text-green-500" />;
      case "review_spike":
        return <Star className="w-4 h-4 text-yellow-500" />;
      case "sales_spike":
        return <TrendingUp className="w-4 h-4 text-blue-500" />;
      case "new_product":
        return <Package className="w-4 h-4 text-purple-500" />;
      case "upgrade":
        return <Crown className="w-4 h-4 text-amber-500" />;
      default:
        return <AlertCircle className="w-4 h-4 text-gray-500" />;
    }
  };

  const getSeverityColor = (severity: SeverityType) => {
    switch (severity) {
      case "high":
        return "bg-red-100 text-red-800 border-red-200";
      case "medium":
        return "bg-yellow-100 text-yellow-800 border-yellow-200";
      case "low":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "info":
        return "bg-amber-100 text-amber-800 border-amber-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const handleNotificationAction = (notification: Notification) => {
    if (notification.id === "upgrade-prompt") {
      handleUpgradeClick();
      return;
    }
  };

  return (
    <div className="w-full max-w-full min-w-0">
      {/* Mobile-only Laptop/Desktop Recommendation Banner */}
      <div className="block md:hidden mb-4 bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 dark:from-amber-950/60 dark:via-yellow-950/40 dark:to-orange-950/40 border border-amber-300 dark:border-amber-700/80 rounded-xl p-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-amber-500/15 dark:bg-amber-400/20 text-amber-700 dark:text-amber-300 rounded-lg shrink-0 border border-amber-300/50 dark:border-amber-700/50">
            <Monitor className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-amber-950 dark:text-amber-100 tracking-wide uppercase">
              Desktop Recommendation
            </p>
            <p className="text-[12px] font-semibold text-amber-900/90 dark:text-amber-200 leading-snug mt-0.5">
              For the best dashboard experience, we recommend using Insydz on Laptop/desktop.
            </p>
          </div>
        </div>
      </div>

      {sidebarMode === "seller" && user?.seller_id ? (
        <SellerDashboardView />
      ) : (
        <div className="flex flex-col gap-4 sm:gap-5">
          <ExplorerHeroBanner selectedSource={selectedSource} />
          
          {/* Minimal Assisted Seller Setup Strip (Explorer Mode) */}
          <div className="px-4 py-2.5 sm:px-5 sm:py-3 rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50/90 dark:bg-slate-900 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-sky-100 dark:bg-sky-900/40 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight">
                    Don&apos;t have an Amazon or Flipkart seller account yet?
                  </h4>
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                    Includes 5 Free Listings
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                  Let our team create your seller store and set up your first 5 listings. Just ₹999 per platform.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 w-full sm:w-auto">
              <Button
                onClick={() => router.push("/listing-services")}
                variant="outline"
                size="sm"
                className="h-8 px-3.5 text-xs font-bold rounded-lg border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300 bg-white dark:bg-slate-900 hover:bg-sky-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5"
              >
                <Wallet className="w-3.5 h-3.5" /> Order Listings (₹50 / ₹25)
              </Button>
              <Button
                onClick={() => setIsSetupModalOpen(true)}
                size="sm"
                className="h-8 px-3.5 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-xs flex items-center justify-center gap-1.5"
              >
                Get Account Setup <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          <ExplorerKpiCards selectedSource={selectedSource} />
          
          {/* Middle Grid: Fast-Selling Products & Best Opportunity Categories */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-5 min-w-0">
            <FastSellingProductsCard selectedSource={selectedSource} />
            <BestOpportunityCategoriesCard selectedSource={selectedSource} />
          </div>

          <ChartsGrid selectedSource={selectedSource} />
          <AIRecommendations selectedSource={selectedSource} />
          <ProductRankings selectedSource={selectedSource} />
        </div>
      )}

      <OnboardingModal
        isOpen={isOnboardingOpen}
        onClose={() => setIsOnboardingOpen(false)}
        onComplete={handleOnboardingComplete}
      />

      <SellerSetupModal
        isOpen={isSetupModalOpen}
        onClose={() => setIsSetupModalOpen(false)}
      />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-screen">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-sky-600" />
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
