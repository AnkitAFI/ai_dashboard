// app/(dashboard)/explorer/price-tracker/_components/PctFkTrackerDetailDrawer.tsx
"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { useToast } from "@/hooks/use-toast";
import { pctFkApi } from "./pct-fk-api";
import { PctFkAlertConfig } from "./PctFkAlertConfig";
import {
  X,
  ExternalLink,
  Star,
  Bell,
  Layers,
  Loader2,
  Copy,
  Check,
  Crown,
  BellOff,
  Tag,
} from "lucide-react";

interface PctFkTrackerDetailDrawerProps {
  trackerId: number | null;
  isOpen: boolean;
  onClose: () => void;
  onTrackerUpdated: () => void;
}

export function PctFkTrackerDetailDrawer({
  trackerId,
  isOpen,
  onClose,
  onTrackerUpdated,
}: PctFkTrackerDetailDrawerProps) {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<"comparison" | "alerts">("comparison");
  const [detail, setDetail] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  const fetchDetail = async () => {
    if (!trackerId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await pctFkApi.getTrackerDetail(trackerId);
      setDetail(res);
    } catch (err: any) {
      setError(err?.message || "Unable to load product details right now. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && trackerId) {
      setActiveTab("comparison");
      setDetail(null);
      fetchDetail();
    }
  }, [isOpen, trackerId]);

  if (!isOpen || !trackerId || !mounted) return null;

  const handleCopyCode = (code: string) => {
    if (!code) return;
    try {
      navigator.clipboard?.writeText(code)?.catch?.(() => {});
      setCopiedCode(code);
      toast({
        title: "Product Code Copied",
        description: `${code} copied to clipboard.`,
      });
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      // Clipboard unavailable; ignore silently
    }
  };

  const handleToggleCompetitorAlert = async (compPid: string) => {
    if (!detail) return;
    const currentActive: string[] = detail.alert_competitor_pids || [];
    const isCurrentlyActive = Boolean(detail.alert_enabled && currentActive.includes(compPid));
    const isActivating = !isCurrentlyActive;

    let nextActive: string[];
    let nextAlertEnabled: boolean;

    if (!detail.alert_enabled) {
      nextActive = [compPid];
      nextAlertEnabled = true;
    } else {
      if (isActivating) {
        nextActive = currentActive.includes(compPid) ? currentActive : [...currentActive, compPid];
      } else {
        nextActive = currentActive.filter((a) => a !== compPid);
      }
      nextAlertEnabled = nextActive.length > 0;
    }

    try {
      await pctFkApi.updateAlert(trackerId, {
        alert_competitor_pids: nextActive,
        alert_enabled: nextAlertEnabled,
      });
      setDetail({
        ...detail,
        alert_competitor_pids: nextActive,
        alert_enabled: nextAlertEnabled,
      });
      toast({
        title: isActivating ? "Price Drop Alerts Turned On" : "Price Drop Alerts Paused",
        description: `Alerts ${isActivating ? "activated" : "paused"} for this competitor.`,
      });
      onTrackerUpdated();
    } catch {
      toast({
        title: "Unable to Update Alert",
        description: "Could not update alert preferences right now. Please try again.",
        variant: "destructive",
      });
    }
  };

  const ourProduct = detail?.our_product;
  const currSym = "₹";
  const activeAlertComps = new Set(detail?.alert_competitor_pids || []);

  const validCompPrices: number[] = (detail?.competitors || [])
    .map((c: any) => (c.price != null ? Number(c.price) : null))
    .filter((p: any): p is number => p != null && p > 0);

  const minCompPrice = validCompPrices.length > 0 ? Math.min(...validCompPrices) : null;

  const discountPct =
    ourProduct?.price && ourProduct?.mrp && ourProduct.mrp > ourProduct.price
      ? Math.round(((ourProduct.mrp - ourProduct.price) / ourProduct.mrp) * 100)
      : null;

  return createPortal(
    <div className="fixed inset-0 z-[99999] overflow-hidden bg-black/60 backdrop-blur-sm flex justify-end">
      <div className="w-full max-w-full sm:max-w-2xl lg:max-w-3xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col h-full animate-in slide-in-from-right duration-300">
        <div className="p-3.5 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/40 shrink-0 w-full min-w-0">
          <div className="min-w-0 flex-1 pr-2">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 block truncate">
              {detail?.sheet_name || "Flipkart Comparison Tracker"}
            </span>
            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap min-w-0">
              <h2 className="text-sm sm:text-lg font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 flex-wrap">
                <span>Product Code: {detail?.our_pid}</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/40 font-mono shrink-0">
                  flipkart.com
                </span>
              </h2>
              <button
                onClick={() => handleCopyCode(detail?.our_pid)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded shrink-0"
                title="Copy Product Code"
              >
                {copiedCode === detail?.our_pid ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-400 gap-2">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            <span className="text-xs font-medium">Checking live Flipkart data...</span>
          </div>
        ) : error ? (
          <div className="p-6 text-slate-500 text-sm">{error}</div>
        ) : (
          <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-6 space-y-4 sm:space-y-5 [scrollbar-width:thin] [scrollbar-color:rgba(156,163,175,0.4)_transparent] w-full min-w-0 max-w-full">
            <div className="p-3 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col sm:flex-row items-start sm:items-center gap-3 w-full min-w-0 max-w-full overflow-hidden">
              <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shrink-0 flex items-center justify-center p-1 shadow-2xs">
                {ourProduct?.photo ? (
                  <img
                    src={ourProduct.photo}
                    alt={ourProduct.title || "Product"}
                    className="w-full h-full object-contain"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                ) : (
                  <span className="text-xs text-slate-400">No Image</span>
                )}
              </div>

              <div className="flex-1 min-w-0 w-full max-w-full">
                <div className="flex items-center gap-1.5 mb-1.5 flex-wrap min-w-0">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 uppercase shrink-0">
                    Your Product
                  </span>
                  {ourProduct?.brand && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                      <Tag className="w-2.5 h-2.5" />
                      {ourProduct.brand}
                    </span>
                  )}
                  {ourProduct?.price == null ? (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 shrink-0">
                      Currently Unavailable
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0">
                      In Stock
                    </span>
                  )}
                </div>

                <h3
                  className="font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100 line-clamp-2 mb-1.5 break-words w-full"
                  title={ourProduct?.title}
                >
                  {ourProduct?.title || "Product Details"}
                </h3>

                <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs text-slate-500 w-full min-w-0">
                  <div className="flex items-baseline gap-1.5 shrink-0">
                    <span className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100">
                      {ourProduct?.price != null
                        ? `${currSym}${ourProduct.price.toLocaleString("en-IN")}`
                        : "—"}
                    </span>
                    {ourProduct?.original_price && discountPct && (
                      <>
                        <span className="text-[11px] text-slate-400 line-through">
                          {ourProduct.original_price}
                        </span>
                        <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                          {discountPct}% off
                        </span>
                      </>
                    )}
                  </div>

                  {ourProduct?.star_rating != null && ourProduct.star_rating > 0 && (
                    <div className="flex items-center gap-1 text-amber-500 shrink-0">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      <span className="font-bold text-slate-700 dark:text-slate-300">
                        {ourProduct.star_rating}
                      </span>
                      {ourProduct?.num_ratings ? (
                        <span>({ourProduct.num_ratings.toLocaleString()})</span>
                      ) : null}
                    </div>
                  )}

                  <a
                    href={ourProduct?.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-blue-600 hover:underline shrink-0 text-xs"
                  >
                    <span>Flipkart</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                {Array.isArray(ourProduct?.key_specs) && ourProduct.key_specs.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {ourProduct.key_specs.slice(0, 4).map((spec: string, idx: number) => (
                      <span
                        key={idx}
                        className="text-[10px] px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                      >
                        {spec}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex border-b border-slate-200 dark:border-slate-800 gap-4 sm:gap-6 w-full min-w-0">
              <button
                onClick={() => setActiveTab("comparison")}
                className={`pb-3 text-xs font-bold transition-all flex items-center gap-1.5 border-b-2 shrink-0 ${
                  activeTab === "comparison"
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>Competitors ({detail?.competitors?.length || 0})</span>
              </button>

              <button
                onClick={() => setActiveTab("alerts")}
                className={`pb-3 text-xs font-bold transition-all flex items-center gap-1.5 border-b-2 shrink-0 ${
                  activeTab === "alerts"
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
                }`}
              >
                <Bell className="w-4 h-4" />
                <span>Alert Settings</span>
              </button>
            </div>

            {activeTab === "comparison" && (
              <div className="space-y-3 w-full min-w-0 max-w-full">
                <div className="text-xs text-slate-500 flex items-center justify-between gap-2 flex-wrap">
                  <span className="min-w-0 break-words">
                    Monitoring up to 5 competitors on Flipkart India.
                  </span>
                  {detail?.alert_enabled && (detail?.alert_competitor_pids?.length || 0) > 0 ? (
                    <span className="font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                      {detail.alert_competitor_pids.length} alert{detail.alert_competitor_pids.length === 1 ? "" : "s"} active
                    </span>
                  ) : (
                    <span className="font-semibold text-slate-400 dark:text-slate-500 shrink-0">
                      Alerts Muted
                    </span>
                  )}
                </div>

                <div className="space-y-2.5 w-full min-w-0 max-w-full">
                  {detail?.competitors?.map((comp: any) => {
                    const isCheaper = comp.diff_pct !== null && comp.diff_pct > 0;
                    const isMoreExpensive = comp.diff_pct !== null && comp.diff_pct < 0;
                    const isLowestInGroup =
                      comp.price != null && Number(comp.price) === minCompPrice;
                    const isAlertOn = Boolean(detail?.alert_enabled && activeAlertComps.has(comp.pid));

                    return (
                      <div
                        key={comp.pid}
                        className={`p-3 sm:p-3.5 rounded-xl border transition-all ${
                          isLowestInGroup
                            ? "border-emerald-200/90 bg-emerald-50/25 dark:border-emerald-900/60 dark:bg-emerald-950/20"
                            : "border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900"
                        } flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 w-full min-w-0 max-w-full overflow-hidden`}
                      >
                        <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 w-full flex-1">
                          <div className="w-11 h-11 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-hidden shrink-0 flex items-center justify-center p-0.5">
                            {comp.photo ? (
                              <img
                                src={comp.photo}
                                alt={comp.title || "Competitor"}
                                className="w-full h-full object-contain"
                                loading="lazy"
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                }}
                              />
                            ) : (
                              <span className="text-[9px] text-slate-400">—</span>
                            )}
                          </div>

                          <div className="min-w-0 flex-1 w-full max-w-full">
                            <div className="flex items-center gap-1.5 w-full min-w-0">
                              <h5
                                className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate flex-1 min-w-0 break-words"
                                title={comp.title}
                              >
                                {comp.title}
                              </h5>
                              {isLowestInGroup && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-[9px] font-extrabold shrink-0">
                                  <Crown className="w-2.5 h-2.5" />
                                  Lowest
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 sm:gap-2 mt-1 flex-wrap text-[11px] min-w-0 w-full">
                              <span className="font-mono text-slate-500 font-medium shrink-0">
                                {comp.pid}
                              </span>
                              <button
                                onClick={() => handleCopyCode(comp.pid)}
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0"
                                title="Copy Product Code"
                              >
                                {copiedCode === comp.pid ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                              {comp.brand && (
                                <span className="text-[9px] font-bold px-1.5 py-0.2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded shrink-0">
                                  {comp.brand}
                                </span>
                              )}
                              {comp.star_rating != null && comp.star_rating > 0 && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-500 font-semibold shrink-0">
                                  <Star className="w-2.5 h-2.5 fill-current" />
                                  {comp.star_rating}
                                </span>
                              )}
                              {comp.price == null && (
                                <span className="text-[9px] font-semibold px-1.5 py-0.2 bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 rounded border border-amber-200 dark:border-amber-800 shrink-0">
                                  Unavailable
                                </span>
                              )}
                              <a
                                href={comp.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-blue-600 hover:underline inline-flex items-center gap-0.5 shrink-0"
                                title="View on Flipkart"
                              >
                                <span>Flipkart</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            </div>

                            {Array.isArray(comp.key_specs) && comp.key_specs.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {comp.key_specs.slice(0, 3).map((spec: string, idx: number) => (
                                  <span
                                    key={idx}
                                    className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300"
                                  >
                                    {spec}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800 w-full sm:w-auto shrink-0 min-w-0">
                          <div className="text-left sm:text-right min-w-0">
                            {comp.price != null ? (
                              <div>
                                <span className="font-extrabold text-sm text-slate-900 dark:text-slate-100">
                                  {currSym}
                                  {comp.price.toLocaleString("en-IN")}
                                </span>
                                {comp.original_price && comp.mrp && comp.mrp > comp.price && (
                                  <div className="text-[10px] text-slate-400 line-through">
                                    {comp.original_price}
                                  </div>
                                )}
                                {comp.diff_pct != null && (
                                  <div className="flex items-center sm:justify-end gap-1 mt-0.5">
                                    <span
                                      className={`inline-flex items-center text-[10px] font-bold px-1.5 py-0.2 rounded shrink-0 ${
                                        isCheaper
                                          ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400"
                                          : isMoreExpensive
                                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400"
                                          : "bg-slate-100 text-slate-600"
                                      }`}
                                    >
                                      {isCheaper
                                        ? `-${comp.diff_pct}% cheaper`
                                        : isMoreExpensive
                                        ? `+${Math.abs(comp.diff_pct)}% higher`
                                        : "Same price"}
                                    </span>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400 font-mono text-xs">—</span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleToggleCompetitorAlert(comp.pid)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                              isAlertOn
                                ? "bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60 shadow-2xs"
                                : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 border border-slate-200/60 dark:border-slate-700"
                            }`}
                            title={isAlertOn ? "Alerts are active. Click to pause." : "Alerts are paused. Click to turn on."}
                          >
                            {isAlertOn ? (
                              <>
                                <Bell className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 fill-emerald-600/30" />
                                <span>Active</span>
                              </>
                            ) : (
                              <>
                                <BellOff className="w-3.5 h-3.5 text-slate-400" />
                                <span>Muted</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === "alerts" && (
              <PctFkAlertConfig
                trackerId={detail.id}
                initialAlertEnabled={detail.alert_enabled}
                initialThreshold={detail.alert_threshold}
                initialEmails={detail.alert_emails || []}
                onSaved={() => {
                  fetchDetail();
                  onTrackerUpdated();
                }}
              />
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
