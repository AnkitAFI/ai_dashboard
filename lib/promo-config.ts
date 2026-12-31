/**
 * Central configuration for seasonal / festival discount popups.
 *
 * How to switch to a new festival later:
 * 1. Change `id` (e.g. "diwali-2027") so users who dismissed the previous offer see the new one.
 * 2. Pick a `theme` preset ("newyear" | "diwali" | "holi" | "independence" | "festive" | "sale" | "brand").
 * 3. Update `badge`, `title`, `subtitle`, `discountPercent`, `code`, `startsAt`, and `expiresAt`.
 * 4. Make sure the exact same `code` exists & is active in your backend `PromoCode` table.
 *
 * To temporarily hide all promo popups, set `enabled: false`.
 */

export type PromoThemePreset =
  | "newyear"
  | "diwali"
  | "holi"
  | "independence"
  | "festive"
  | "sale"
  | "brand";

export interface PromoThemeStyles {
  /** Top thin accent bar gradient */
  accentBar: string;
  /** Pill badge styles */
  badge: string;
  /** Icon container styles */
  iconBox: string;
  /** Primary CTA button gradient */
  cta: string;
  /** Promo code dashed box border/bg */
  codeBox: string;
  /** Text color for the promo code */
  codeText: string;
  /** Compact mobile pill gradient */
  mobilePill: string;
}

export const PROMO_THEMES: Record<PromoThemePreset, PromoThemeStyles> = {
  newyear: {
    accentBar: "from-violet-600 via-fuchsia-500 to-amber-400",
    badge:
      "bg-violet-100 text-violet-700 border-violet-200 dark:bg-violet-950/70 dark:text-violet-300 dark:border-violet-800",
    iconBox:
      "bg-gradient-to-br from-violet-600 to-pink-600 text-white shadow-violet-500/25",
    cta: "bg-gradient-to-r from-violet-600 to-pink-600 hover:from-violet-700 hover:to-pink-700 text-white shadow-violet-500/25",
    codeBox:
      "border-violet-300 bg-violet-50/70 dark:border-violet-700/80 dark:bg-violet-950/40",
    codeText: "text-violet-800 dark:text-violet-200",
    mobilePill:
      "bg-gradient-to-r from-violet-600 to-pink-600 text-white shadow-violet-900/25",
  },
  diwali: {
    accentBar: "from-amber-500 via-orange-500 to-rose-500",
    badge:
      "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800",
    iconBox:
      "bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-orange-500/25",
    cta: "bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white shadow-orange-500/25",
    codeBox:
      "border-amber-300 bg-amber-50/70 dark:border-amber-700/80 dark:bg-amber-950/40",
    codeText: "text-amber-900 dark:text-amber-200",
    mobilePill:
      "bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-orange-900/25",
  },
  holi: {
    accentBar: "from-pink-500 via-purple-500 to-cyan-500",
    badge:
      "bg-pink-100 text-pink-700 border-pink-200 dark:bg-pink-950/70 dark:text-pink-300 dark:border-pink-800",
    iconBox:
      "bg-gradient-to-br from-pink-500 to-cyan-500 text-white shadow-pink-500/25",
    cta: "bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white shadow-pink-500/25",
    codeBox:
      "border-pink-300 bg-pink-50/70 dark:border-pink-700/80 dark:bg-pink-950/40",
    codeText: "text-pink-800 dark:text-pink-200",
    mobilePill:
      "bg-gradient-to-r from-pink-500 to-purple-600 text-white shadow-pink-900/25",
  },
  independence: {
    accentBar: "from-orange-500 via-slate-300 to-emerald-600",
    badge:
      "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/70 dark:text-orange-300 dark:border-orange-800",
    iconBox:
      "bg-gradient-to-br from-orange-500 to-emerald-600 text-white shadow-orange-500/25",
    cta: "bg-gradient-to-r from-orange-500 to-emerald-600 hover:from-orange-600 hover:to-emerald-700 text-white shadow-emerald-500/25",
    codeBox:
      "border-emerald-300 bg-emerald-50/70 dark:border-emerald-700/80 dark:bg-emerald-950/40",
    codeText: "text-emerald-800 dark:text-emerald-200",
    mobilePill:
      "bg-gradient-to-r from-orange-500 to-emerald-600 text-white shadow-emerald-900/25",
  },
  festive: {
    accentBar: "from-rose-500 via-amber-500 to-orange-500",
    badge:
      "bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800",
    iconBox:
      "bg-gradient-to-br from-rose-500 to-amber-500 text-white shadow-rose-500/25",
    cta: "bg-gradient-to-r from-rose-500 to-orange-500 hover:from-rose-600 hover:to-orange-600 text-white shadow-rose-500/25",
    codeBox:
      "border-rose-300 bg-rose-50/70 dark:border-rose-700/80 dark:bg-rose-950/40",
    codeText: "text-rose-800 dark:text-rose-200",
    mobilePill:
      "bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow-rose-900/25",
  },
  sale: {
    accentBar: "from-emerald-500 via-teal-500 to-sky-500",
    badge:
      "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800",
    iconBox:
      "bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-emerald-500/25",
    cta: "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-emerald-500/25",
    codeBox:
      "border-emerald-300 bg-emerald-50/70 dark:border-emerald-700/80 dark:bg-emerald-950/40",
    codeText: "text-emerald-800 dark:text-emerald-200",
    mobilePill:
      "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-emerald-900/25",
  },
  brand: {
    accentBar: "from-sky-500 via-blue-600 to-indigo-600",
    badge:
      "bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800",
    iconBox:
      "bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-sky-500/25",
    cta: "bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 text-white shadow-sky-500/25",
    codeBox:
      "border-sky-300 bg-sky-50/70 dark:border-sky-700/80 dark:bg-sky-950/40",
    codeText: "text-sky-800 dark:text-sky-200",
    mobilePill:
      "bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-sky-900/25",
  },
};

export interface PromoCampaignConfig {
  /** Unique ID per festival campaign (used as dismissal storage key) */
  id: string;
  /** Master switch to turn the popup on/off */
  enabled: boolean;
  /** Visual preset */
  theme: PromoThemePreset;
  /** Optional override for dashboard theme (defaults to `brand` for visual harmony) */
  dashboardTheme?: PromoThemePreset;
  /** Short eyebrow tag */
  badge: string;
  /** Short headline */
  title: string;
  /** Single-line supporting copy */
  subtitle: string;
  /** Numeric discount percentage */
  discountPercent: number;
  /** Promo code validated via /api/promo/validate (exact case match) */
  code: string;
  /** CTA button label */
  ctaLabel: string;
  /** Marketing site destination */
  marketingHref: string;
  /** Logged-in dashboard destination */
  dashboardHref: string;
  /** ISO date when offer starts (inclusive) */
  startsAt?: string;
  /** ISO date when offer automatically stops showing */
  expiresAt?: string;
  /** Toggle visibility on marketing pages */
  showOnMarketing: boolean;
  /** Toggle visibility inside the dashboard */
  showOnDashboard: boolean;
  /** Only show dashboard popup on these routes (keeps analysis pages uncluttered) */
  dashboardAllowedPaths: string[];
  /** Hide dashboard popup for users already on these subscription tiers */
  hideForTiers: string[];
  /** Delay before appearing on marketing pages (ms) */
  marketingDelayMs: number;
  /** Scroll fraction (0-1) that also triggers appearance on marketing pages */
  marketingScrollTrigger: number;
  /** Delay before appearing on dashboard pages (ms) */
  dashboardDelayMs: number;
  /** Days before showing again after the user clicks close */
  dismissCooldownDays: number;
}

export const PROMO_STORAGE_KEYS = {
  dismissedPrefix: "insydz_promo_dismissed_",
  pendingCode: "insydz_pending_promo_code",
} as const;

export const PROMO_EVENT_NAME = "insydz-promo-selected";

/**
 * Active festival campaign.
 * Update only this object when launching a new festival offer.
 */
export const ACTIVE_PROMO: PromoCampaignConfig = {
  id: "new-year-2027-v2",
  enabled: true,
  theme: "newyear",
  dashboardTheme: "brand",
  badge: "New Year Offer",
  title: "Start 2027 with 20% off",
  subtitle: "Limited-time savings on your Insydz plan upgrade.",
  discountPercent: 20,
  code: "NEWYEAR20",
  ctaLabel: "Claim 20% Off",
  marketingHref: "/pricing",
  dashboardHref: "/subscription",
  startsAt: "2026-12-28T00:00:00+05:30",
  expiresAt: "2027-01-07T23:59:59+05:30",
  showOnMarketing: true,
  showOnDashboard: true,
  dashboardAllowedPaths: ["/dashboard", "/overview", "/subscription"],
  hideForTiers: ["enterprise"],
  marketingDelayMs: 800,
  marketingScrollTrigger: 0.15,
  dashboardDelayMs: 1200,
  dismissCooldownDays: 7,
};

/*
 * Example: swap ACTIVE_PROMO with something like this for the next festival:
 *
 * id: "diwali-2027",
 * enabled: true,
 * theme: "diwali",
 * dashboardTheme: "diwali",
 * badge: "Diwali Special",
 * title: "Flat 20% off all plans",
 * subtitle: "Celebrate the festive season with smarter seller insights.",
 * discountPercent: 20,
 * code: "DIWALI20",
 * ctaLabel: "Claim 20% Off",
 * startsAt: "2027-10-25T00:00:00+05:30",
 * expiresAt: "2027-11-02T23:59:59+05:30",
 */

/**
 * Returns true if the promo campaign is enabled and within its active date window.
 */
export function isPromoActiveNow(
  promo: PromoCampaignConfig = ACTIVE_PROMO,
  now: Date = new Date(),
): boolean {
  if (!promo.enabled) return false;

  const nowMs = now.getTime();
  if (promo.startsAt) {
    const startMs = Date.parse(promo.startsAt);
    if (!Number.isNaN(startMs) && nowMs < startMs) return false;
  }
  if (promo.expiresAt) {
    const endMs = Date.parse(promo.expiresAt);
    if (!Number.isNaN(endMs) && nowMs > endMs) return false;
  }

  return true;
}

/**
 * Formats a friendly short expiry hint when the offer ends within 7 days.
 */
export function getPromoExpiryLabel(
  promo: PromoCampaignConfig = ACTIVE_PROMO,
  now: Date = new Date(),
): string | null {
  if (!promo.expiresAt) return null;
  const endMs = Date.parse(promo.expiresAt);
  if (Number.isNaN(endMs)) return null;

  const diffMs = endMs - now.getTime();
  if (diffMs <= 0) return null;

  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  if (diffMs > sevenDaysMs) return null;

  const endDate = new Date(endMs);
  return `Ends ${endDate.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  })}`;
}

/**
 * Checks whether the user dismissed this campaign within its cooldown window.
 */
export function isPromoDismissed(promo: PromoCampaignConfig = ACTIVE_PROMO): boolean {
  if (typeof window === "undefined") return true;
  try {
    const key = `${PROMO_STORAGE_KEYS.dismissedPrefix}${promo.id}`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return false;

    const dismissedAt = Number(raw);
    if (!Number.isFinite(dismissedAt)) return false;

    const cooldownMs = Math.max(0, promo.dismissCooldownDays) * 24 * 60 * 60 * 1000;
    return Date.now() - dismissedAt < cooldownMs;
  } catch {
    return false;
  }
}

/**
 * Stores dismissal timestamp for the current campaign ID.
 */
export function dismissPromo(promo: PromoCampaignConfig = ACTIVE_PROMO): void {
  if (typeof window === "undefined") return;
  try {
    const key = `${PROMO_STORAGE_KEYS.dismissedPrefix}${promo.id}`;
    window.localStorage.setItem(key, String(Date.now()));
  } catch {
    // ignore storage errors (e.g. private browsing restrictions)
  }
}

/**
 * Saves the selected promo code so checkout can auto-apply it.
 */
export function savePendingPromoCode(code: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROMO_STORAGE_KEYS.pendingCode, code.trim());
    window.dispatchEvent(
      new CustomEvent(PROMO_EVENT_NAME, { detail: { code: code.trim() } }),
    );
  } catch {
    // ignore storage errors
  }
}
