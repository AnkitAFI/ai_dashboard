"use client";

export interface AttributionPayload {
  channel?: string | null;
  sub_channel?: string | null;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_content?: string | null;
  utm_term?: string | null;
  gclid?: string | null;
  gbraid?: string | null;
  wbraid?: string | null;
  gclid_captured_at?: string | null;
  fbclid?: string | null;
  referrer_url?: string | null;
  landing_page?: string | null;
  first_touch_at?: string | null;
  raw_params?: Record<string, string> | null;
}

interface StoredGclidData {
  gclid?: string | null;
  gbraid?: string | null;
  wbraid?: string | null;
  gclid_captured_at: string;
}

const GCLID_COOKIE_NAME = "_insydz_gclid";
const ATTR_COOKIE_NAME = "_insydz_attr";
const GCLID_STORAGE_KEY = "insydz_gclid";
const FIRST_TOUCH_STORAGE_KEY = "insydz_first_touch";
const NINETY_DAYS_SECONDS = 90 * 24 * 60 * 60;
const NINETY_DAYS_MS = NINETY_DAYS_SECONDS * 1000;

function getCookieDomain(): string {
  if (typeof window === "undefined") return "";
  const host = window.location.hostname.toLowerCase();
  if (host === "insydz.com" || host.endsWith(".insydz.com")) {
    return "; domain=.insydz.com";
  }
  return "";
}

function setFirstPartyCookie(name: string, value: string, maxAgeSeconds: number) {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  try {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    const domain = getCookieDomain();
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax${domain}${secure}`;
  } catch {
    // Non-critical if cookies are blocked
  }
}

function readCookieJson<T>(name: string): T | null {
  if (typeof document === "undefined") return null;
  try {
    const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    if (!match) return null;
    return JSON.parse(decodeURIComponent(match[1])) as T;
  } catch {
    return null;
  }
}

function readStorageJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeStorageJson(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota / privacy mode errors
  }
}

function isExpired(isoDate?: string | null): boolean {
  if (!isoDate) return false;
  const ms = Date.parse(isoDate);
  if (Number.isNaN(ms)) return false;
  return Date.now() - ms > NINETY_DAYS_MS;
}

function getExternalReferrerHost(referrerUrl: string): string {
  if (!referrerUrl) return "";
  try {
    const refUrl = new URL(referrerUrl);
    const refHost = refUrl.hostname.toLowerCase();
    const curHost = window.location.hostname.toLowerCase();
    if (
      refHost === curHost ||
      refHost === "insydz.com" ||
      refHost.endsWith(".insydz.com")
    ) {
      return "";
    }
    return refHost;
  } catch {
    return "";
  }
}

function classifyChannel(params: {
  utm_source?: string | null;
  utm_medium?: string | null;
  gclid?: string | null;
  gbraid?: string | null;
  wbraid?: string | null;
  fbclid?: string | null;
  referrerHost: string;
}): { channel: string; sub_channel: string } {
  const { utm_source, utm_medium, gclid, gbraid, wbraid, fbclid, referrerHost } = params;

  if (utm_source) {
    return {
      channel: utm_source.trim().toLowerCase().slice(0, 100),
      sub_channel: (utm_medium || "unknown").trim().toLowerCase().slice(0, 100),
    };
  }

  if (gclid || gbraid || wbraid) {
    return { channel: "google", sub_channel: "cpc" };
  }

  if (fbclid) {
    return {
      channel: referrerHost.includes("instagram") ? "instagram" : "facebook",
      sub_channel: "social_or_ad",
    };
  }

  if (referrerHost.includes("instagram.")) {
    return { channel: "instagram", sub_channel: "organic" };
  }
  if (referrerHost.includes("facebook.") || referrerHost === "fb.com" || referrerHost.endsWith(".fb.com")) {
    return { channel: "facebook", sub_channel: "organic" };
  }
  if (referrerHost.includes("google.")) {
    return { channel: "google", sub_channel: "organic" };
  }
  if (referrerHost.includes("youtube.") || referrerHost === "youtu.be") {
    return { channel: "youtube", sub_channel: "organic" };
  }
  if (referrerHost) {
    return { channel: referrerHost.slice(0, 100), sub_channel: "referral" };
  }

  return { channel: "direct", sub_channel: "none" };
}

/**
 * Captures Google click IDs (last-click wins, 90 days) and multi-channel attribution
 * into first-party cookies on .insydz.com and localStorage.
 */
export function captureAttributionFromUrl(): void {
  if (typeof window === "undefined") return;

  try {
    const search = new URLSearchParams(window.location.search);
    const nowIso = new Date().toISOString();

    const gclid = search.get("gclid")?.trim() || null;
    const gbraid = search.get("gbraid")?.trim() || null;
    const wbraid = search.get("wbraid")?.trim() || null;

    // 1. Google Ads Click ID capture (last click wins, 90-day cookie on .insydz.com)
    if (gclid || gbraid || wbraid) {
      const clickPayload: StoredGclidData = {
        gclid,
        gbraid,
        wbraid,
        gclid_captured_at: nowIso,
      };
      const serialized = JSON.stringify(clickPayload);
      setFirstPartyCookie(GCLID_COOKIE_NAME, serialized, NINETY_DAYS_SECONDS);
      writeStorageJson(GCLID_STORAGE_KEY, clickPayload);
    }

    // 2. General multi-channel attribution (UTMs, fbclid, referrer, landing_page)
    const utmSource = search.get("utm_source")?.trim() || null;
    const utmMedium = search.get("utm_medium")?.trim() || null;
    const utmCampaign = search.get("utm_campaign")?.trim() || null;
    const utmContent = search.get("utm_content")?.trim() || null;
    const utmTerm = search.get("utm_term")?.trim() || null;
    const fbclid = search.get("fbclid")?.trim() || null;

    const rawReferrer = typeof document !== "undefined" ? document.referrer || "" : "";
    const referrerHost = getExternalReferrerHost(rawReferrer);
    const externalReferrer = referrerHost ? rawReferrer.slice(0, 1000) : null;

    const extraParams: Record<string, string> = {};
    search.forEach((val, key) => {
      if (
        key.startsWith("utm_") ||
        ["gclid", "gbraid", "wbraid", "fbclid", "ref", "ad_id", "campaign_id"].includes(key)
      ) {
        extraParams[key] = val.slice(0, 255);
      }
    });

    const { channel, sub_channel } = classifyChannel({
      utm_source: utmSource,
      utm_medium: utmMedium,
      gclid,
      gbraid,
      wbraid,
      fbclid,
      referrerHost,
    });

    const existingAttr =
      readCookieJson<AttributionPayload>(ATTR_COOKIE_NAME) ||
      readStorageJson<AttributionPayload>(FIRST_TOUCH_STORAGE_KEY);

    const hasValidExisting =
      existingAttr && !isExpired(existingAttr.first_touch_at);
    const hasSignal = Boolean(
      utmSource || gclid || gbraid || wbraid || fbclid || externalReferrer
    );

    // Last-click wins on external signals (UTMs, click IDs, external referrers);
    // internal navigation and direct returns never overwrite an existing valid source.
    if (!hasValidExisting || hasSignal) {
      const landingPage = (window.location.pathname + window.location.search).slice(0, 1000);
      const attrPayload: AttributionPayload = {
        channel,
        sub_channel,
        utm_source: utmSource,
        utm_medium: utmMedium,
        utm_campaign: utmCampaign,
        utm_content: utmContent,
        utm_term: utmTerm,
        fbclid,
        referrer_url: externalReferrer,
        landing_page: landingPage,
        first_touch_at: nowIso,
        raw_params: Object.keys(extraParams).length > 0 ? extraParams : null,
      };
      setFirstPartyCookie(ATTR_COOKIE_NAME, JSON.stringify(attrPayload), NINETY_DAYS_SECONDS);
      writeStorageJson(FIRST_TOUCH_STORAGE_KEY, attrPayload);
    }
  } catch {
    // Never disrupt page rendering
  }
}

/**
 * Returns combined attribution + latest valid click ID (within 90 days) to attach to signup.
 */
export function getAttributionPayload(): AttributionPayload | undefined {
  if (typeof window === "undefined") return undefined;

  try {
    const attr =
      readCookieJson<AttributionPayload>(ATTR_COOKIE_NAME) ||
      readStorageJson<AttributionPayload>(FIRST_TOUCH_STORAGE_KEY) ||
      {};

    const storedClick =
      readCookieJson<StoredGclidData>(GCLID_COOKIE_NAME) ||
      readStorageJson<StoredGclidData>(GCLID_STORAGE_KEY);

    const validClick =
      storedClick && !isExpired(storedClick.gclid_captured_at)
        ? storedClick
        : null;

    const merged: AttributionPayload = {
      ...attr,
      gclid: validClick?.gclid || attr.gclid || null,
      gbraid: validClick?.gbraid || attr.gbraid || null,
      wbraid: validClick?.wbraid || attr.wbraid || null,
      gclid_captured_at: validClick?.gclid_captured_at || attr.gclid_captured_at || null,
    };

    const hasAnyValue = Object.values(merged).some((v) => v !== null && v !== undefined && v !== "");
    return hasAnyValue ? merged : undefined;
  } catch {
    return undefined;
  }
}
