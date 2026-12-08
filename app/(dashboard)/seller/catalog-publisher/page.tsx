"use client";

import { useState, useEffect, useRef } from "react";
import { API_BASE_URL } from "@/lib/config";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/hooks/use-toast";
import { sanitizeApiError } from "@/lib/sanitize-error";
import { useTheme } from "next-themes";
import { useSidebar } from "@/components/layout/sidebar-context";
import {
  Menu,
  PackagePlus,
  AlertTriangle,
  Loader2,
  Crown,
  Search,
  CheckCircle2,
  Clock,
  CalendarClock,
  ShieldCheck,
  Image as ImageIcon,
  Calculator,
  Sparkles,
  Trash2,
  Edit3,
  Plus,
  ArrowRight,
  BookmarkCheck,
  History,
  Info,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type WorkspaceTab = "create" | "catalog" | "scheduled" | "profiles";
type ListingMode = "OFFER_ONLY" | "NEW_PRODUCT";

const INITIAL_FORM_DATA: Record<string, any> = {
  condition_type: "new_new",
  fulfillment_channel: "FBA",
  quantity: 10,
  handling_time: 2,
  country_of_origin: "India",
  product_tax_code: "A_GEN_STANDARD",
  bullet_point: ["", "", ""],
};

type VariationAxis = { attr: string; label: string; value_type?: string; options?: { value: string; label: string }[] };

const AXIS_PLACEHOLDERS: Record<string, string> = {
  size: "e.g. M, L, XL or 500 g, 1 kg",
  color: "e.g. Black, White, Blue",
  flavor: "e.g. Chocolate, Vanilla, Mango",
  scent: "e.g. Lavender, Rose, Sandalwood",
  material: "e.g. Cotton, Steel, Wood",
  pattern: "e.g. Solid, Striped, Floral",
  style: "e.g. Classic, Modern",
  number_of_items: "e.g. 1, 2, 4",
};

function getActiveVariationAxes(wizardSchema: any, themeValue: string): VariationAxis[] {
  const found = (wizardSchema?.variation_themes || []).find((vt: any) => vt.value === themeValue);
  if (found?.axes && Array.isArray(found.axes) && found.axes.length > 0) {
    return found.axes;
  }
  const normalized = (themeValue || "").trim().toUpperCase().replace(/_AND_/g, "/");
  const parts = normalized.split("/").map((p) => p.trim()).filter(Boolean);
  const aliasMap: Record<string, VariationAxis> = {
    COLOR: { attr: "color", label: "Color" },
    COLOR_NAME: { attr: "color", label: "Color" },
    SIZE: { attr: "size", label: "Size" },
    SIZE_NAME: { attr: "size", label: "Size" },
    FLAVOR: { attr: "flavor", label: "Flavor" },
    FLAVOR_NAME: { attr: "flavor", label: "Flavor" },
    SCENT: { attr: "scent", label: "Scent / Fragrance" },
    SCENT_NAME: { attr: "scent", label: "Scent / Fragrance" },
    STYLE: { attr: "style", label: "Style" },
    STYLE_NAME: { attr: "style", label: "Style" },
    PATTERN: { attr: "pattern", label: "Pattern" },
    PATTERN_NAME: { attr: "pattern", label: "Pattern" },
    MATERIAL: { attr: "material", label: "Material" },
    MATERIAL_NAME: { attr: "material", label: "Material" },
    ITEM_PACKAGE_QUANTITY: { attr: "number_of_items", label: "Pack Size (Items)", value_type: "int" },
    NUMBER_OF_ITEMS: { attr: "number_of_items", label: "Pack Size (Items)", value_type: "int" },
  };
  const seen = new Set<string>();
  const out: VariationAxis[] = [];
  for (const part of parts) {
    const mapped = aliasMap[part] || {
      attr: part.toLowerCase().replace(/_name$/, ""),
      label: part.replace(/_NAME$/, "").replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase()),
    };
    if (!seen.has(mapped.attr)) {
      seen.add(mapped.attr);
      out.push(mapped);
    }
  }
  return out.length > 0 ? out : [{ attr: "size", label: "Size" }, { attr: "color", label: "Color" }];
}

const ALREADY_RENDERED_STEP_FIELDS = new Set([
  "item_name",
  "brand",
  "manufacturer",
  "packer_contact_information",
  "importer_contact_information",
  "country_of_origin",
  "externally_assigned_product_identifier",
  "product_description",
  "bullet_point",
  "generic_keyword",
  "variation_theme",
  "condition_type",
  "purchasable_offer",
  "maximum_retail_price",
  "list_price",
  "fulfillment_availability",
  "product_tax_code",
  "hsn_code",
]);

const INDIAN_GST_PRESETS: { value: string; label: string }[] = [
  { value: "A_GEN_STANDARD", label: "Standard GST (Usually 18% — Most Products)" },
  { value: "A_GEN_REDUCED", label: "Reduced GST (Usually 12%)" },
  { value: "A_GEN_SUPERREDUCED", label: "Low GST (Usually 5%)" },
  { value: "A_GEN_LUXURY", label: "Higher GST (28%)" },
  { value: "A_GEN_NOTAX", label: "0% GST (Tax-Exempt Goods)" },
];

function getDynamicRequiredFields(wizardSchema: any): any[] {
  if (!wizardSchema?.groups) return [];
  const all = [
    ...(wizardSchema.groups.identity || []),
    ...(wizardSchema.groups.catalog || []),
    ...(wizardSchema.groups.offer || []),
  ];
  const seen = new Set<string>();
  const out: any[] = [];
  for (const f of all) {
    if (!f?.required || ALREADY_RENDERED_STEP_FIELDS.has(f.name) || seen.has(f.name)) continue;
    seen.add(f.name);
    out.push(f);
  }
  return out;
}

function formatIST(isoStr?: string | null): string {
  if (!isoStr) return "—";
  try {
    return (
      new Date(isoStr).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }) + " IST"
    );
  } catch {
    return "—";
  }
}

function defaultScheduleInputValue(): string {
  const d = new Date(Date.now() + 30 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function scheduleStatusLabel(status: string): { label: string; colorClass: string } {
  switch (status) {
    case "PENDING":
      return { label: "Waiting", colorClass: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300" };
    case "PROCESSING":
    case "SUBMITTED_FEED":
      return { label: "Sent to Amazon", colorClass: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300" };
    case "PUBLISHED":
      return { label: "Live on Amazon", colorClass: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300" };
    case "CANCELLED_TIER_EXPIRED":
      return { label: "Paused — Upgrade Plan", colorClass: "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300" };
    case "CANCELLED":
      return { label: "Cancelled", colorClass: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400" };
    default:
      return { label: "Needs Fix", colorClass: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300" };
  }
}

function submissionStatusLabel(status: string): { label: string; colorClass: string } {
  switch (status) {
    case "ACCEPTED":
    case "DONE":
      return { label: "Accepted by Amazon", colorClass: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300" };
    case "IN_PROGRESS":
      return { label: "Amazon Processing", colorClass: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300" };
    default:
      return { label: "Needs Attention", colorClass: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300" };
  }
}

export default function ProductListerPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { resolvedTheme } = useTheme();
  const { toggle } = useSidebar();
  const isDark = resolvedTheme === "dark";

  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isPremiumRequired, setIsPremiumRequired] = useState(false);

  const [accounts, setAccounts] = useState<any[]>([]);
  const [selectedSpId, setSelectedSpId] = useState("");
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("create");

  // KPI & Saved Workspace State (PostgreSQL)
  const [summary, setSummary] = useState({ drafts_count: 0, scheduled_count: 0, published_30d: 0, needs_attention_count: 0 });
  const [drafts, setDrafts] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);

  // Wizard State (Tab 1)
  const [listingMode, setListingMode] = useState<ListingMode>("NEW_PRODUCT");
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [activeDraftId, setActiveDraftId] = useState<number | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Step 1: Catalog / Category Lookup
  const [catalogQuery, setCatalogQuery] = useState("");
  const [catalogSearchType, setCatalogSearchType] = useState<"ASIN" | "GTIN" | "KEYWORD">("KEYWORD");
  const [catalogResults, setCatalogResults] = useState<any[]>([]);
  const [selectedAsin, setSelectedAsin] = useState("");
  const [eligibilityInfo, setEligibilityInfo] = useState<any>(null);

  const [categoryQuery, setCategoryQuery] = useState("");
  const [categoryOptions, setCategoryOptions] = useState<any[]>([]);
  const [selectedProductType, setSelectedProductType] = useState("");
  const [wizardSchema, setWizardSchema] = useState<any>(null);

  // Form Data
  const [sku, setSku] = useState("");
  const [formData, setFormData] = useState<Record<string, any>>({ ...INITIAL_FORM_DATA, bullet_point: ["", "", ""] });
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);
  const [pastedImageUrl, setPastedImageUrl] = useState("");
  const [keywordStats, setKeywordStats] = useState<any>(null);

  // Variations Matrix (Optional for Brand-New Products — adapts dynamically to category)
  const [useVariations, setUseVariations] = useState(false);
  const [variationTheme, setVariationTheme] = useState("");
  const [varAxisInputs, setVarAxisInputs] = useState<Record<string, string>>({});
  const [variationRows, setVariationRows] = useState<any[]>([]);

  // Step 4: Fees, Competitor Prices, Dry-Run, Schedule
  const [referenceAsin, setReferenceAsin] = useState("");
  const [feeEstimate, setFeeEstimate] = useState<any>(null);
  const [competitorPricing, setCompetitorPricing] = useState<any>(null);
  const [dryRunResult, setDryRunResult] = useState<any>(null);
  const [schedulePickerOpen, setSchedulePickerOpen] = useState(false);
  const [scheduleDateTime, setScheduleDateTime] = useState(defaultScheduleInputValue);

  // Tab 2: My Live Catalog (Direct On-Demand SP-API)
  const [liveItems, setLiveItems] = useState<any[]>([]);
  const [liveSearchQuery, setLiveSearchQuery] = useState("");
  const [liveSearchBy, setLiveSearchBy] = useState<"AUTO" | "SKU" | "ASIN">("AUTO");
  const [liveNextToken, setLiveNextToken] = useState<string | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveLoadedOnce, setLiveLoadedOnce] = useState(false);
  const [editDrawerItem, setEditDrawerItem] = useState<any>(null);
  const [editScheduleMode, setEditScheduleMode] = useState(false);
  const [editScheduleTime, setEditScheduleTime] = useState(defaultScheduleInputValue);

  // Tab 3: Reschedule Dialog
  const [rescheduleTarget, setRescheduleTarget] = useState<any>(null);
  const [rescheduleTime, setRescheduleTime] = useState(defaultScheduleInputValue);

  // Tab 4: New Saved Profile Modal
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState("");
  const [newTemplateDefaults, setNewTemplateDefaults] = useState<Record<string, any>>({
    brand: "",
    manufacturer: "",
    packer_contact_information: "",
    importer_contact_information: "",
    country_of_origin: "India",
    product_tax_code: "A_GEN_STANDARD",
    fulfillment_channel: "FBA",
    handling_time: 2,
  });

  const searchAbortRef = useRef<AbortController | null>(null);
  const selectedSpIdRef = useRef<string>("");

  const resetStoreWorkspaceState = () => {
    if (searchAbortRef.current) searchAbortRef.current.abort();
    setSummary({ drafts_count: 0, scheduled_count: 0, published_30d: 0, needs_attention_count: 0 });
    setDrafts([]);
    setTemplates([]);
    setSchedules([]);
    setSubmissions([]);
    setActiveDraftId(null);
    setListingMode("NEW_PRODUCT");
    setWizardStep(1);
    setCatalogQuery("");
    setCatalogResults([]);
    setSelectedAsin("");
    setEligibilityInfo(null);
    setCategoryQuery("");
    setCategoryOptions([]);
    setSelectedProductType("");
    setWizardSchema(null);
    setSku("");
    setFormData({ ...INITIAL_FORM_DATA, bullet_point: ["", "", ""] });
    setMediaUrls([]);
    setPastedImageUrl("");
    setKeywordStats(null);
    setUseVariations(false);
    setVariationTheme("");
    setVarAxisInputs({});
    setVariationRows([]);
    setReferenceAsin("");
    setFeeEstimate(null);
    setCompetitorPricing(null);
    setDryRunResult(null);
    setSchedulePickerOpen(false);
    setLiveItems([]);
    setLiveSearchQuery("");
    setLiveSearchBy("AUTO");
    setLiveNextToken(null);
    setLiveLoadedOnce(false);
    setEditDrawerItem(null);
    setRescheduleTarget(null);
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    selectedSpIdRef.current = selectedSpId;
  }, [selectedSpId]);

  useEffect(() => {
    setAccounts([]);
    setSelectedSpId("");
    selectedSpIdRef.current = "";
    resetStoreWorkspaceState();
    fetchAccounts();
  }, [user?.id]);

  useEffect(() => {
    if (!selectedSpId) return;
    const tier = (user?.subscriptionTier || "free").toLowerCase();
    if (!["premium", "enterprise", "trial"].includes(tier)) {
      setIsPremiumRequired(true);
      setLoading(false);
      return;
    }
    setIsPremiumRequired(false);
    loadWorkspaceData(selectedSpId);
  }, [selectedSpId, user?.subscriptionTier]);

  useEffect(() => {
    if (activeTab === "catalog" && selectedSpId && !isPremiumRequired && !liveLoadedOnce) {
      loadLiveCatalog(selectedSpId, "", null);
    }
  }, [activeTab, selectedSpId, isPremiumRequired, liveLoadedOnce]);

  const fetchAccounts = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/amazon-sp-api/status`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setAccounts(data.accounts || []);
        if (data.accounts?.length > 0) {
          const firstId = data.accounts[0].selling_partner_id;
          selectedSpIdRef.current = firstId;
          setSelectedSpId(firstId);
        }
      }
    } catch {
      toast({ title: "Could not load store", description: "Please check your internet connection.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const loadWorkspaceData = async (spId: string) => {
    setLoading(true);
    try {
      const [sumRes, draftsRes, tmplRes, schedRes, subRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/amazon-sp-api/listings/${spId}/summary`, { credentials: "include" }),
        fetch(`${API_BASE_URL}/api/amazon-sp-api/listings/${spId}/drafts`, { credentials: "include" }),
        fetch(`${API_BASE_URL}/api/amazon-sp-api/listings/${spId}/templates`, { credentials: "include" }),
        fetch(`${API_BASE_URL}/api/amazon-sp-api/listings/${spId}/schedules`, { credentials: "include" }),
        fetch(`${API_BASE_URL}/api/amazon-sp-api/listings/${spId}/submissions`, { credentials: "include" }),
      ]);

      if (selectedSpIdRef.current !== spId) return;
      if (sumRes.status === 403) {
        setIsPremiumRequired(true);
        return;
      }
      if (sumRes.ok) setSummary(await sumRes.json());
      if (draftsRes.ok) setDrafts((await draftsRes.json()).drafts || []);
      if (tmplRes.ok) setTemplates((await tmplRes.json()).templates || []);
      if (schedRes.ok) setSchedules((await schedRes.json()).schedules || []);
      if (subRes.ok) setSubmissions((await subRes.json()).submissions || []);
    } catch {
      if (selectedSpIdRef.current === spId) {
        toast({ title: "Could not load workspace", description: "Please try again in a moment.", variant: "destructive" });
      }
    } finally {
      if (selectedSpIdRef.current === spId) setLoading(false);
    }
  };

  const formatSafeUserError = (status: number, detail: any, fallbackErr: string): string => {
    const rawText = typeof detail === "string" ? detail : Array.isArray(detail) ? detail.map((x) => x?.msg || "").join(" ") : "";

    if (status === 401) {
      return "Your session or Amazon store connection needs to be refreshed. Please check Amazon Store Setup.";
    }
    if (status === 403) {
      if (rawText.includes("upgrade_required")) {
        setIsPremiumRequired(true);
        return "This feature is available for Premium and Enterprise plans.";
      }
      return "Please connect your Amazon Seller account first.";
    }
    if (status === 422 || Array.isArray(detail)) {
      const joined = JSON.stringify(detail || "").toLowerCase();
      if (joined.includes("price") || joined.includes("mrp")) {
        return "Please enter a valid Selling Price and MRP greater than ₹0.";
      }
      if (joined.includes("scheduled_at")) {
        return "Please choose a valid date and time at least 5 minutes from now.";
      }
      if (joined.includes("keywords")) {
        return "Please enter at least 2 letters to search.";
      }
      return fallbackErr;
    }

    const cleaned = sanitizeApiError(detail, fallbackErr);
    const hasTechnicalLeak = /traceback|exception|sqlalchemy|psycopg|asyncpg|redis|httpx|pydantic|boto|cloudflare|lwa|sp-api|sellingpartner|internal server|database error|upgrade_required|keyerror|typeerror|valueerror|attributeerror|\{|\}|\[object/i.test(cleaned);
    if (hasTechnicalLeak || (status >= 500 && status !== 503 && status !== 502)) {
      return fallbackErr;
    }
    return cleaned;
  };

  const apiCall = async (url: string, options: RequestInit, fallbackErr: string) => {
    let res: Response;
    try {
      res = await fetch(url, { credentials: "include", ...options });
    } catch (err: any) {
      if (err?.name === "AbortError") throw err;
      throw new Error("Could not connect right now. Please check your internet and try again.");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(formatSafeUserError(res.status, data?.detail, fallbackErr));
    }
    return data;
  };

  // ── Step 1 Actions ─────────────────────────────────────────────────────────
  const handleCatalogSearch = async () => {
    if (catalogQuery.trim().length < 2 || isBusy) return;
    if (searchAbortRef.current) searchAbortRef.current.abort();
    searchAbortRef.current = new AbortController();

    setIsBusy(true);
    try {
      const data = await apiCall(
        `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/catalog/search?q=${encodeURIComponent(catalogQuery)}&search_type=${catalogSearchType}`,
        { signal: searchAbortRef.current.signal },
        "Could not search Amazon products right now."
      );
      setCatalogResults(data.items || []);
    } catch (e: any) {
      if (e.name !== "AbortError") {
        toast({ title: "Search paused", description: e.message, variant: "destructive" });
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleSelectExistingAsin = async (item: any) => {
    setIsBusy(true);
    setSelectedAsin(item.asin);
    setSelectedProductType(item.product_type || "");
    setEligibilityInfo(null);
    try {
      const [elig, det] = await Promise.all([
        apiCall(
          `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/restrictions/${item.asin}`,
          {},
          "Could not check selling approval right now."
        ),
        apiCall(
          `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/catalog/item/${item.asin}`,
          {},
          "Could not load product details."
        ),
      ]);
      setEligibilityInfo(elig);
      if (det.product_type) {
        setSelectedProductType(det.product_type);
        await fetchCategorySchema(det.product_type, "LISTING_OFFER_ONLY");
      }
      setFormData((prev) => ({
        ...prev,
        item_name: det.title || item.title,
        brand: det.brand || item.brand || prev.brand,
      }));
      if (det.image_url) setMediaUrls([det.image_url]);
      setReferenceAsin(item.asin);
    } catch (e: any) {
      toast({ title: "Could not check product", description: e.message, variant: "destructive" });
    } finally {
      setIsBusy(false);
    }
  };

  const handleCategorySearch = async () => {
    if (categoryQuery.trim().length < 2 || isBusy) return;
    setIsBusy(true);
    try {
      const data = await apiCall(
        `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/product-types/search?keywords=${encodeURIComponent(categoryQuery)}`,
        {},
        "Could not search Amazon product categories right now."
      );
      setCategoryOptions(data.product_types || []);
    } catch (e: any) {
      toast({ title: "Category lookup failed", description: e.message, variant: "destructive" });
    } finally {
      setIsBusy(false);
    }
  };

  const fetchCategorySchema = async (productType: string, reqMode: "LISTING" | "LISTING_OFFER_ONLY") => {
    setIsBusy(true);
    try {
      const data = await apiCall(
        `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/product-types/${encodeURIComponent(productType)}/schema?requirements=${reqMode}`,
        {},
        "Could not load category rules right now."
      );
      setWizardSchema(data);
      if (data.variation_themes?.length > 0) {
        setVariationTheme(data.variation_themes[0].value);
      }
    } catch (e: any) {
      toast({ title: "Could not load category form", description: e.message, variant: "destructive" });
    } finally {
      setIsBusy(false);
    }
  };

  const applyTemplateToForm = (tmplId: string) => {
    const t = templates.find((x) => String(x.id) === tmplId);
    if (!t) return;
    setFormData((prev) => ({ ...prev, ...(t.defaults || {}) }));
    toast({ title: "Profile Applied", description: `Filled company details from "${t.template_name}".` });
  };

  // ── Step 2 Actions ─────────────────────────────────────────────────────────
  const handleOptimizeKeywords = async () => {
    if (isBusy) return;
    try {
      const res = await apiCall(
        `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/keywords/optimize`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: formData.item_name || "",
            brand: formData.brand || "",
            bullets: formData.bullet_point || [],
            raw_keywords: formData.generic_keyword || "",
            max_bytes: 250,
          }),
        },
        "Could not clean keywords."
      );
      setFormData((prev) => ({ ...prev, generic_keyword: res.optimized_keywords }));
      setKeywordStats(res);
      toast({ title: "Keywords Cleaned", description: `${res.used_bytes} / ${res.max_bytes} limit used.` });
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };

  const generateVariationGrid = () => {
    const axes = getActiveVariationAxes(wizardSchema, variationTheme);
    const axisLists = axes.map((ax) => {
      const vals = (varAxisInputs[ax.attr] || "")
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
      return vals.length > 0 ? vals : [];
    });

    if (axisLists.some((l) => l.length === 0)) {
      toast({
        title: "Enter Variant Values",
        description: `Please enter at least one value for ${axes.map((a) => a.label).join(" and ")}.`,
        variant: "destructive",
      });
      return;
    }

    let combos: Record<string, string>[] = [{}];
    for (let i = 0; i < axes.length; i++) {
      const attr = axes[i].attr;
      const next: Record<string, string>[] = [];
      for (const existing of combos) {
        for (const val of axisLists[i]) {
          next.push({ ...existing, [attr]: val });
        }
      }
      combos = next;
    }

    if (combos.length > 100) {
      toast({
        title: "Too Many Variants",
        description: "Maximum 100 variants can be sent together in one batch.",
        variant: "destructive",
      });
      combos = combos.slice(0, 100);
    }

    const baseSku = (sku || "ITEM").trim();
    const basePrice = Number(formData.price || 499);
    const baseMrp = Number(formData.mrp || 999);

    const rows = combos.map((combo) => {
      const suffix = axes
        .map((ax) => combo[ax.attr])
        .filter(Boolean)
        .join("-")
        .toUpperCase()
        .replace(/[^A-Z0-9-]+/g, "");
      return {
        sku: suffix ? `${baseSku}-${suffix}` : baseSku,
        color: combo.color || undefined,
        size: combo.size || undefined,
        variant_attributes: combo,
        external_id: "",
        external_id_type: "ean",
        price: basePrice,
        mrp: baseMrp,
        quantity: Number(formData.quantity || 10),
      };
    });
    setVariationRows(rows);
  };

  // ── Step 3 Actions ─────────────────────────────────────────────────────────
  const handleImageFileUpload = async (file: File | undefined, isMain: boolean) => {
    if (!file || isBusy) return;
    setIsBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("is_main_image", String(isMain));
      const data = await apiCall(
        `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/images/validate`,
        { method: "POST", body: fd },
        "Could not upload photo. Please try a different image."
      );
      setMediaUrls((prev) => (isMain ? [data.url, ...prev.slice(1)] : [...prev, data.url]));
      toast({ title: "Photo Verified & Added", description: `${data.width}×${data.height} px • Zoom & Background checks passed.` });
    } catch (e: any) {
      toast({ title: "Photo Check", description: e?.message || "Could not upload photo right now.", variant: "destructive" });
    } finally {
      setIsBusy(false);
    }
  };

  // ── Step 4 Actions (Fees, Competitor Prices, Save, Validate, Publish, Schedule) ──
  const handleCheckFeesAndCompetitors = async () => {
    const targetAsin = (selectedAsin || referenceAsin).trim().toUpperCase();
    const priceNum = Number(formData.price || 0);
    if (!targetAsin || priceNum <= 0 || isBusy) {
      toast({ title: "Price & Reference Needed", description: "Enter a selling price and choose an Amazon product (or reference product) to estimate fees.", variant: "destructive" });
      return;
    }
    setIsBusy(true);
    try {
      const [fees, offers] = await Promise.all([
        apiCall(
          `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/fees-estimate`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              asin: targetAsin,
              listing_price: priceNum,
              shipping_price: 0,
              is_fba: (formData.fulfillment_channel || "FBA") === "FBA",
            }),
          },
          "Could not calculate estimated Amazon fees right now."
        ),
        apiCall(
          `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/pricing/${targetAsin}`,
          {},
          "Could not check competing seller prices right now."
        ),
      ]);
      setFeeEstimate(fees);
      setCompetitorPricing(offers);
    } catch (e: any) {
      toast({ title: "Could not load estimate", description: e.message, variant: "destructive" });
    } finally {
      setIsBusy(false);
    }
  };

  const saveCurrentDraft = async (): Promise<number | null> => {
    if (!sku.trim() || !selectedProductType.trim()) {
      toast({ title: "Missing Details", description: "Please enter your Product Code (SKU) and choose a Product Category.", variant: "destructive" });
      return null;
    }
    const payloadFormData = {
      ...formData,
      _variation_draft: {
        useVariations,
        variationTheme,
        varAxisInputs,
        variationRows,
      },
    };
    const saved = await apiCall(
      `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/drafts`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sku: sku.trim(),
          asin: selectedAsin || null,
          listing_mode: listingMode,
          product_type: selectedProductType,
          form_data: payloadFormData,
          media_urls: mediaUrls,
        }),
      },
      "Could not save your draft. Please try again."
    );
    setActiveDraftId(saved.id);
    await loadWorkspaceData(selectedSpId);
    return saved.id;
  };

  const handleSaveDraftClick = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const id = await saveCurrentDraft();
      if (id) {
        toast({ title: "Draft Saved", description: `Saved "${sku.trim()}" to your drafts.` });
      }
    } catch (e: any) {
      toast({ title: "Save Failed", description: e.message, variant: "destructive" });
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeleteDraft = async (draftId: number) => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      await apiCall(
        `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/drafts/${draftId}`,
        { method: "DELETE" },
        "Could not delete draft."
      );
      if (activeDraftId === draftId) setActiveDraftId(null);
      toast({ title: "Draft Deleted" });
      await loadWorkspaceData(selectedSpId);
    } catch (e: any) {
      toast({ title: "Delete Failed", description: e.message, variant: "destructive" });
    } finally {
      setIsBusy(false);
    }
  };

  const handleDryRunCheck = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const draftId = await saveCurrentDraft();
      if (!draftId) return;
      const res = await apiCall(
        `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/drafts/${draftId}/validate`,
        { method: "POST" },
        "Could not run pre-check right now. Please try again."
      );
      setDryRunResult(res);
      toast({
        title: res.valid ? "0 Pre-Check Errors Found" : "Details Need Attention",
        description: res.summary,
        variant: res.valid ? "default" : "destructive",
      });
    } catch (e: any) {
      toast({ title: "Pre-Check Notice", description: e.message, variant: "destructive" });
    } finally {
      setIsBusy(false);
    }
  };

  const handlePublishNow = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      if (listingMode === "NEW_PRODUCT" && useVariations && variationRows.length > 0) {
        const res = await apiCall(
          `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/variations/publish`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              parent_sku: sku.trim(),
              product_type: selectedProductType,
              variation_theme: variationTheme,
              base_form_data: formData,
              media_urls: mediaUrls,
              children: variationRows,
            }),
          },
          "Could not send variants to Amazon right now."
        );
        toast({ title: "Sent to Amazon", description: res.message });
        await loadWorkspaceData(selectedSpId);
        setActiveTab("profiles");
        return;
      }

      const draftId = await saveCurrentDraft();
      if (!draftId) return;
      const res = await apiCall(
        `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/drafts/${draftId}/publish`,
        { method: "POST" },
        "Could not publish right now. Please check your details and try again."
      );
      setDryRunResult({ valid: res.status === "ACCEPTED", issues: res.issues || [], summary: res.message });
      toast({ title: res.status === "ACCEPTED" ? "Submitted to Amazon" : "Needs Fix", description: res.message, variant: res.status === "ACCEPTED" ? "default" : "destructive" });
      await loadWorkspaceData(selectedSpId);
    } catch (e: any) {
      toast({ title: "Could not publish", description: e.message, variant: "destructive" });
    } finally {
      setIsBusy(false);
    }
  };

  const handleSchedulePublish = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const isoUtc = new Date(scheduleDateTime).toISOString();
      if (listingMode === "NEW_PRODUCT" && useVariations && variationRows.length > 0) {
        const res = await apiCall(
          `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/variations/schedule`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              parent_sku: sku.trim(),
              product_type: selectedProductType,
              variation_theme: variationTheme,
              base_form_data: formData,
              media_urls: mediaUrls,
              children: variationRows,
              scheduled_at: isoUtc,
              user_timezone: "Asia/Kolkata",
            }),
          },
          "Could not schedule these variants. Please check the time and product details."
        );
        setSchedulePickerOpen(false);
        toast({ title: "Variants Scheduled!", description: `${res.scheduled_count} SKUs queued to go live together at the chosen time.` });
        await loadWorkspaceData(selectedSpId);
        setActiveTab("scheduled");
        return;
      }

      const draftId = await saveCurrentDraft();
      if (!draftId) return;
      await apiCall(
        `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/drafts/${draftId}/schedule`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scheduled_at: isoUtc,
            user_timezone: "Asia/Kolkata",
            action_type: "PUT_LISTING",
          }),
        },
        "Could not schedule this listing. Please verify the date and product details."
      );
      setSchedulePickerOpen(false);
      toast({ title: "Scheduled!", description: "Your product is queued to go live automatically at the chosen time." });
      await loadWorkspaceData(selectedSpId);
      setActiveTab("scheduled");
    } catch (e: any) {
      toast({ title: "Scheduling Blocked", description: e.message, variant: "destructive" });
    } finally {
      setIsBusy(false);
    }
  };

  // ── Tab 2: Live Catalog (Direct On-Demand SP-API) ──────────────────────────
  const loadLiveCatalog = async (spId: string, q: string, pageToken: string | null) => {
    setLiveLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) {
        params.set("q", q.trim());
        params.set("search_by", liveSearchBy);
      }
      if (pageToken) params.set("page_token", pageToken);
      const data = await apiCall(
        `${API_BASE_URL}/api/amazon-sp-api/listings/${spId}/live-items?${params.toString()}`,
        {},
        "Could not load your live Amazon products right now."
      );
      if (selectedSpIdRef.current !== spId) return;
      setLiveItems(data.items || []);
      setLiveNextToken(data.next_page_token || null);
      setLiveLoadedOnce(true);
    } catch (e: any) {
      if (selectedSpIdRef.current === spId) {
        toast({ title: "Catalog Notice", description: e.message, variant: "destructive" });
      }
    } finally {
      if (selectedSpIdRef.current === spId) setLiveLoading(false);
    }
  };

  const openLiveEditModal = async (item: any, asSchedule: boolean) => {
    setEditScheduleMode(asSchedule);
    setLiveLoading(true);
    try {
      const detail = await apiCall(
        `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/live-items/${encodeURIComponent(item.sku)}`,
        {},
        "Could not load product details."
      );
      setEditDrawerItem({ ...detail, originalIssues: item.issues || [] });
    } catch (e: any) {
      toast({ title: "Could not open product", description: e.message, variant: "destructive" });
    } finally {
      setLiveLoading(false);
    }
  };

  const submitLiveEditOrSchedule = async () => {
    if (!editDrawerItem || isBusy) return;
    setIsBusy(true);
    const patchBody = {
      product_type: editDrawerItem.product_type,
      price: editDrawerItem.price ? Number(editDrawerItem.price) : null,
      mrp: editDrawerItem.mrp ? Number(editDrawerItem.mrp) : null,
      quantity: editDrawerItem.quantity !== null && editDrawerItem.quantity !== undefined ? Number(editDrawerItem.quantity) : null,
      fulfillment_channel: editDrawerItem.fulfillment_channel,
      handling_time: editDrawerItem.handling_time ? Number(editDrawerItem.handling_time) : null,
      title: editDrawerItem.title || null,
      description: editDrawerItem.description || null,
      generic_keyword: editDrawerItem.generic_keyword || null,
    };

    try {
      if (editScheduleMode) {
        await apiCall(
          `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/schedules/patch`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sku: editDrawerItem.sku,
              scheduled_at: new Date(editScheduleTime).toISOString(),
              user_timezone: "Asia/Kolkata",
              patch_data: patchBody,
            }),
          },
          "Could not schedule this update."
        );
        toast({ title: "Update Scheduled", description: "Your price/stock change is scheduled." });
        setEditDrawerItem(null);
        await loadWorkspaceData(selectedSpId);
        setActiveTab("scheduled");
      } else {
        const res = await apiCall(
          `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/items/${encodeURIComponent(editDrawerItem.sku)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(patchBody),
          },
          "Could not update this product on Amazon."
        );
        toast({ title: "Sent to Amazon", description: res.message });
        setEditDrawerItem(null);
        await loadLiveCatalog(selectedSpId, liveSearchQuery, null);
      }
    } catch (e: any) {
      toast({ title: "Update Failed", description: e.message, variant: "destructive" });
    } finally {
      setIsBusy(false);
    }
  };

  // ── Tab 3 & 4 Actions ──────────────────────────────────────────────────────
  const handleReschedule = async () => {
    if (!rescheduleTarget || isBusy) return;
    setIsBusy(true);
    try {
      await apiCall(
        `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/schedules/${rescheduleTarget.id}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scheduled_at: new Date(rescheduleTime).toISOString(),
            user_timezone: "Asia/Kolkata",
          }),
        },
        "Could not update scheduled time."
      );
      setRescheduleTarget(null);
      toast({ title: "Time Updated" });
      await loadWorkspaceData(selectedSpId);
    } catch (e: any) {
      toast({ title: "Could not change time", description: e.message, variant: "destructive" });
    } finally {
      setIsBusy(false);
    }
  };

  const handleCancelSchedule = async (id: number) => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      await apiCall(
        `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/schedules/${id}`,
        { method: "DELETE" },
        "Could not cancel scheduled item."
      );
      toast({ title: "Cancelled" });
      await loadWorkspaceData(selectedSpId);
    } catch (e: any) {
      toast({ title: "Cancel Failed", description: e.message, variant: "destructive" });
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateTemplate = async () => {
    if (!newTemplateName.trim() || isBusy) return;
    setIsBusy(true);
    try {
      await apiCall(
        `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/templates`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            template_name: newTemplateName.trim(),
            defaults: newTemplateDefaults,
          }),
        },
        "Could not save profile."
      );
      setTemplateModalOpen(false);
      setNewTemplateName("");
      toast({ title: "Brand Profile Saved" });
      await loadWorkspaceData(selectedSpId);
    } catch (e: any) {
      toast({ title: "Save Failed", description: e.message, variant: "destructive" });
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeleteTemplate = async (id: number) => {
    try {
      await apiCall(
        `${API_BASE_URL}/api/amazon-sp-api/listings/${selectedSpId}/templates/${id}`,
        { method: "DELETE" },
        "Could not delete profile."
      );
      await loadWorkspaceData(selectedSpId);
    } catch (e: any) {
      toast({ title: "Delete Failed", description: e.message, variant: "destructive" });
    }
  };

  if (!mounted) return null;

  if (loading && accounts.length === 0) {
    return (
      <div className="flex h-[80vh] items-center justify-center">
        <Loader2 className="w-10 h-10 animate-spin text-indigo-500" />
      </div>
    );
  }

  const demoPreviewTrigger = (
    <div className="absolute top-4 right-4 z-20">
      <Dialog>
        <DialogTrigger asChild>
          <button
            type="button"
            className={`flex items-center justify-center w-8 h-8 rounded-full transition-colors shadow-sm ${
              isDark
                ? "bg-slate-800/60 hover:bg-slate-800/90 text-indigo-400"
                : "bg-white/60 hover:bg-white/90 text-indigo-600"
            }`}
            title="See what it looks like after connecting"
            aria-label="Preview Amazon Listing Tool"
          >
            <Info className="w-5 h-5" />
          </button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-4xl p-0 overflow-hidden border-0 bg-transparent shadow-2xl">
          <DialogTitle className="sr-only">Amazon Listing Tool Preview</DialogTitle>
          <DialogDescription className="sr-only">
            Preview of the Amazon Listing Tool workspace.
          </DialogDescription>
          <div className="relative rounded-xl overflow-hidden bg-white dark:bg-slate-900">
            <img
              src="/amazon-listing-tool-dashboard.png"
              alt="Amazon Listing Tool Preview"
              className="w-full h-auto object-cover"
            />
            <div className="absolute inset-0 ring-1 ring-inset ring-black/10 rounded-xl" />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-transparent max-w-7xl mx-auto w-full pb-12">
      {/* Header */}
      <header className={`bg-transparent border-b pb-4 mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${isDark ? "border-indigo-900/50" : "border-indigo-100/80"}`}>
        <div className="flex items-center gap-3">
          <button onClick={toggle} className={`lg:hidden p-2 rounded-xl mr-1 shadow-sm ${isDark ? "bg-slate-800 hover:bg-slate-700" : "bg-indigo-50 hover:bg-indigo-100"}`}>
            <Menu className={`w-5 h-5 ${isDark ? "text-indigo-400" : "text-indigo-900"}`} />
          </button>
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-inner shrink-0 ${isDark ? "bg-gradient-to-br from-indigo-900/50 to-purple-900/50" : "bg-gradient-to-br from-indigo-100 to-purple-100"}`}>
            <PackagePlus className={`w-6 h-6 ${isDark ? "text-indigo-400" : "text-indigo-600"}`} />
          </div>
          <div>
            <h1 className="page-title">Amazon Listing Tool</h1>
            <p className="page-subtitle">List products on Amazon, upload variants, check fees, and schedule launches from one place.</p>
          </div>
        </div>

        {accounts.length > 0 && (
          <select
            value={selectedSpId}
            onChange={(e) => {
              const nextSp = e.target.value;
              resetStoreWorkspaceState();
              selectedSpIdRef.current = nextSp;
              setSelectedSpId(nextSp);
            }}
            className={`px-4 py-2 rounded-lg border text-sm font-medium ${isDark ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"}`}
          >
            {accounts.map((acc) => (
              <option key={acc.selling_partner_id} value={acc.selling_partner_id}>
                Amazon India Store: {acc.selling_partner_id.substring(0, 8)}...
              </option>
            ))}
          </select>
        )}
      </header>

      {/* Gate 1: No Store Connected */}
      {accounts.length === 0 ? (
        <Card className={`mt-8 rounded-2xl border border-dashed relative overflow-hidden ${isDark ? "bg-slate-900/50 border-slate-700" : "bg-slate-50 border-slate-300"}`}>
          {demoPreviewTrigger}
          <CardContent className="flex flex-col items-center justify-center py-16 px-4 text-center">
            <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-6 ${isDark ? "bg-slate-800" : "bg-slate-200"}`}>
              <AlertTriangle className={`w-8 h-8 ${isDark ? "text-amber-500" : "text-amber-600"}`} />
            </div>
            <h2 className="text-2xl font-bold mb-2">Store Not Connected</h2>
            <p className="text-muted-foreground max-w-md mb-8">
              Connect your Amazon Seller account to list products, check fees, schedule launches, and fix listing issues.
            </p>
            <Button onClick={() => (window.location.href = "/seller/store")} size="lg" className="bg-gradient-to-r from-indigo-500 to-purple-500 text-white font-bold rounded-full">
              Connect Seller Account
            </Button>
          </CardContent>
        </Card>
      ) : isPremiumRequired ? (
        /* Gate 2: Premium / Enterprise Lock */
        <Card className={`mt-8 rounded-2xl border relative overflow-hidden ${isDark ? "bg-gradient-to-br from-slate-900 to-indigo-950/30 border-indigo-900/50" : "bg-gradient-to-br from-white to-indigo-50/50 border-indigo-100"}`}>
          {demoPreviewTrigger}
          <CardContent className="flex flex-col items-center justify-center py-20 px-4 text-center">
            <div className={`w-20 h-20 rounded-full flex items-center justify-center mb-6 shadow-lg ${isDark ? "bg-gradient-to-br from-amber-500/20 to-orange-500/20" : "bg-gradient-to-br from-amber-100 to-orange-100"}`}>
              <Crown className={`w-10 h-10 ${isDark ? "text-amber-400" : "text-amber-600"}`} />
            </div>
            <h2 className="text-3xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-indigo-500 to-purple-500">Premium Feature Locked</h2>
            <p className="text-muted-foreground max-w-lg mb-8 text-lg">
              The <b>Amazon Listing Tool</b> is available for Premium and Enterprise members.
              Upgrade your plan to list products on Amazon, check live fees, and schedule launches automatically.
            </p>
            <Button onClick={() => (window.location.href = "/subscription")} size="lg" className="bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold rounded-full text-lg px-8 py-6 shadow-lg">
              Upgrade to Premium
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <Card className={`rounded-2xl border-none shadow-sm ${isDark ? "bg-slate-900" : "bg-white"} relative overflow-hidden`}>
              <div className="absolute top-0 left-0 w-1 h-full bg-blue-500" />
              <CardContent className="p-5">
                <p className="text-xs font-medium text-muted-foreground mb-1">Saved Drafts</p>
                <h3 className="text-2xl font-bold text-blue-500">{summary.drafts_count}</h3>
              </CardContent>
            </Card>
            <Card className={`rounded-2xl border-none shadow-sm ${isDark ? "bg-slate-900" : "bg-white"} relative overflow-hidden`}>
              <div className="absolute top-0 left-0 w-1 h-full bg-indigo-500" />
              <CardContent className="p-5">
                <p className="text-xs font-medium text-muted-foreground mb-1">Scheduled Launches</p>
                <h3 className="text-2xl font-bold text-indigo-500">{summary.scheduled_count}</h3>
              </CardContent>
            </Card>
            <Card className={`rounded-2xl border-none shadow-sm ${isDark ? "bg-slate-900" : "bg-white"} relative overflow-hidden`}>
              <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500" />
              <CardContent className="p-5">
                <p className="text-xs font-medium text-muted-foreground mb-1">Published This Month</p>
                <h3 className="text-2xl font-bold text-emerald-500">{summary.published_30d}</h3>
              </CardContent>
            </Card>
            <Card className={`rounded-2xl border-none shadow-sm ${isDark ? "bg-slate-900" : "bg-white"} relative overflow-hidden`}>
              <div className="absolute top-0 left-0 w-1 h-full bg-rose-500" />
              <CardContent className="p-5">
                <p className="text-xs font-medium text-muted-foreground mb-1">Needs Attention</p>
                <h3 className="text-2xl font-bold text-rose-500">{summary.needs_attention_count}</h3>
              </CardContent>
            </Card>
          </div>

          {/* 4 Workspace Tabs */}
          <div className="flex flex-wrap gap-2 mb-6 border-b pb-3">
            {[
              { id: "create", label: "Add / List Product", icon: PackagePlus },
              { id: "catalog", label: "My Amazon Products & Fixes", icon: ShieldCheck },
              { id: "scheduled", label: "Scheduled Launches", icon: CalendarClock },
              { id: "profiles", label: "Brand Profiles & History", icon: History },
            ].map((tab) => (
              <Button
                key={tab.id}
                variant={activeTab === tab.id ? "default" : "outline"}
                onClick={() => setActiveTab(tab.id as WorkspaceTab)}
                className="rounded-full gap-2"
              >
                <tab.icon className="w-4 h-4" />
                {tab.label}
              </Button>
            ))}
          </div>

          {/* ═══════════════ TAB 1: CREATE / LIST PRODUCT ═══════════════ */}
          {activeTab === "create" && (
            <div className="space-y-6">
              {drafts.length > 0 && (
                <div className={`p-4 rounded-2xl border ${isDark ? "bg-slate-900/60 border-slate-800" : "bg-white border-slate-200"}`}>
                  <div className="text-xs font-semibold text-muted-foreground uppercase mb-2">Resume Saved Draft</div>
                  <div className="flex flex-wrap gap-2">
                    {drafts.slice(0, 12).map((d) => (
                      <div
                        key={d.id}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${isDark ? "bg-slate-800 border-slate-700" : "bg-slate-50 border-slate-200"}`}
                      >
                        <button
                          onClick={async () => {
                            const fd = { ...(d.form_data || {}) };
                            const varDraft = fd._variation_draft || {};
                            delete fd._variation_draft;
                            setActiveDraftId(d.id);
                            setSku(d.sku);
                            setSelectedAsin(d.asin || "");
                            const mode = d.listing_mode === "OFFER_ONLY" ? "OFFER_ONLY" : "NEW_PRODUCT";
                            setListingMode(mode);
                            setSelectedProductType(d.product_type || "");
                            setFormData({ ...INITIAL_FORM_DATA, ...fd });
                            setMediaUrls(d.media_urls || []);
                            setUseVariations(Boolean(varDraft.useVariations));
                            setVariationTheme(varDraft.variationTheme || "");
                            setVarAxisInputs(varDraft.varAxisInputs || {});
                            setVariationRows(Array.isArray(varDraft.variationRows) ? varDraft.variationRows : []);
                            setWizardStep(2);
                            if (d.product_type) {
                              await fetchCategorySchema(d.product_type, mode === "OFFER_ONLY" ? "LISTING_OFFER_ONLY" : "LISTING");
                            }
                          }}
                          className="hover:underline"
                        >
                          {d.sku} • {d.status === "ERROR" ? "Needs Fix" : d.status === "VALIDATED" ? "Ready" : "Draft"}
                        </button>
                        <button
                          type="button"
                          title="Delete Draft"
                          onClick={() => handleDeleteDraft(d.id)}
                          className="text-red-500 hover:text-red-600 ml-1"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Mode Selection */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card
                  onClick={() => {
                    setListingMode("OFFER_ONLY");
                    setWizardStep(1);
                  }}
                  className={`cursor-pointer rounded-2xl border-2 transition-all ${listingMode === "OFFER_ONLY" ? "border-indigo-500 shadow-md" : isDark ? "border-slate-800" : "border-slate-200"}`}
                >
                  <CardContent className="p-5 flex items-start gap-3">
                    <Search className="w-6 h-6 text-indigo-500 shrink-0 mt-0.5" />
                    <div>
                      <h3 className="font-bold text-base">Sell a Product Already on Amazon</h3>
                      <p className="text-xs text-muted-foreground mt-1">Search by Barcode printed on box, Amazon Product ID, or product name. Check selling permission and add your price &amp; stock fast.</p>
                    </div>
                  </CardContent>
                </Card>

                <Card
                  onClick={() => {
                    setListingMode("NEW_PRODUCT");
                    setWizardStep(1);
                  }}
                  className={`cursor-pointer rounded-2xl border-2 transition-all ${listingMode === "NEW_PRODUCT" ? "border-indigo-500 shadow-md" : isDark ? "border-slate-800" : "border-slate-200"}`}
                >
                  <CardContent className="p-5 flex items-start gap-3">
                    <Sparkles className="w-6 h-6 text-emerald-500 shrink-0 mt-0.5" />
                    <div>
                      <h3 className="font-bold text-base">List a Brand-New Product</h3>
                      <p className="text-xs text-muted-foreground mt-1">List a new product or multiple sizes, colors, flavors, or packs using Amazon India&apos;s category rules.</p>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* 4-Step Progress Bar */}
              <div className="grid grid-cols-4 gap-2">
                {[
                  { n: 1, label: "1. Category & Permission" },
                  { n: 2, label: "2. Details & Options" },
                  { n: 3, label: "3. Product Photos" },
                  { n: 4, label: "4. Price, Fees & Publish" },
                ].map((s) => (
                  <button
                    key={s.n}
                    onClick={() => setWizardStep(s.n as 1 | 2 | 3 | 4)}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${wizardStep === s.n ? "bg-indigo-600 text-white border-indigo-600" : isDark ? "bg-slate-900 border-slate-800 text-slate-300" : "bg-white border-slate-200 text-slate-600"}`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {/* Step 1 */}
              {wizardStep === 1 && (
                <Card className={`rounded-2xl border ${isDark ? "bg-slate-900 border-slate-800" : "bg-white"}`}>
                  <CardHeader>
                    <CardTitle>{listingMode === "OFFER_ONLY" ? "Find Product Already on Amazon" : "Choose Product Category & Saved Brand Profile"}</CardTitle>
                    <CardDescription>
                      {listingMode === "OFFER_ONLY"
                        ? "Search by Barcode, Amazon Product ID (ASIN), or product name to check if your account can sell it."
                        : "Search your product type so we show only the exact boxes Amazon India asks for."}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {listingMode === "OFFER_ONLY" ? (
                      <div className="space-y-4">
                        <div className="flex flex-col sm:flex-row gap-2">
                          <select
                            value={catalogSearchType}
                            onChange={(e) => setCatalogSearchType(e.target.value as any)}
                            className={`px-3 py-2 rounded-lg border text-sm ${isDark ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"}`}
                          >
                            <option value="KEYWORD">Product Name</option>
                            <option value="ASIN">Amazon Product ID (ASIN)</option>
                            <option value="GTIN">Box Barcode (EAN / UPC / ISBN)</option>
                          </select>
                          <Input
                            placeholder="Type product name, box barcode, or Amazon ID..."
                            value={catalogQuery}
                            onChange={(e) => setCatalogQuery(e.target.value)}
                          />
                          <Button onClick={handleCatalogSearch} disabled={isBusy} className="rounded-lg">
                            {isBusy ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Search className="w-4 h-4 mr-2" />}
                            Search
                          </Button>
                        </div>

                        {catalogResults.length > 0 && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {catalogResults.map((item) => (
                              <div
                                key={item.asin}
                                className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${selectedAsin === item.asin ? "border-indigo-500 bg-indigo-50/30 dark:bg-indigo-950/20" : isDark ? "border-slate-800" : "border-slate-200"}`}
                              >
                                <div className="min-w-0">
                                  <p className="font-semibold text-sm truncate">{item.title}</p>
                                  <p className="text-xs text-muted-foreground">Amazon ID: {item.asin} {item.brand ? `• ${item.brand}` : ""}</p>
                                </div>
                                <Button size="sm" variant="outline" onClick={() => handleSelectExistingAsin(item)} disabled={isBusy}>
                                  Select
                                </Button>
                              </div>
                            ))}
                          </div>
                        )}

                        {eligibilityInfo && (
                          <div className={`p-4 rounded-xl border ${eligibilityInfo.eligible ? "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-900" : "bg-amber-50 border-amber-200 dark:bg-amber-950/20 dark:border-amber-900"}`}>
                            <p className="font-bold text-sm">
                              {eligibilityInfo.eligible ? "✓ " : "⚠ "}
                              {eligibilityInfo.status_label}
                            </p>
                            {(eligibilityInfo.reasons || []).map((r: string, idx: number) => (
                              <p key={idx} className="text-xs text-muted-foreground mt-1">{r}</p>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="flex gap-2">
                          <Input
                            placeholder="Search category (e.g. T-Shirt, Water Bottle, Dry Fruits, Earphones)..."
                            value={categoryQuery}
                            onChange={(e) => setCategoryQuery(e.target.value)}
                          />
                          <Button onClick={handleCategorySearch} disabled={isBusy}>
                            {isBusy ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Search className="w-4 h-4 mr-2" />}
                            Find Category
                          </Button>
                        </div>

                        {categoryOptions.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {categoryOptions.map((opt) => (
                              <Button
                                key={opt.name}
                                size="sm"
                                variant={selectedProductType === opt.name ? "default" : "outline"}
                                onClick={async () => {
                                  setSelectedProductType(opt.name);
                                  await fetchCategorySchema(opt.name, "LISTING");
                                }}
                              >
                                {opt.display_name}
                              </Button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* SKU + Saved Profile */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t">
                      <div>
                        <label className="text-sm font-semibold block mb-1">Your Internal Product Code (SKU) *</label>
                        <Input placeholder="e.g. KURTI-BLK-M (only for your tracking)" value={sku} onChange={(e) => setSku(e.target.value)} />
                      </div>
                      <div>
                        <label className="text-sm font-semibold block mb-1">1-Click Saved Brand &amp; Company Profile</label>
                        <select
                          defaultValue=""
                          onChange={(e) => applyTemplateToForm(e.target.value)}
                          className={`w-full h-10 px-3 rounded-lg border text-sm ${isDark ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"}`}
                        >
                          <option value="">Choose a saved profile (optional)...</option>
                          {templates.map((t) => (
                            <option key={t.id} value={t.id}>{t.template_name}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Button onClick={() => setWizardStep(2)} disabled={!sku.trim() || !selectedProductType} className="rounded-full gap-2">
                        Continue to Details <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Step 2 */}
              {wizardStep === 2 && (
                <Card className={`rounded-2xl border ${isDark ? "bg-slate-900 border-slate-800" : "bg-white"}`}>
                  <CardHeader>
                    <CardTitle>Product Details &amp; India GST Rules</CardTitle>
                    <CardDescription>
                      {listingMode === "OFFER_ONLY"
                        ? "This product is already on Amazon. Just pick its condition and your GST details below."
                        : "Fill in your product details, box address, GST rate, and size/color/flavor options."}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {/* Shared across BOTH Existing Product & New Product: Condition, GST Tax Category, HSN */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl border bg-muted/20">
                      <div>
                        <label className="text-xs font-semibold block mb-1">Product Condition *</label>
                        <select
                          value={formData.condition_type || "new_new"}
                          onChange={(e) => setFormData({ ...formData, condition_type: e.target.value })}
                          className={`w-full h-10 px-3 rounded-lg border text-sm ${isDark ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"}`}
                        >
                          <option value="new_new">Brand New</option>
                          <option value="refurbished_refurbished">Refurbished / Renewed</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-semibold block mb-1">GST Tax Rate / Slab *</label>
                        {(() => {
                          const schemaTaxField = (wizardSchema?.groups?.offer || []).find((f: any) => f.name === "product_tax_code");
                          const schemaOpts: { value: string; label: string }[] = schemaTaxField?.options || [];
                          const mergedOpts = [...INDIAN_GST_PRESETS];
                          for (const o of schemaOpts) {
                            if (!mergedOpts.some((m) => m.value === o.value)) {
                              mergedOpts.push(o);
                            }
                          }
                          const curCode = formData.product_tax_code || "A_GEN_STANDARD";
                          const isPreset = mergedOpts.some((m) => m.value === curCode);
                          return (
                            <div className="space-y-1.5">
                              <select
                                value={isPreset ? curCode : "__custom__"}
                                onChange={(e) => {
                                  if (e.target.value !== "__custom__") {
                                    setFormData({ ...formData, product_tax_code: e.target.value });
                                  }
                                }}
                                className={`w-full h-10 px-3 rounded-lg border text-sm ${isDark ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"}`}
                              >
                                {mergedOpts.map((opt) => (
                                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                                <option value="__custom__">Other Amazon Tax Code (Enter Below)</option>
                              </select>
                              {!isPreset && (
                                <Input
                                  placeholder="Type Amazon GST tax code..."
                                  value={curCode}
                                  onChange={(e) => setFormData({ ...formData, product_tax_code: e.target.value })}
                                />
                              )}
                            </div>
                          );
                        })()}
                      </div>
                      <div>
                        <label className="text-xs font-semibold block mb-1">HSN Code (From GST Invoice — Optional)</label>
                        <Input
                          placeholder="e.g. 61091000"
                          value={formData.hsn_code || ""}
                          onChange={(e) => setFormData({ ...formData, hsn_code: e.target.value })}
                        />
                      </div>
                    </div>

                    {listingMode === "NEW_PRODUCT" && (
                      <>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="text-sm font-semibold block mb-1">Product Name / Title *</label>
                            <Input placeholder="e.g. Cotton Polo T-Shirt for Men" value={formData.item_name || ""} onChange={(e) => setFormData({ ...formData, item_name: e.target.value })} />
                          </div>
                          <div>
                            <label className="text-sm font-semibold block mb-1">Brand Name (type &apos;Generic&apos; if unbranded) *</label>
                            <Input placeholder="Your brand name or Generic" value={formData.brand || ""} onChange={(e) => setFormData({ ...formData, brand: e.target.value })} />
                          </div>
                          <div>
                            <label className="text-sm font-semibold block mb-1">Manufacturer / Factory Name *</label>
                            <Input value={formData.manufacturer || ""} onChange={(e) => setFormData({ ...formData, manufacturer: e.target.value })} />
                          </div>
                          <div>
                            <label className="text-sm font-semibold block mb-1">Packer Name &amp; Full Address (Printed on Box) *</label>
                            <Input placeholder="Company name, street, city, state, PIN code" value={formData.packer_contact_information || ""} onChange={(e) => setFormData({ ...formData, packer_contact_information: e.target.value })} />
                          </div>
                          <div>
                            <label className="text-sm font-semibold block mb-1">Importer Name &amp; Address (Only if Imported Outside India)</label>
                            <Input placeholder="Leave blank if made in India" value={formData.importer_contact_information || ""} onChange={(e) => setFormData({ ...formData, importer_contact_information: e.target.value })} />
                          </div>
                          <div>
                            <label className="text-sm font-semibold block mb-1">Country Where Made *</label>
                            <Input value={formData.country_of_origin || "India"} onChange={(e) => setFormData({ ...formData, country_of_origin: e.target.value })} />
                          </div>
                          <div className="md:col-span-2">
                            <label className="text-sm font-semibold block mb-1">Product Barcode (Leave blank if approved by Amazon without barcode)</label>
                            <div className="flex gap-2">
                              <select
                                value={formData.external_id_type || "ean"}
                                onChange={(e) => setFormData({ ...formData, external_id_type: e.target.value })}
                                className={`h-10 px-2.5 rounded-lg border text-sm ${isDark ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"}`}
                              >
                                <option value="ean">EAN (Standard 13-digit India Barcode)</option>
                                <option value="upc">UPC (12-digit Barcode)</option>
                                <option value="isbn">ISBN (Book Barcode)</option>
                              </select>
                              <Input placeholder="Enter digits printed below barcode (or leave blank)..." value={formData.external_id || ""} onChange={(e) => setFormData({ ...formData, external_id: e.target.value })} />
                            </div>
                          </div>
                        </div>

                        <div>
                          <label className="text-sm font-semibold block mb-1">Product Description</label>
                          <Textarea rows={3} placeholder="Explain material, usage, and what comes inside the box..." value={formData.product_description || ""} onChange={(e) => setFormData({ ...formData, product_description: e.target.value })} />
                        </div>

                        {/* Key Bullet Points (up to 5) */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="text-sm font-semibold">Key Product Highlights (Bullet points shown on Amazon)</label>
                            {(formData.bullet_point || []).length < 5 && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setFormData((prev) => ({
                                    ...prev,
                                    bullet_point: [...(Array.isArray(prev.bullet_point) ? prev.bullet_point : []), ""],
                                  }))
                                }
                              >
                                <Plus className="w-3.5 h-3.5 mr-1" /> Add Point
                              </Button>
                            )}
                          </div>
                          <div className="space-y-2">
                            {(Array.isArray(formData.bullet_point) ? formData.bullet_point : ["", "", ""]).map((bp: string, bIdx: number) => (
                              <div key={bIdx} className="flex gap-2">
                                <Input
                                  placeholder={`Highlight ${bIdx + 1}...`}
                                  value={bp || ""}
                                  onChange={(e) => {
                                    const copy = [...(Array.isArray(formData.bullet_point) ? formData.bullet_point : ["", "", ""])];
                                    copy[bIdx] = e.target.value;
                                    setFormData({ ...formData, bullet_point: copy });
                                  }}
                                />
                                {(Array.isArray(formData.bullet_point) ? formData.bullet_point.length : 0) > 1 && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="text-red-500"
                                    onClick={() => {
                                      const copy = [...formData.bullet_point];
                                      copy.splice(bIdx, 1);
                                      setFormData({ ...formData, bullet_point: copy });
                                    }}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Search Keyword Optimizer (Zero AI) */}
                        <div className={`p-4 rounded-xl border ${isDark ? "bg-slate-800/40 border-slate-700" : "bg-slate-50 border-slate-200"}`}>
                          <div className="flex items-center justify-between mb-2">
                            <label className="text-sm font-semibold">Hidden Search Words (Words Buyers Type on Amazon)</label>
                            <Button size="sm" variant="outline" onClick={handleOptimizeKeywords}>
                              Clean Extra Words &amp; Fit Limit
                            </Button>
                          </div>
                          <Input
                            placeholder="Type common words buyers search (for example: mens summer cotton polo tshirt)..."
                            value={formData.generic_keyword || ""}
                            onChange={(e) => setFormData({ ...formData, generic_keyword: e.target.value })}
                          />
                          {keywordStats && (
                            <p className="text-xs text-muted-foreground mt-1.5">
                              Space used: <b>{keywordStats.used_bytes} / {keywordStats.max_bytes}</b>
                              {keywordStats.removed_duplicates?.length > 0 && ` • Removed ${keywordStats.removed_duplicates.length} repeated word(s)`}
                            </p>
                          )}
                        </div>

                        {/* Dynamic Category-Required Fields (Type-Aware across all schema groups) */}
                        {(() => {
                          const dynamicRequired = getDynamicRequiredFields(wizardSchema);
                          if (dynamicRequired.length === 0) return null;
                          return (
                            <div className="space-y-3 pt-2 border-t">
                              <div className="text-sm font-bold">Additional Required Details for This Category</div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {dynamicRequired.map((field: any) => {
                                  const rawStored = (formData.extra_attributes || {})[field.name];
                                  const currentVal =
                                    rawStored && typeof rawStored === "object" && !Array.isArray(rawStored)
                                      ? rawStored.value ?? ""
                                      : rawStored ?? formData[field.name] ?? "";
                                  const currentUnit =
                                    rawStored && typeof rawStored === "object" && !Array.isArray(rawStored)
                                      ? rawStored.unit ?? (field.unit_options?.[0]?.value || "")
                                      : field.unit_options?.[0]?.value || "";

                                  const setExtraValue = (newPayload: any) =>
                                    setFormData((prev) => ({
                                      ...prev,
                                      extra_attributes: { ...(prev.extra_attributes || {}), [field.name]: newPayload },
                                    }));

                                  return (
                                    <div key={field.name}>
                                      <label className="text-xs font-semibold block mb-1">{field.label} *</label>
                                      {field.options?.length > 0 ? (
                                        <select
                                          value={String(currentVal)}
                                          onChange={(e) => setExtraValue(e.target.value)}
                                          className={`w-full h-9 px-3 rounded-lg border text-sm ${isDark ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"}`}
                                        >
                                          <option value="">Select...</option>
                                          {field.options.map((opt: any) => (
                                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                                          ))}
                                        </select>
                                      ) : field.input_type === "boolean" ? (
                                        <select
                                          value={currentVal === true ? "true" : currentVal === false ? "false" : ""}
                                          onChange={(e) =>
                                            setExtraValue(
                                              e.target.value === ""
                                                ? ""
                                                : { value: e.target.value === "true", value_type: "boolean" }
                                            )
                                          }
                                          className={`w-full h-9 px-3 rounded-lg border text-sm ${isDark ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"}`}
                                        >
                                          <option value="">Select Yes / No...</option>
                                          <option value="true">Yes</option>
                                          <option value="false">No</option>
                                        </select>
                                      ) : field.input_type === "unit_number" ? (
                                        <div className="flex gap-2">
                                          <Input
                                            type="number"
                                            placeholder="Value..."
                                            value={String(currentVal)}
                                            onChange={(e) =>
                                              setExtraValue({
                                                value: e.target.value,
                                                unit: currentUnit || "grams",
                                              })
                                            }
                                          />
                                          {field.unit_options?.length > 0 ? (
                                            <select
                                              value={String(currentUnit)}
                                              onChange={(e) =>
                                                setExtraValue({
                                                  value: currentVal,
                                                  unit: e.target.value,
                                                })
                                              }
                                              className={`h-9 px-2 rounded-lg border text-xs ${isDark ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"}`}
                                            >
                                              {field.unit_options.map((u: any) => (
                                                <option key={u.value} value={u.value}>{u.label}</option>
                                              ))}
                                            </select>
                                          ) : (
                                            <Input
                                              className="w-28"
                                              placeholder="Unit"
                                              value={String(currentUnit)}
                                              onChange={(e) =>
                                                setExtraValue({
                                                  value: currentVal,
                                                  unit: e.target.value,
                                                })
                                              }
                                            />
                                          )}
                                        </div>
                                      ) : field.input_type === "integer" || field.input_type === "number" ? (
                                        <Input
                                          type="number"
                                          value={String(currentVal)}
                                          onChange={(e) =>
                                            setExtraValue(
                                              e.target.value === ""
                                                ? ""
                                                : { value: e.target.value, value_type: field.input_type }
                                            )
                                          }
                                        />
                                      ) : (
                                        <Input
                                          value={String(currentVal)}
                                          onChange={(e) =>
                                            setExtraValue(
                                              field.has_language_tag === false
                                                ? { value: e.target.value, has_language_tag: false }
                                                : e.target.value
                                            )
                                          }
                                        />
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}

                        {/* Dynamic Category Variants (Size, Color, Flavor, Scent, Pattern, Pack Size, etc.) */}
                        {wizardSchema?.variation_themes?.length > 0 && (() => {
                          const activeAxes = getActiveVariationAxes(wizardSchema, variationTheme);
                          return (
                            <div className={`p-4 rounded-xl border space-y-3 ${isDark ? "bg-slate-800/30 border-slate-700" : "bg-indigo-50/40 border-indigo-100"}`}>
                              <div className="flex items-center justify-between">
                                <div>
                                  <div className="font-bold text-sm">Sell Different Sizes, Colors, Flavors or Packs Together?</div>
                                  <div className="text-xs text-muted-foreground">Builds all product options automatically for this category without any Excel sheet.</div>
                                </div>
                                <Button size="sm" variant={useVariations ? "default" : "outline"} onClick={() => setUseVariations(!useVariations)}>
                                  {useVariations ? "Options Turned On ✓" : "Add Size / Flavor / Options"}
                                </Button>
                              </div>

                              {useVariations && (
                                <div className="space-y-3 pt-2">
                                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                    <div>
                                      <label className="text-xs font-semibold block mb-1">Options Type (Amazon Rule)</label>
                                      <select
                                        value={variationTheme}
                                        onChange={(e) => {
                                          setVariationTheme(e.target.value);
                                          setVariationRows([]);
                                        }}
                                        className={`w-full h-9 px-2 rounded-lg border text-xs ${isDark ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"}`}
                                      >
                                        {wizardSchema.variation_themes.map((vt: any) => (
                                          <option key={vt.value} value={vt.value}>{vt.label}</option>
                                        ))}
                                      </select>
                                    </div>
                                    {activeAxes.map((ax) => (
                                      <div key={ax.attr}>
                                        <label className="text-xs font-semibold block mb-1">{ax.label} (separate by comma)</label>
                                        <Input
                                          placeholder={AXIS_PLACEHOLDERS[ax.attr] || `e.g. Option 1, Option 2`}
                                          value={varAxisInputs[ax.attr] || ""}
                                          onChange={(e) => setVarAxisInputs((prev) => ({ ...prev, [ax.attr]: e.target.value }))}
                                        />
                                      </div>
                                    ))}
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                    <Button size="sm" onClick={generateVariationGrid}>
                                      Create {activeAxes.map((a) => a.label).join(" × ")} Table
                                    </Button>
                                    {variationRows.length < 100 && (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() =>
                                          setVariationRows((prev) => [
                                            ...prev,
                                            {
                                              sku: `${(sku || "ITEM").trim()}-V${prev.length + 1}`,
                                              variant_attributes: {},
                                              external_id: "",
                                              external_id_type: "ean",
                                              price: Number(formData.price || 499),
                                              mrp: Number(formData.mrp || 999),
                                              quantity: Number(formData.quantity || 10),
                                            },
                                          ])
                                        }
                                      >
                                        <Plus className="w-3.5 h-3.5 mr-1" /> Add Another Option
                                      </Button>
                                    )}
                                  </div>

                                  {variationRows.length > 0 && (
                                    <div className="overflow-x-auto">
                                      <table className="w-full text-xs">
                                        <thead>
                                          <tr className="text-left border-b">
                                            <th className="py-2 pr-2">Option Code (SKU)</th>
                                            {activeAxes.map((ax) => (
                                              <th key={ax.attr} className="py-2 pr-2">{ax.label}</th>
                                            ))}
                                            <th className="py-2 pr-2">Barcode (Optional)</th>
                                            <th className="py-2 pr-2">Selling Price (₹)</th>
                                            <th className="py-2 pr-2">MRP (₹)</th>
                                            <th className="py-2 pr-2">Stock</th>
                                            <th className="py-2"></th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {variationRows.map((row, idx) => (
                                            <tr key={idx} className="border-b last:border-0">
                                              <td className="py-1.5 pr-2">
                                                <Input
                                                  className="h-7 w-28 text-xs font-medium"
                                                  value={row.sku}
                                                  onChange={(e) => {
                                                    const copy = [...variationRows];
                                                    copy[idx].sku = e.target.value;
                                                    setVariationRows(copy);
                                                  }}
                                                />
                                              </td>
                                              {activeAxes.map((ax) => (
                                                <td key={ax.attr} className="py-1.5 pr-2">
                                                  <Input
                                                    className="h-7 w-24 text-xs"
                                                    value={(row.variant_attributes || {})[ax.attr] || row[ax.attr] || ""}
                                                    onChange={(e) => {
                                                      const copy = [...variationRows];
                                                      copy[idx].variant_attributes = {
                                                        ...(copy[idx].variant_attributes || {}),
                                                        [ax.attr]: e.target.value,
                                                      };
                                                      if (ax.attr === "color") copy[idx].color = e.target.value;
                                                      if (ax.attr === "size") copy[idx].size = e.target.value;
                                                      setVariationRows(copy);
                                                    }}
                                                  />
                                                </td>
                                              ))}
                                              <td className="py-1.5 pr-2">
                                                <Input
                                                  className="h-7 w-28 text-xs"
                                                  placeholder="Optional EAN"
                                                  value={row.external_id || ""}
                                                  onChange={(e) => {
                                                    const copy = [...variationRows];
                                                    copy[idx].external_id = e.target.value;
                                                    setVariationRows(copy);
                                                  }}
                                                />
                                              </td>
                                              <td className="py-1.5 pr-2">
                                                <Input
                                                  type="number"
                                                  className="h-7 w-20 text-xs"
                                                  value={row.price}
                                                  onChange={(e) => {
                                                    const copy = [...variationRows];
                                                    copy[idx].price = Number(e.target.value || 0);
                                                    setVariationRows(copy);
                                                  }}
                                                />
                                              </td>
                                              <td className="py-1.5 pr-2">
                                                <Input
                                                  type="number"
                                                  className="h-7 w-20 text-xs"
                                                  value={row.mrp}
                                                  onChange={(e) => {
                                                    const copy = [...variationRows];
                                                    copy[idx].mrp = Number(e.target.value || 0);
                                                    setVariationRows(copy);
                                                  }}
                                                />
                                              </td>
                                              <td className="py-1.5 pr-2">
                                                <Input
                                                  type="number"
                                                  className="h-7 w-16 text-xs"
                                                  value={row.quantity}
                                                  onChange={(e) => {
                                                    const copy = [...variationRows];
                                                    copy[idx].quantity = Number(e.target.value || 0);
                                                    setVariationRows(copy);
                                                  }}
                                                />
                                              </td>
                                              <td className="py-1.5">
                                                <button
                                                  type="button"
                                                  onClick={() => setVariationRows((prev) => prev.filter((_, i) => i !== idx))}
                                                  className="text-red-500 hover:text-red-600"
                                                  title="Remove variant"
                                                >
                                                  <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </>
                    )}

                    <div className="flex justify-between">
                      <Button variant="outline" onClick={() => setWizardStep(1)}>Back</Button>
                      <Button onClick={() => setWizardStep(listingMode === "OFFER_ONLY" ? 4 : 3)} className="rounded-full gap-2">
                        Continue <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Step 3: Photos */}
              {wizardStep === 3 && (
                <Card className={`rounded-2xl border ${isDark ? "bg-slate-900 border-slate-800" : "bg-white"}`}>
                  <CardHeader>
                    <CardTitle>Product Photos</CardTitle>
                    <CardDescription>Main photo needs at least 1000×1000 px size and a clean pure-white background.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className={`p-4 rounded-xl border border-dashed ${isDark ? "border-slate-700" : "border-slate-300"}`}>
                        <label className="text-sm font-semibold block mb-1">Upload Main Photo</label>
                        <p className="text-[11px] text-muted-foreground mb-2">Pure white background, 1000+ px</p>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={isBusy}
                          onChange={(e) => handleImageFileUpload(e.target.files?.[0], true)}
                          className="text-xs w-full"
                        />
                      </div>
                      <div className={`p-4 rounded-xl border border-dashed ${isDark ? "border-slate-700" : "border-slate-300"}`}>
                        <label className="text-sm font-semibold block mb-1">Upload Additional Photos</label>
                        <p className="text-[11px] text-muted-foreground mb-2">Lifestyle, back, or packaging (up to 8)</p>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={isBusy || mediaUrls.length >= 9}
                          onChange={(e) => handleImageFileUpload(e.target.files?.[0], false)}
                          className="text-xs w-full"
                        />
                      </div>
                      <div className={`p-4 rounded-xl border border-dashed ${isDark ? "border-slate-700" : "border-slate-300"}`}>
                        <label className="text-sm font-semibold block mb-1">Or Paste https:// Photo Link</label>
                        <p className="text-[11px] text-muted-foreground mb-2">Already hosted product photo link</p>
                        <div className="flex gap-2">
                          <Input placeholder="https://..." value={pastedImageUrl} onChange={(e) => setPastedImageUrl(e.target.value)} />
                          <Button
                            variant="outline"
                            onClick={() => {
                              if (pastedImageUrl.trim().startsWith("https://")) {
                                setMediaUrls((prev) => [...prev, pastedImageUrl.trim()]);
                                setPastedImageUrl("");
                              } else {
                                toast({ title: "Invalid Link", description: "Please enter a link starting with https://", variant: "destructive" });
                              }
                            }}
                          >
                            Add
                          </Button>
                        </div>
                      </div>
                    </div>

                    {mediaUrls.length > 0 && (
                      <div className="flex flex-wrap gap-3">
                        {mediaUrls.map((url, idx) => (
                          <div key={idx} className="relative border rounded-xl p-2 w-28 text-center">
                            <img src={url} alt={`Photo ${idx + 1}`} className="w-24 h-24 object-contain mx-auto rounded" />
                            <div className="text-[10px] font-semibold mt-1 text-emerald-600">{idx === 0 ? "Main ✓" : `Photo ${idx + 1}`}</div>
                            <button
                              onClick={() => setMediaUrls((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-[10px] text-red-500 mt-0.5"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex justify-between pt-2">
                      <Button variant="outline" onClick={() => setWizardStep(2)}>Back</Button>
                      <Button onClick={() => setWizardStep(4)} className="rounded-full gap-2">
                        Continue to Price &amp; Launch <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Step 4: Price, Estimated Fees & Launch */}
              {wizardStep === 4 && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <Card className={`lg:col-span-2 rounded-2xl border ${isDark ? "bg-slate-900 border-slate-800" : "bg-white"}`}>
                  <CardHeader>
                    <CardTitle>Price, Delivery &amp; Launch</CardTitle>
                    <CardDescription>Check for mistakes before sending to Amazon, publish now, or schedule for later.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm font-semibold block mb-1">Your Selling Price (₹ — including GST) *</label>
                        <Input type="number" value={formData.price || ""} onChange={(e) => setFormData({ ...formData, price: Number(e.target.value) })} />
                      </div>
                      <div>
                        <label className="text-sm font-semibold block mb-1">MRP Printed on Box (₹ — including GST) *</label>
                        <Input type="number" value={formData.mrp || ""} onChange={(e) => setFormData({ ...formData, mrp: Number(e.target.value) })} />
                      </div>
                      <div>
                        <label className="text-sm font-semibold block mb-1">Who Will Pack &amp; Deliver?</label>
                        <select
                          value={formData.fulfillment_channel || "FBA"}
                          onChange={(e) => setFormData({ ...formData, fulfillment_channel: e.target.value })}
                          className={`w-full h-10 px-3 rounded-lg border text-sm ${isDark ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"}`}
                        >
                          <option value="FBA">Amazon Delivers (FBA — From Amazon Warehouse)</option>
                          <option value="MFN">Self-Ship (You Pack &amp; Ship from Shop/Godown)</option>
                        </select>
                      </div>
                      {formData.fulfillment_channel === "MFN" && (
                        <>
                          <div>
                            <label className="text-sm font-semibold block mb-1">Available Stock Pieces</label>
                            <Input type="number" value={formData.quantity ?? 0} onChange={(e) => setFormData({ ...formData, quantity: Number(e.target.value) })} />
                          </div>
                          <div>
                            <label className="text-sm font-semibold block mb-1">Days Needed to Dispatch Order</label>
                            <Input type="number" min={1} max={30} value={formData.handling_time ?? 2} onChange={(e) => setFormData({ ...formData, handling_time: Number(e.target.value || 2) })} />
                          </div>
                        </>
                      )}
                    </div>

                    {listingMode === "NEW_PRODUCT" && !selectedAsin && (
                      <div className={`p-3 rounded-xl border ${isDark ? "bg-slate-800/40 border-slate-700" : "bg-slate-50 border-slate-200"}`}>
                        <label className="text-xs font-semibold block mb-1">Optional: Paste Any Similar Amazon Product ID (ASIN) to Check Estimated Fees</label>
                        <Input placeholder="e.g. B09XYZ1234 (10-digit code from Amazon link)" value={referenceAsin} onChange={(e) => setReferenceAsin(e.target.value)} />
                      </div>
                    )}

                    {dryRunResult && (
                      <div className={`p-4 rounded-xl border ${dryRunResult.valid ? "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-900" : "bg-red-50 border-red-200 dark:bg-red-950/20 dark:border-red-900"}`}>
                        <p className="font-bold text-sm">{dryRunResult.summary}</p>
                        {(dryRunResult.issues || []).map((iss: any, idx: number) => (
                          <p key={idx} className="text-xs mt-1">• <b>{iss.field}:</b> {iss.message}</p>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-3 pt-2">
                      <Button variant="outline" onClick={() => setWizardStep(listingMode === "OFFER_ONLY" ? 2 : 3)}>Back</Button>
                      <Button variant="outline" onClick={handleSaveDraftClick} disabled={isBusy}>
                        Save Draft
                      </Button>
                      <Button variant="outline" onClick={handleDryRunCheck} disabled={isBusy}>
                        {isBusy ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
                        Check for Mistakes First
                      </Button>
                      <Button onClick={handlePublishNow} disabled={isBusy} className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-full px-6">
                        Publish Now
                      </Button>
                      <Button variant="secondary" onClick={() => setSchedulePickerOpen(true)} disabled={isBusy} className="rounded-full gap-2">
                        <Clock className="w-4 h-4" />
                        Schedule for Later
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Right Panel: Honest SP-API Estimated Fees & Competing Prices */}
                <Card className={`rounded-2xl border ${isDark ? "bg-slate-900 border-slate-800" : "bg-white"}`}>
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <Calculator className="w-4 h-4 text-emerald-500" />
                      Estimated Amazon Fees
                    </CardTitle>
                    <CardDescription>Live Amazon fee &amp; seller price check for existing or similar Amazon products.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <Button variant="outline" size="sm" onClick={handleCheckFeesAndCompetitors} disabled={isBusy} className="w-full">
                      {isBusy ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                      Calculate Estimated Fees
                    </Button>

                    {feeEstimate ? (
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Selling Price (incl. GST)</span>
                          <span className="font-semibold">₹{feeEstimate.selling_price}</span>
                        </div>
                        <div className="flex justify-between text-red-500">
                          <span>Amazon Commission (Referral Fee)</span>
                          <span>-₹{feeEstimate.referral_fee}</span>
                        </div>
                        <div className="flex justify-between text-red-500">
                          <span>Order Closing Fee</span>
                          <span>-₹{feeEstimate.closing_fee}</span>
                        </div>
                        <div className="flex justify-between text-red-500">
                          <span>Shipping / FBA Fee</span>
                          <span>-₹{feeEstimate.fba_fee}</span>
                        </div>
                        <div className="border-t pt-2 flex justify-between font-bold text-emerald-600">
                          <span>Approx. Bank Settlement</span>
                          <span>₹{feeEstimate.estimated_payout}</span>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Rough estimate only — before your product buying cost, GST payable, ads, and customer returns.
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Enter your selling price and click above to see Amazon fees when matching an existing product or entering a similar Amazon ID.
                      </p>
                    )}

                    {competitorPricing && (
                      <div className="border-t pt-3 space-y-1 text-xs">
                        <div className="font-bold">Other Sellers on This Product</div>
                        <div>Main Selling Price (Buy Box): <b>{competitorPricing.buy_box_price ? `₹${competitorPricing.buy_box_price}` : "—"}</b></div>
                        <div>Lowest Amazon-Delivered (FBA) Price: <b>{competitorPricing.lowest_fba_price ? `₹${competitorPricing.lowest_fba_price}` : "—"}</b></div>
                        <div>Total Sellers Offering This: <b>{competitorPricing.total_offers}</b></div>
                      </div>
                    )}
                  </CardContent>
                </Card>
                </div>
              )}
            </div>
          )}

          {/* ═══════════════ TAB 2: MY LIVE CATALOG & FIX ISSUES ═══════════════ */}
          {activeTab === "catalog" && (
            <Card className={`rounded-2xl border ${isDark ? "bg-slate-900 border-slate-800" : "bg-white"}`}>
              <CardHeader className="border-b pb-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <CardTitle>My Live Amazon Products</CardTitle>
                    <CardDescription>Fix hidden/flagged listings directly or schedule price &amp; stock changes.</CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={liveSearchBy}
                      onChange={(e) => setLiveSearchBy(e.target.value as any)}
                      className={`px-2.5 py-2 rounded-lg border text-xs ${isDark ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"}`}
                    >
                      <option value="AUTO">Auto Match</option>
                      <option value="SKU">Your Code (SKU)</option>
                      <option value="ASIN">Amazon ID (ASIN)</option>
                    </select>
                    <Input
                      placeholder="Search by Your Code (SKU) or Amazon ID..."
                      value={liveSearchQuery}
                      onChange={(e) => setLiveSearchQuery(e.target.value)}
                      className="w-56"
                    />
                    <Button onClick={() => loadLiveCatalog(selectedSpId, liveSearchQuery, null)} disabled={liveLoading}>
                      {liveLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                {liveLoading ? (
                  <div className="py-16 flex justify-center">
                    <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
                  </div>
                ) : (
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs uppercase bg-muted/40 text-muted-foreground">
                      <tr>
                        <th className="px-5 py-3">Product</th>
                        <th className="px-5 py-3">Status</th>
                        <th className="px-5 py-3">Price &amp; Stock</th>
                        <th className="px-5 py-3">What Amazon Says</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {liveItems.map((item) => (
                        <tr key={item.sku}>
                          <td className="px-5 py-4">
                            <div className="font-bold">{item.title}</div>
                            <div className="text-xs text-muted-foreground">Code: {item.sku} {item.asin ? `• Amazon ID: ${item.asin}` : ""}</div>
                          </td>
                          <td className="px-5 py-4">
                            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${item.display_status === "Live & Selling" ? "bg-emerald-100 text-emerald-700" : item.display_status === "Needs Fix" ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-700"}`}>
                              {item.display_status}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-xs">
                            <div>{item.price !== null ? `₹${item.price}` : "—"}</div>
                            <div className="text-muted-foreground">{item.fulfillment} {item.quantity !== null ? `• ${item.quantity} pcs` : ""}</div>
                          </td>
                          <td className="px-5 py-4 text-xs max-w-xs">
                            {item.issues?.length > 0 ? item.issues[0].message : "Everything looks good"}
                          </td>
                          <td className="px-5 py-4 text-right space-x-2 whitespace-nowrap">
                            <Button size="sm" variant="outline" onClick={() => openLiveEditModal(item, false)}>
                              <Edit3 className="w-3.5 h-3.5 mr-1" />
                              {item.issues?.length > 0 ? "Fix Now" : "Edit Details"}
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => openLiveEditModal(item, true)}>
                              <Clock className="w-3.5 h-3.5 mr-1" />
                              Schedule Update
                            </Button>
                          </td>
                        </tr>
                      ))}
                      {liveItems.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                            No existing products found on this store yet. Use &quot;Add / List Product&quot; to publish your first product.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
                {liveNextToken && (
                  <div className="p-4 flex justify-end border-t">
                    <Button variant="outline" onClick={() => loadLiveCatalog(selectedSpId, liveSearchQuery, liveNextToken)}>
                      Next Page
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* ═══════════════ TAB 3: SCHEDULED QUEUE ═══════════════ */}
          {activeTab === "scheduled" && (
            <Card className={`rounded-2xl border ${isDark ? "bg-slate-900 border-slate-800" : "bg-white"}`}>
              <CardHeader className="border-b">
                <CardTitle>Scheduled Launches &amp; Updates</CardTitle>
                <CardDescription>All times are shown in Indian Standard Time (IST).</CardDescription>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase bg-muted/40 text-muted-foreground">
                    <tr>
                      <th className="px-5 py-3">Product Code (SKU)</th>
                      <th className="px-5 py-3">Action</th>
                      <th className="px-5 py-3">Scheduled For</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Details</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {schedules.map((s) => {
                      const badge = scheduleStatusLabel(s.status);
                      return (
                        <tr key={s.id}>
                          <td className="px-5 py-4 font-bold">{s.sku}</td>
                          <td className="px-5 py-4 text-xs">
                            {s.action_type === "PUT_LISTING" ? "Publish Product" : s.action_type === "PRICE_STOCK_PATCH" ? "Price / Stock Update" : "Quick Update"}
                          </td>
                          <td className="px-5 py-4 text-xs font-medium">{formatIST(s.scheduled_at)}</td>
                          <td className="px-5 py-4">
                            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${badge.colorClass}`}>{badge.label}</span>
                          </td>
                          <td className="px-5 py-4 text-xs text-muted-foreground max-w-xs">{s.error_summary || "Ready"}</td>
                          <td className="px-5 py-4 text-right space-x-2">
                            {s.status === "PENDING" && (
                              <>
                                <Button size="sm" variant="outline" onClick={() => setRescheduleTarget(s)}>Change Time</Button>
                                <Button size="sm" variant="ghost" className="text-red-500" onClick={() => handleCancelSchedule(s.id)}>Cancel</Button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {schedules.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">
                          No scheduled products yet. Choose &quot;Schedule for Later&quot; when listing or editing any product.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}

          {/* ═══════════════ TAB 4: SAVED PROFILES & PUBLISH HISTORY ═══════════════ */}
          {activeTab === "profiles" && (
            <div className="space-y-6">
              <Card className={`rounded-2xl border ${isDark ? "bg-slate-900 border-slate-800" : "bg-white"}`}>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2"><BookmarkCheck className="w-5 h-5 text-indigo-500" /> Saved Brand &amp; Company Profiles</CardTitle>
                    <CardDescription>Save Brand, Manufacturer, Packer, and Country of Origin once to auto-fill new listings.</CardDescription>
                  </div>
                  <Button onClick={() => setTemplateModalOpen(true)} className="rounded-full gap-1">
                    <Plus className="w-4 h-4" /> New Profile
                  </Button>
                </CardHeader>
                <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {templates.map((t) => (
                    <div key={t.id} className={`p-4 rounded-xl border ${isDark ? "border-slate-800 bg-slate-800/40" : "border-slate-200 bg-slate-50"}`}>
                      <div className="flex justify-between items-start">
                        <div className="font-bold">{t.template_name}</div>
                        <button onClick={() => handleDeleteTemplate(t.id)} className="text-red-500"><Trash2 className="w-4 h-4" /></button>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">Brand: {t.defaults?.brand || "—"} • Origin: {t.defaults?.country_of_origin || "India"}</p>
                    </div>
                  ))}
                  {templates.length === 0 && <p className="text-sm text-muted-foreground">No saved profiles yet.</p>}
                </CardContent>
              </Card>

              <Card className={`rounded-2xl border ${isDark ? "bg-slate-900 border-slate-800" : "bg-white"}`}>
                <CardHeader>
                  <CardTitle>Publish History</CardTitle>
                  <CardDescription>Status of products and updates sent to Amazon.</CardDescription>
                </CardHeader>
                <CardContent className="p-0 overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs uppercase bg-muted/40 text-muted-foreground">
                      <tr>
                        <th className="px-5 py-3">Product Code (SKU)</th>
                        <th className="px-5 py-3">Type</th>
                        <th className="px-5 py-3">Sent At</th>
                        <th className="px-5 py-3">Status</th>
                        <th className="px-5 py-3">Amazon Feedback</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {submissions.map((sub) => {
                        const badge = submissionStatusLabel(sub.status);
                        return (
                          <tr key={sub.id}>
                            <td className="px-5 py-3 font-bold">{sub.sku || "—"}</td>
                            <td className="px-5 py-3 text-xs">{sub.submission_type === "JSON_LISTINGS_FEED" ? "Multiple Items / Options" : "Single Product"}</td>
                            <td className="px-5 py-3 text-xs">{formatIST(sub.submitted_at)}</td>
                            <td className="px-5 py-3">
                              <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${badge.colorClass}`}>{badge.label}</span>
                            </td>
                            <td className="px-5 py-3 text-xs text-muted-foreground">
                              {sub.issues?.length > 0 ? sub.issues[0].message : "No issues reported"}
                            </td>
                          </tr>
                        );
                      })}
                      {submissions.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-6 py-10 text-center text-muted-foreground">No publish history yet.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </div>
          )}
        </>
      )}

      {/* Modal: Schedule Publish (Step 4) */}
      <Dialog open={schedulePickerOpen} onOpenChange={setSchedulePickerOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule Automatic Publish</DialogTitle>
            <DialogDescription>Choose when your product should go live on Amazon (Indian Standard Time).</DialogDescription>
          </DialogHeader>
          <Input type="datetime-local" value={scheduleDateTime} onChange={(e) => setScheduleDateTime(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setSchedulePickerOpen(false)}>Cancel</Button>
            <Button onClick={handleSchedulePublish} disabled={isBusy}>
              {isBusy ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Confirm Schedule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Live SKU Quick Edit / Fix / Schedule */}
      <Dialog open={!!editDrawerItem} onOpenChange={(o) => !o && setEditDrawerItem(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editScheduleMode ? "Schedule Price / Stock Update" : "Edit / Fix Product Details"}</DialogTitle>
            <DialogDescription>Product Code (SKU): {editDrawerItem?.sku}</DialogDescription>
          </DialogHeader>
          {editDrawerItem && (
            <div className="space-y-3">
              {editDrawerItem.originalIssues?.length > 0 && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-xs space-y-1">
                  {editDrawerItem.originalIssues.map((iss: any, idx: number) => (
                    <div key={idx}>• <b>{iss.field}:</b> {iss.message}</div>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold block mb-1">Selling Price (₹ incl. GST)</label>
                  <Input
                    type="number"
                    value={editDrawerItem.price ?? ""}
                    onChange={(e) => setEditDrawerItem({ ...editDrawerItem, price: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">MRP on Box (₹ incl. GST)</label>
                  <Input
                    type="number"
                    value={editDrawerItem.mrp ?? ""}
                    onChange={(e) => setEditDrawerItem({ ...editDrawerItem, mrp: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold block mb-1">Who Will Pack &amp; Deliver?</label>
                  <select
                    value={editDrawerItem.fulfillment_channel || "FBA"}
                    onChange={(e) => setEditDrawerItem({ ...editDrawerItem, fulfillment_channel: e.target.value })}
                    className={`w-full h-9 px-2.5 rounded-lg border text-xs ${isDark ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"}`}
                  >
                    <option value="FBA">Amazon Delivers (FBA)</option>
                    <option value="MFN">Self-Ship (You Pack &amp; Courier)</option>
                  </select>
                </div>
                {editDrawerItem.fulfillment_channel !== "FBA" && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs font-semibold block mb-1">Stock (Pieces)</label>
                      <Input
                        type="number"
                        value={editDrawerItem.quantity ?? 0}
                        onChange={(e) => setEditDrawerItem({ ...editDrawerItem, quantity: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold block mb-1">Days to Dispatch</label>
                      <Input
                        type="number"
                        min={1}
                        max={30}
                        value={editDrawerItem.handling_time ?? 2}
                        onChange={(e) => setEditDrawerItem({ ...editDrawerItem, handling_time: e.target.value })}
                      />
                    </div>
                  </div>
                )}
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Product Name / Title</label>
                <Input
                  value={editDrawerItem.title ?? ""}
                  onChange={(e) => setEditDrawerItem({ ...editDrawerItem, title: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Product Description</label>
                <Textarea
                  rows={2}
                  value={editDrawerItem.description ?? ""}
                  onChange={(e) => setEditDrawerItem({ ...editDrawerItem, description: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Hidden Search Words (words buyers type)</label>
                <Input
                  value={editDrawerItem.generic_keyword ?? ""}
                  onChange={(e) => setEditDrawerItem({ ...editDrawerItem, generic_keyword: e.target.value })}
                />
              </div>
              {editScheduleMode && (
                <div>
                  <label className="text-xs font-semibold block mb-1">Schedule Date &amp; Time (IST)</label>
                  <Input type="datetime-local" value={editScheduleTime} onChange={(e) => setEditScheduleTime(e.target.value)} />
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDrawerItem(null)}>Cancel</Button>
            <Button onClick={submitLiveEditOrSchedule} disabled={isBusy}>
              {isBusy ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              {editScheduleMode ? "Schedule Update" : "Save & Update Amazon"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Reschedule */}
      <Dialog open={!!rescheduleTarget} onOpenChange={(o) => !o && setRescheduleTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change Scheduled Time</DialogTitle>
            <DialogDescription>SKU: {rescheduleTarget?.sku}</DialogDescription>
          </DialogHeader>
          <Input type="datetime-local" value={rescheduleTime} onChange={(e) => setRescheduleTime(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRescheduleTarget(null)}>Cancel</Button>
            <Button onClick={handleReschedule} disabled={isBusy}>Save New Time</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: New Brand Profile */}
      <Dialog open={templateModalOpen} onOpenChange={setTemplateModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Saved Brand &amp; Company Profile</DialogTitle>
            <DialogDescription>Save your default details once to auto-fill future products.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Profile Name (e.g. MyBrand Apparel)" value={newTemplateName} onChange={(e) => setNewTemplateName(e.target.value)} />
            <Input placeholder="Brand Name" value={newTemplateDefaults.brand} onChange={(e) => setNewTemplateDefaults({ ...newTemplateDefaults, brand: e.target.value })} />
            <Input placeholder="Manufacturer / Factory Name" value={newTemplateDefaults.manufacturer} onChange={(e) => setNewTemplateDefaults({ ...newTemplateDefaults, manufacturer: e.target.value })} />
            <Input placeholder="Packer Name & Full Address (printed on box)" value={newTemplateDefaults.packer_contact_information} onChange={(e) => setNewTemplateDefaults({ ...newTemplateDefaults, packer_contact_information: e.target.value })} />
            <Input placeholder="Country Where Made (e.g. India)" value={newTemplateDefaults.country_of_origin} onChange={(e) => setNewTemplateDefaults({ ...newTemplateDefaults, country_of_origin: e.target.value })} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTemplateModalOpen(false)}>Cancel</Button>
            <Button onClick={handleCreateTemplate} disabled={isBusy}>Save Profile</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
