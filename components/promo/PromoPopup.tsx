"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  Copy,
  Gift,
  PartyPopper,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import {
  ACTIVE_PROMO,
  PROMO_THEMES,
  PromoCampaignConfig,
  PromoThemePreset,
  dismissPromo,
  getPromoExpiryLabel,
  isPromoActiveNow,
  isPromoDismissed,
  savePendingPromoCode,
} from "@/lib/promo-config";
import { cn } from "@/lib/utils";

interface PromoPopupProps {
  variant: "marketing" | "dashboard";
  /** Override campaign if you ever need a custom promo instance */
  promo?: PromoCampaignConfig;
  /** Set true when another modal (onboarding/profile) is active to avoid stacking */
  suppress?: boolean;
  /** Logged-in user's subscription tier (used on dashboard to hide for top tiers) */
  userTier?: string;
}

function PromoIcon({
  theme,
  className,
}: {
  theme: PromoThemePreset;
  className?: string;
}) {
  switch (theme) {
    case "newyear":
      return <PartyPopper className={className} />;
    case "diwali":
    case "holi":
    case "festive":
      return <Sparkles className={className} />;
    case "sale":
      return <Tag className={className} />;
    default:
      return <Gift className={className} />;
  }
}

export function PromoPopup({
  variant,
  promo = ACTIVE_PROMO,
  suppress = false,
  userTier,
}: PromoPopupProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [mounted, setMounted] = useState(false);
  const [eligible, setEligible] = useState(false);
  const [triggered, setTriggered] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [copied, setCopied] = useState(false);

  const themeKey: PromoThemePreset =
    variant === "dashboard" && promo.dashboardTheme
      ? promo.dashboardTheme
      : promo.theme;
  const styles = PROMO_THEMES[themeKey] ?? PROMO_THEMES.brand;

  const expiryLabel = useMemo(
    () => (mounted ? getPromoExpiryLabel(promo) : null),
    [mounted, promo],
  );

  // Check whether the promo is active, not dismissed, and allowed on this page/tier
  useEffect(() => {
    setMounted(true);

    if (!isPromoActiveNow(promo) || isPromoDismissed(promo)) {
      setEligible(false);
      return;
    }

    if (variant === "marketing") {
      setEligible(promo.showOnMarketing);
      return;
    }

    if (!promo.showOnDashboard) {
      setEligible(false);
      return;
    }

    const normalizedPath = pathname || "";
    const isAllowedRoute = promo.dashboardAllowedPaths.some(
      (allowed) =>
        normalizedPath === allowed || normalizedPath.startsWith(`${allowed}/`),
    );

    const normalizedTier = (userTier || "free").toLowerCase();
    const isHiddenTier = promo.hideForTiers
      .map((t) => t.toLowerCase())
      .includes(normalizedTier);

    setEligible(isAllowedRoute && !isHiddenTier);
  }, [pathname, promo, userTier, variant]);

  // Show after a gentle delay (or scroll trigger on marketing pages)
  useEffect(() => {
    if (!mounted || !eligible || dismissed || suppress || triggered) return;

    const delayMs =
      variant === "marketing" ? promo.marketingDelayMs : promo.dashboardDelayMs;

    const timer = window.setTimeout(() => {
      setTriggered(true);
    }, delayMs);

    if (variant !== "marketing") {
      return () => window.clearTimeout(timer);
    }

    const handleScroll = () => {
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) return;
      if (window.scrollY / docHeight >= promo.marketingScrollTrigger) {
        setTriggered(true);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", handleScroll);
    };
  }, [dismissed, eligible, mounted, promo, suppress, triggered, variant]);

  const shouldShow = mounted && eligible && triggered && !dismissed && !suppress;

  // Close with Escape & prevent background scroll while open
  useEffect(() => {
    if (!shouldShow) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDismissed(true);
        dismissPromo(promo);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [shouldShow, promo]);

  const handleDismiss = () => {
    setDismissed(true);
    dismissPromo(promo);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(promo.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      const input = document.createElement("input");
      input.value = promo.code;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleClaim = () => {
    savePendingPromoCode(promo.code);
    dismissPromo(promo);
    setDismissed(true);

    const targetBase =
      variant === "marketing" ? promo.marketingHref : promo.dashboardHref;
    const separator = targetBase.includes("?") ? "&" : "?";
    const destination = `${targetBase}${separator}promo=${encodeURIComponent(
      promo.code,
    )}`;

    if (pathname === targetBase) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    router.push(destination);
  };

  if (!shouldShow || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[9995] flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={promo.badge}
    >
      {/* Soft, airy backdrop — keeps the site softly visible behind it */}
      <button
        type="button"
        aria-label="Close offer popup"
        onClick={handleDismiss}
        className="fixed inset-0 bg-slate-950/35 backdrop-blur-[3px] animate-in fade-in duration-200 cursor-default"
      />

      {/* Centered compact card — balanced on both mobile and desktop */}
      <div className="relative z-10 w-full max-w-[380px] max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-[0_24px_64px_rgba(15,23,42,0.22)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.65)] animate-in fade-in zoom-in-95 duration-200">
        {/* Thin festive top accent strip */}
        <div className={cn("h-1.5 w-full bg-gradient-to-r", styles.accentBar)} />

        {/* Close button */}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss offer"
          className="absolute top-3.5 right-3.5 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="px-6 pt-6 pb-5 text-center">
          {/* Icon + badge */}
          <div className="flex flex-col items-center gap-2.5">
            <span
              className={cn(
                "flex h-12 w-12 items-center justify-center rounded-2xl shadow-lg",
                styles.iconBox,
              )}
            >
              <PromoIcon theme={themeKey} className="w-6 h-6" />
            </span>

            <div className="flex items-center justify-center gap-2 flex-wrap">
              <span
                className={cn(
                  "inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border",
                  styles.badge,
                )}
              >
                {promo.badge}
              </span>
              {expiryLabel && (
                <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  · {expiryLabel}
                </span>
              )}
            </div>
          </div>

          {/* Focal discount highlight */}
          <p
            className={cn(
              "mt-4 text-4xl sm:text-[42px] font-black tracking-tight leading-none bg-gradient-to-r bg-clip-text text-transparent",
              styles.accentBar,
            )}
          >
            {promo.discountPercent}% OFF
          </p>

          {/* Clean concise copy */}
          <h3 className="mt-2.5 text-lg font-extrabold text-slate-900 dark:text-white leading-snug">
            {promo.title}
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-[300px] mx-auto">
            {promo.subtitle}
          </p>

          {/* Promo code copy row */}
          <div
            className={cn(
              "mt-5 flex items-center justify-between gap-2 rounded-2xl border border-dashed px-4 py-2.5 text-left",
              styles.codeBox,
            )}
          >
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 leading-none">
                Promo code
              </p>
              <p
                className={cn(
                  "mt-1 text-sm font-mono font-extrabold tracking-widest truncate",
                  styles.codeText,
                )}
              >
                {promo.code}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-95 transition-all shrink-0"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Copied
                  </span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          {/* Primary action */}
          <button
            type="button"
            onClick={handleClaim}
            className={cn(
              "mt-4 w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold shadow-lg transition-transform active:scale-[0.98]",
              styles.cta,
            )}
          >
            <span>{promo.ctaLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          {/* Subtle, non-guilt-tripping dismiss link */}
          <button
            type="button"
            onClick={handleDismiss}
            className="mt-3 text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
          >
            Maybe later
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
