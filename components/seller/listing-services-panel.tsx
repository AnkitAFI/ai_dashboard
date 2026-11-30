"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { API_BASE_URL } from "@/lib/config";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/hooks/use-toast";
import { sanitizeApiError } from "@/lib/sanitize-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Package,
  AlertCircle,
  ShieldCheck,
  ShoppingBag,
  IndianRupee,
  Minus,
  Plus,
} from "lucide-react";

interface WalletTransaction {
  id: number;
  tx_type: string;
  amount_inr: number;
  listings_count: number | null;
  description: string | null;
  status: string;
  created_at: string | null;
}

interface ListingOrder {
  id: number;
  platform: string;
  listings_bought: number;
  listings_done: number;
  rate_per_listing: number;
  amount_inr: number;
  status: string;
  created_at: string | null;
}

interface WalletPayload {
  total_spent_inr: number;
  transactions: WalletTransaction[];
  orders: ListingOrder[];
}

const PLATFORMS = [
  {
    id: "amazon",
    name: "Amazon India",
    badge: "text-orange-700 bg-orange-50 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-900",
  },
  {
    id: "flipkart",
    name: "Flipkart",
    badge: "text-blue-700 bg-blue-50 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900",
  },
  {
    id: "meesho",
    name: "Meesho",
    badge: "text-pink-700 bg-pink-50 border-pink-200 dark:bg-pink-950/40 dark:text-pink-300 dark:border-pink-900",
  },
] as const;

const loadCheckoutScript = (): Promise<boolean> =>
  new Promise((resolve) => {
    if (typeof window !== "undefined" && (window as any).Razorpay) return resolve(true);
    if (document.getElementById("rzp-sdk")) return resolve(true);
    const s = document.createElement("script");
    s.id = "rzp-sdk";
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });

function getPlatformRate(count: number): number {
  return count > 100 ? 25 : 50;
}

export default function ListingServicesPanel() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [walletData, setWalletData] = useState<WalletPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [rightTab, setRightTab] = useState<"orders" | "history">("orders");

  const [selectedPlatforms, setSelectedPlatforms] = useState<Record<string, boolean>>({
    amazon: true,
    flipkart: false,
    meesho: false,
  });
  const [platformCounts, setPlatformCounts] = useState<Record<string, string>>({
    amazon: "10",
    flipkart: "10",
    meesho: "10",
  });
  const [fullName, setFullName] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [consentAgreed, setConsentAgreed] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.name && !fullName) {
      setFullName(user.name);
    }
  }, [user, fullName]);

  const fetchWallet = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/listing-services/wallet`, {
        credentials: "include",
        cache: "no-store",
      });
      if (res.ok) {
        const data: WalletPayload = await res.json();
        setWalletData(data);
      }
    } catch {
      // Silent fallback
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWallet(true);
  }, [fetchWallet]);

  const orderItems = useMemo(() => {
    return PLATFORMS.filter((p) => selectedPlatforms[p.id]).map((p) => {
      const parsed = Math.max(0, parseInt(platformCounts[p.id] || "0", 10) || 0);
      const rate = parsed > 0 ? getPlatformRate(parsed) : 50;
      return {
        platform: p.id,
        name: p.name,
        listings_count: parsed,
        rate_per_listing: rate,
        subtotal_inr: parsed * rate,
      };
    });
  }, [selectedPlatforms, platformCounts]);

  const totalListingsRequested = orderItems.reduce((acc, i) => acc + i.listings_count, 0);
  const totalOrderInr = orderItems.reduce((acc, i) => acc + i.subtotal_inr, 0);

  const totalBoughtAll = useMemo(
    () => (walletData?.orders || []).reduce((sum, o) => sum + o.listings_bought, 0),
    [walletData]
  );
  const totalDoneAll = useMemo(
    () => (walletData?.orders || []).reduce((sum, o) => sum + o.listings_done, 0),
    [walletData]
  );

  const isOrderFormValid =
    orderItems.length > 0 &&
    orderItems.every((i) => i.listings_count >= 1 && i.listings_count <= 10000) &&
    fullName.trim().length >= 2 &&
    whatsappNumber.replace(/\D/g, "").length >= 10 &&
    consentAgreed;

  const togglePlatform = (id: string) => {
    setSelectedPlatforms((prev) => ({ ...prev, [id]: !prev[id] }));
    setOrderError(null);
  };

  const handleCountChange = (id: string, val: string) => {
    const digitsOnly = val.replace(/\D/g, "").replace(/^0+/, "");
    if (!digitsOnly) {
      setPlatformCounts((prev) => ({ ...prev, [id]: "" }));
      setOrderError(null);
      return;
    }
    const clamped = Math.min(10000, parseInt(digitsOnly, 10));
    setPlatformCounts((prev) => ({ ...prev, [id]: String(clamped) }));
    setOrderError(null);
  };

  const handleCountBlur = (id: string) => {
    const current = parseInt(platformCounts[id] || "0", 10) || 0;
    const clamped = Math.max(1, Math.min(10000, current));
    setPlatformCounts((prev) => ({ ...prev, [id]: String(clamped) }));
  };

  const handleAdjustCount = (id: string, delta: number) => {
    const current = parseInt(platformCounts[id] || "0", 10) || 0;
    const next = Math.max(1, Math.min(10000, current + delta));
    setPlatformCounts((prev) => ({ ...prev, [id]: String(next) }));
    setOrderError(null);
  };

  const handleBuyListings = async () => {
    if (!isOrderFormValid) return;

    setSubmittingOrder(true);
    setOrderError(null);

    try {
      const loaded = await loadCheckoutScript();
      if (!loaded) {
        setOrderError("Unable to open payment window. Please check your connection and try again.");
        setSubmittingOrder(false);
        return;
      }

      const createRes = await fetch(`${API_BASE_URL}/api/listing-services/orders/create-checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          items: orderItems.map((i) => ({
            platform: i.platform,
            listings_count: i.listings_count,
          })),
          full_name: fullName.trim(),
          whatsapp_number: whatsappNumber.trim(),
          consent_agreed: consentAgreed,
        }),
      });

      if (!createRes.ok) {
        const err = await createRes.json().catch(() => null);
        const safeMsg =
          createRes.status >= 500
            ? "Unable to start payment right now. Please try again."
            : sanitizeApiError(err?.detail, "Unable to start payment right now. Please try again.");
        setOrderError(safeMsg);
        setSubmittingOrder(false);
        return;
      }

      const orderData = await createRes.json();

      const options = {
        key: orderData.razorpay_key_id,
        amount: orderData.amount_paise,
        currency: orderData.currency || "INR",
        name: "Insydz",
        description: `Purchase ${totalListingsRequested} Product Listings`,
        order_id: orderData.razorpay_order_id,
        prefill: {
          name: fullName.trim(),
          email: user?.email || "",
          contact: whatsappNumber ? `+91${whatsappNumber.replace(/\D/g, "")}` : "",
        },
        theme: { color: "#2563eb" },
        handler: async (response: any) => {
          try {
            const verifyRes = await fetch(`${API_BASE_URL}/api/listing-services/orders/verify-checkout`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "include",
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });

            if (!verifyRes.ok) {
              setOrderError("Payment is being confirmed. Please check your Listing Progress shortly.");
              return;
            }

            toast({
              title: "Listings Purchased!",
              description: `${totalListingsRequested} listings added to your Listing Wallet.`,
            });
            setRightTab("orders");
            fetchWallet(false);
          } catch {
            setOrderError("Something went wrong confirming your payment. Please try again.");
          } finally {
            setSubmittingOrder(false);
          }
        },
        modal: {
          ondismiss: () => setSubmittingOrder(false),
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.open();
    } catch {
      setOrderError("Unable to reach the server. Please check your connection and try again.");
      setSubmittingOrder(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center text-slate-400">
        <Loader2 className="w-7 h-7 animate-spin mb-2 text-blue-600" />
        <p className="text-sm font-medium">Loading your listing wallet...</p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-5">
      {/* Full-Width Header Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Product Listing Wallet
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Buy product listings for Amazon, Flipkart or Meesho — ₹50 per listing (₹25 per listing when you buy 101+ on a platform).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-blue-600" />
            <div>
              <span className="text-[10px] uppercase font-semibold text-slate-400 block leading-none">Bought</span>
              <span className="text-base font-black text-slate-900 dark:text-white">
                {totalBoughtAll}
              </span>
            </div>
          </div>

          <div className="px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex items-center gap-2.5">
            <Package className="w-4 h-4 text-emerald-600" />
            <div>
              <span className="text-[10px] uppercase font-semibold text-slate-400 block leading-none">Listings Done</span>
              <span className="text-base font-black text-emerald-600 dark:text-emerald-400">
                {totalDoneAll} / {totalBoughtAll}
              </span>
            </div>
          </div>

          <div className="px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex items-center gap-2.5">
            <IndianRupee className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            <div>
              <span className="text-[10px] uppercase font-semibold text-slate-400 block leading-none">Total Spent</span>
              <span className="text-base font-black text-slate-900 dark:text-white">
                ₹{(walletData?.total_spent_inr ?? 0).toLocaleString("en-IN")}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Two-Column Full-Width Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Buy Listings */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Buy Product Listings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Choose marketplaces and enter how many listings you want
              </p>
            </div>

            <div className="space-y-3">
              {PLATFORMS.map((plat) => {
                const isSelected = !!selectedPlatforms[plat.id];
                const count = parseInt(platformCounts[plat.id] || "0", 10) || 0;
                const rate = getPlatformRate(count);
                const subtotal = count * rate;
                const isBulk = count > 100;

                return (
                  <div
                    key={plat.id}
                    className={`rounded-xl border-2 p-3.5 transition-all ${
                      isSelected
                        ? "border-blue-600 bg-blue-50/20 dark:bg-blue-950/10"
                        : "border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => togglePlatform(plat.id)}
                        className="flex items-center gap-3 text-left"
                      >
                        <div
                          className={`w-5 h-5 rounded flex items-center justify-center border shrink-0 ${
                            isSelected
                              ? "bg-blue-600 border-blue-600 text-white"
                              : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </div>
                        <div>
                          <span className="font-bold text-sm sm:text-base text-slate-900 dark:text-white block">
                            {plat.name}
                          </span>
                          <span className="text-xs text-slate-500">
                            {isSelected
                              ? isBulk
                                ? "₹25 per listing (101+ rate)"
                                : "₹50 per listing (101+ for ₹25)"
                              : "Click to select"}
                          </span>
                        </div>
                      </button>

                      {isSelected && (
                        <div className="flex items-center gap-3 shrink-0">
                          <div className="flex items-center rounded-lg border border-input bg-background overflow-hidden">
                            <button
                              type="button"
                              onClick={() => handleAdjustCount(plat.id, -1)}
                              disabled={count <= 1}
                              className="w-8 h-9 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              value={platformCounts[plat.id]}
                              onChange={(e) => handleCountChange(plat.id, e.target.value)}
                              onBlur={() => handleCountBlur(plat.id)}
                              placeholder="1"
                              className="w-16 h-9 text-sm font-bold text-center bg-transparent text-foreground border-x border-input focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleAdjustCount(plat.id, 1)}
                              disabled={count >= 10000}
                              className="w-8 h-9 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
                              aria-label="Increase quantity"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="text-right min-w-[76px]">
                            <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                              ₹{subtotal.toLocaleString("en-IN")}
                            </div>
                            <div className={`text-[11px] font-semibold ${isBulk ? "text-emerald-600" : "text-slate-400"}`}>
                              ₹{rate}/each
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Contact Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Your Name
                </Label>
                <Input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full name"
                  className="h-9 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  WhatsApp Number
                </Label>
                <div className="flex items-center h-9 rounded-md border border-input bg-background overflow-hidden focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
                  <span className="px-3 h-full flex items-center text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-r border-input select-none shrink-0">
                    +91
                  </span>
                  <input
                    type="tel"
                    maxLength={10}
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value.replace(/\D/g, ""))}
                    placeholder="9876543210"
                    className="w-full h-full px-3 text-sm font-mono bg-transparent text-foreground placeholder:text-muted-foreground focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {orderError && (
              <Alert variant="destructive" className="py-2.5 px-3 text-xs">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{orderError}</AlertDescription>
              </Alert>
            )}
          </div>

          <div className="space-y-2.5 pt-2">
            <label className="flex items-start gap-2.5 cursor-pointer rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3">
              <Checkbox
                checked={consentAgreed}
                onCheckedChange={(checked) => setConsentAgreed(!!checked)}
                className="mt-0.5 rounded h-4 w-4"
              />
              <span className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                I agree to the{" "}
                <a href="/terms-service" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline font-semibold">
                  Terms of Service
                </a>{" "}
                and{" "}
                <a href="/privacy-policy" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline font-semibold">
                  Privacy Policy
                </a>{" "}
                so the team can contact me on WhatsApp and process my product listings.
              </span>
            </label>

            <Button
              onClick={handleBuyListings}
              disabled={!isOrderFormValid || submittingOrder}
              className="w-full h-11 rounded-xl text-sm font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
            >
              {submittingOrder ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Opening Payment...
                </>
              ) : (
                `Pay ₹${totalOrderInr.toLocaleString("en-IN")} (${totalListingsRequested} listings)`
              )}
            </Button>
            <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>Our team will coordinate on WhatsApp and update your progress live.</span>
            </div>
          </div>
        </div>

        {/* Right: Progress Tracker & Purchase History */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
            <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setRightTab("orders")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  rightTab === "orders"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                Listing Progress
              </button>
              <button
                type="button"
                onClick={() => setRightTab("history")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  rightTab === "history"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                Purchase History
              </button>
            </div>
          </div>

          {rightTab === "orders" ? (
            !walletData?.orders || walletData.orders.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-14 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                <Package className="w-8 h-8 text-slate-300 mb-2" />
                <p className="text-sm font-semibold text-slate-500">No listing orders yet</p>
                <p className="text-xs text-slate-400 mt-1">
                  Your bought listings and live completed count will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {walletData.orders.map((order) => {
                  const pctDone =
                    order.listings_bought > 0
                      ? Math.min(100, Math.round((order.listings_done / order.listings_bought) * 100))
                      : 0;
                  const platMeta = PLATFORMS.find((p) => p.id === order.platform.toLowerCase());
                  const isDone = order.status === "completed";
                  const isInProgress = order.status === "in_progress";

                  return (
                    <div
                      key={order.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/50 dark:bg-slate-950/40 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-md border ${platMeta?.badge || "bg-slate-100 text-slate-700 border-slate-200"}`}>
                          {platMeta?.name || order.platform}
                        </span>

                        {isDone ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 px-2.5 py-0.5 rounded-full">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                          </span>
                        ) : isInProgress ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 px-2.5 py-0.5 rounded-full">
                            In Progress
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 px-2.5 py-0.5 rounded-full">
                            <Clock className="w-3.5 h-3.5" /> Pending
                          </span>
                        )}
                      </div>

                      <div className="flex items-baseline justify-between">
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {order.listings_done} / {order.listings_bought} listings done
                        </div>
                        <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                          {pctDone}%
                        </span>
                      </div>

                      <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isDone ? "bg-emerald-500" : "bg-blue-600"
                          }`}
                          style={{ width: `${pctDone}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Paid ₹{order.amount_inr.toLocaleString("en-IN")} (₹{order.rate_per_listing}/listing)</span>
                        <span>{order.created_at ? new Date(order.created_at).toLocaleDateString("en-IN") : ""}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : !walletData?.transactions || walletData.transactions.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-14 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-400">
              No purchases yet.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {walletData.transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-800 dark:text-slate-200">
                      {tx.description || `${tx.listings_count || 0} Product Listings`}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {tx.created_at ? new Date(tx.created_at).toLocaleDateString("en-IN") : ""}
                    </div>
                  </div>

                  <div className="font-extrabold text-slate-900 dark:text-white shrink-0">
                    ₹{tx.amount_inr.toLocaleString("en-IN")}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
