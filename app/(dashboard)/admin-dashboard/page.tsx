

"use client";
import { API_BASE_URL } from "@/lib/config";

import { useEffect, useState, Fragment, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import {
  RefreshCw, Search, ArrowUpRight, ArrowDownRight,
  Users, ShieldCheck, ShieldOff, TrendingUp,
  Wallet, IndianRupee, ChevronDown, ChevronUp,
  MessageSquare, BarChart2, Globe, Tag,
  Activity, MousePointerClick, AlertOctagon, Clock, Download, ArrowLeft,
  Package, MessageCircle, ExternalLink, CheckCircle2, ShoppingBag,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const ADMIN_EMAIL = (process.env.NEXT_PUBLIC_ADMIN_EMAIL || "") || "syatharthdelhi@gmail.com";

const TIER_PRICE: Record<string, number> = { free: 0, starter: 499, basic: 1999, premium: 2999 };

const inr = (n: number) => "₹" + n.toLocaleString("en-IN");
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const fmt = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));

interface Stats {
  total_users: number;
  verified_users: number;
  unverified_users: number;
  recent_signups_7days: number;
  ads_connected_users: number;

  by_tier: { free: number; starter?: number; basic: number; premium: number };
}

interface PromoCode {
  id: number;
  code: string;
  discount_percentage: number;
  max_uses_per_user: number;
  marketing_channel: string;
  is_active: boolean;
  valid_from: string | null;
  expires_at: string | null;
  created_at: string;
  total_redemptions: number;
  redemptions: {
    user_id: number;
    email: string;
    first_name: string;
    last_name: string;
    redeemed_at: string;
  }[];
}

interface UserRow {
  id: number;
  first_name: string;
  last_name: string;
  email: string;

  subscription_tier: "free" | "starter" | "basic" | "premium" | "enterprise";
  is_verified: boolean;
  is_active: boolean;
  ads_connected: boolean;
  ai_chat_used: number;
  ai_chat_month: string;
  analysis_used: number;
  analysis_month: string | null;
  sov_used: number;
  sov_month: string | null;
  keyword_tracker_used: number;
  keyword_tracker_month: string | null;
  ki_searches_used: number;
  ki_cycle_start: string | null;
  created_at: string;
  updated_at: string;
  business_name: string | null;
  location: string | null;
  business_interests: string[] | null;
  subscription_expires_at: string | null;
  scheduled_downgrade_to: string | null;
  onboarding_completed: boolean;
  onboarding_goal: string | null;
  onboarding_marketplace: string | null;
  onboarding_details: string | null;
  seller_id: string | null;
  seller_sync_status: string | null;
  sp_api_connected: boolean;
  mobile_number: string | null;
  total_amount_paid: number;
}

interface BehaviorLog {
  id: number;
  user_id: number | null;
  session_id: string;
  event_type: string;
  page_path: string;
  properties: Record<string, any>;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
  user_email: string | null;
}

export default function AdminDashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();

  const downloadLatestInvoice = async (userId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await fetch(`${API_BASE_URL}/api/payments/invoice/latest/${userId}`, {
        method: "GET",
        credentials: "include",
      });
      if (!res.ok) throw new Error("No paid invoices found for this user");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `invoice_user_${userId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error: any) {
      console.error(error);
      toast({ title: "Invoice Error", description: error.message, variant: "destructive" });
    }
  };
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterTier, setFilterTier] = useState("all");
  const [filterVerified, setFilterVerified] = useState("all");
  const [filterActive, setFilterActive] = useState("all");
  const [filterMonth, setFilterMonth] = useState("all");
  const [filterMarketplace, setFilterMarketplace] = useState("all");
  const [filterDate, setFilterDate] = useState("all");
  const [lastUpd, setLastUpd] = useState(new Date());
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [expandedPromoId, setExpandedPromoId] = useState<number | null>(null);
  const [sortField, setSortField] = useState<keyof UserRow>("created_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [selectedMonth, setSelectedMonth] = useState<{ date: string; dateObj: Date } | null>(null);
  const [activeTooltipMonth, setActiveTooltipMonth] = useState<string | null>(null);
  const [userPage, setUserPage] = useState<number>(1);
  const [userPageSize, setUserPageSize] = useState<number>(50);

  // Tab & User Behavior logs state
  const [activeTab, setActiveTab] = useState<"overview" | "behavior" | "promo" | "compliance" | "seller_orders" | "listing_orders" | "attribution">("overview");

  // Attribution & Google Ads Conversions state
  interface AttributionChannelRow {
    channel: string;
    sub_channel: string;
    utm_campaign: string | null;
    utm_content: string | null;
    signups: number;
    paid_users: number;
  }
  interface GoogleAdsConvRow {
    id: number;
    user_id: number;
    payment_order_id: number | null;
    plan_id: string;
    gclid: string | null;
    gbraid: string | null;
    wbraid: string | null;
    sha256_email: string | null;
    conversion_name: string;
    conversion_time: string;
    conversion_value: number;
    conversion_currency: string;
    order_id: string;
    upload_status: string;
    upload_error: string | null;
    uploaded_at: string | null;
    created_at: string | null;
  }
  const [attrChannels, setAttrChannels] = useState<AttributionChannelRow[]>([]);
  const [attrConvCounts, setAttrConvCounts] = useState<Record<string, number>>({});
  const [googleAdsConvs, setGoogleAdsConvs] = useState<GoogleAdsConvRow[]>([]);
  const [attrStatusFilter, setAttrStatusFilter] = useState<string>("all");
  const [attrLoading, setAttrLoading] = useState<boolean>(false);
  const [attrCsvDownloading, setAttrCsvDownloading] = useState<boolean>(false);

  const fetchAttributionData = async (statusFilter: string = attrStatusFilter) => {
    setAttrLoading(true);
    try {
      const convUrl =
        statusFilter && statusFilter !== "all"
          ? `${API_BASE_URL}/api/admin/attribution/google-ads-conversions?status=${encodeURIComponent(statusFilter)}&limit=200`
          : `${API_BASE_URL}/api/admin/attribution/google-ads-conversions?limit=200`;

      const [sumRes, convRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/admin/attribution/summary`, {
          credentials: "include",
          cache: "no-store",
        }),
        fetch(convUrl, {
          credentials: "include",
          cache: "no-store",
        }),
      ]);

      if (sumRes.ok) {
        const sumData = await sumRes.json();
        setAttrChannels(sumData.channels || []);
        setAttrConvCounts(sumData.google_ads_conversions || {});
      }
      if (convRes.ok) {
        const convData = await convRes.json();
        setGoogleAdsConvs(Array.isArray(convData) ? convData : []);
      }
      setLastUpd(new Date());
    } catch (err) {
      console.error("Error fetching attribution data:", err);
    } finally {
      setAttrLoading(false);
    }
  };

  const downloadGoogleAdsCsv = async (markUploaded: boolean) => {
    setAttrCsvDownloading(true);
    try {
      const endpoint = `/api/admin/attribution/google-ads-conversions.csv?status=pending${markUploaded ? "&mark_uploaded=true" : ""}`;
      await downloadBehaviorFile(
        endpoint,
        `google_ads_plan_purchase_${new Date().toISOString().slice(0, 10)}.csv`,
        "Failed to export Google Ads CSV"
      );
      toast({
        title: "CSV Exported",
        description: markUploaded
          ? "Pending conversions downloaded and marked as uploaded."
          : "Pending conversions downloaded in Google Ads format.",
      });
      if (markUploaded) {
        fetchAttributionData();
      }
    } catch (err: any) {
      toast({
        title: "Export Error",
        description: err.message || "Failed to download CSV.",
        variant: "destructive",
      });
    } finally {
      setAttrCsvDownloading(false);
    }
  };

  // Listing Wallet & Orders state
  interface ListingServiceAdminOrder {
    id: number;
    batch_id: string;
    user_id: number;
    user_email: string;
    contact_full_name: string;
    contact_mobile: string;
    platform: string;
    listings_bought: number;
    listings_done: number;
    rate_per_listing: number;
    amount_inr: number;
    wallet_balance_inr: number;
    notes: string | null;
    status: string;
    created_at: string | null;
    updated_at: string | null;
    completed_at: string | null;
  }
  interface ListingOrdersSummary {
    total_orders: number;
    unpaid_leads?: number;
    total_listings_bought: number;
    total_listings_done: number;
    total_revenue_inr: number;
    total_wallet_balance_inr: number;
    platform_breakdown: {
      amazon: { orders: number; bought: number; done: number };
      flipkart: { orders: number; bought: number; done: number };
      meesho: { orders: number; bought: number; done: number };
    };
  }
  const [listingOrders, setListingOrders] = useState<ListingServiceAdminOrder[]>([]);
  const [listingOrdersSummary, setListingOrdersSummary] = useState<ListingOrdersSummary | null>(null);
  const [listingOrdersLoading, setListingOrdersLoading] = useState(false);
  const [listingOrdersSearch, setListingOrdersSearch] = useState("");
  const [listingPlatformFilter, setListingPlatformFilter] = useState("all");
  const [listingStatusFilter, setListingStatusFilter] = useState("all");
  const [draftDoneMap, setDraftDoneMap] = useState<Record<number, string>>({});
  const [savingOrderId, setSavingOrderId] = useState<number | null>(null);

  const fetchListingOrders = async () => {
    setListingOrdersLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/listing-services/admin/orders`, {
        credentials: "include",
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        const rows: ListingServiceAdminOrder[] = data.orders || [];
        setListingOrders(rows);
        setListingOrdersSummary(data.summary || null);
        const initialDrafts: Record<number, string> = {};
        rows.forEach((r) => {
          initialDrafts[r.id] = String(r.listings_done);
        });
        setDraftDoneMap(initialDrafts);
      }
    } catch (err) {
      console.error("Error fetching listing orders:", err);
    } finally {
      setListingOrdersLoading(false);
    }
  };

  const handleSaveListingDone = async (order: ListingServiceAdminOrder) => {
    const rawVal = draftDoneMap[order.id] ?? String(order.listings_done);
    const parsed = parseInt(rawVal, 10);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > order.listings_bought) {
      toast({
        title: "Invalid Number",
        description: `Enter a number between 0 and ${order.listings_bought}.`,
        variant: "destructive",
      });
      return;
    }

    setSavingOrderId(order.id);
    try {
      const res = await fetch(`${API_BASE_URL}/api/listing-services/admin/orders/${order.id}/progress`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ listings_done: parsed }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.detail || "Failed to update progress");
      }
      toast({
        title: "Progress Updated",
        description: `Order #${order.id} (${order.platform.toUpperCase()}): ${parsed} / ${order.listings_bought} listings done.`,
      });
      fetchListingOrders();
    } catch (err: any) {
      toast({
        title: "Update Failed",
        description: err.message || "Unable to update listing count.",
        variant: "destructive",
      });
    } finally {
      setSavingOrderId(null);
    }
  };

  // Seller Setup Orders state
  interface SellerOrder {
    id: number;
    user_id: number;
    user_email: string;
    contact_full_name: string;
    contact_mobile: string;
    gst_number: string | null;
    platforms: string[];
    amount: number;
    currency: string;
    status: string;
    created_at: string;
    paid_at: string | null;
  }
  interface SellerOrdersSummary {
    total_orders: number;
    paid_orders: number;
    unpaid_orders: number;
    total_revenue: number;
    platform_counts: { amazon: number; flipkart: number; meesho: number };
  }
  const [sellerOrders, setSellerOrders] = useState<SellerOrder[]>([]);
  const [sellerOrdersSummary, setSellerOrdersSummary] = useState<SellerOrdersSummary | null>(null);
  const [sellerOrdersLoading, setSellerOrdersLoading] = useState(false);
  const [sellerOrdersSearch, setSellerOrdersSearch] = useState("");
  const [sellerPlatformFilter, setSellerPlatformFilter] = useState("all");
  const [sellerStatusFilter, setSellerStatusFilter] = useState("all");

  const fetchSellerOrders = async () => {
    setSellerOrdersLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/seller-services/admin/orders`, {
        credentials: "include",
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setSellerOrders(data.orders || []);
        setSellerOrdersSummary(data.summary || null);
      }
    } catch (err) {
      console.error("Error fetching seller orders:", err);
    } finally {
      setSellerOrdersLoading(false);
    }
  };
  const [behaviorLogs, setBehaviorLogs] = useState<BehaviorLog[]>([]);
  const [behaviorLimit, setBehaviorLimit] = useState<number>(100);
  const [behaviorSearch, setBehaviorSearch] = useState<string>("");
  const [behaviorFilterType, setBehaviorFilterType] = useState<string>("all");
  const [behaviorLoading, setBehaviorLoading] = useState<boolean>(false);
  const [behaviorCsvLoading, setBehaviorCsvLoading] = useState<boolean>(false);
  const [expandedLogIds, setExpandedLogIds] = useState<Record<number, boolean>>({});
  const toggleLogExpanded = (id: number) => {
    setExpandedLogIds(prev => ({ ...prev, [id]: !prev[id] }));
  };
  const [behaviorEmailFilter, setBehaviorEmailFilter] = useState<string>("");
  const [behaviorPathFilter, setBehaviorPathFilter] = useState<string>("");
  const [behaviorHidePageViews, setBehaviorHidePageViews] = useState<boolean>(false);
  const [behaviorPage, setBehaviorPage] = useState<number>(0);

  // Compliance Logs state
  interface ComplianceLog {
    id: number;
    listing_id: number;
    user_id: number;
    user_email: string;
    user_name: string;
    agreed_to_accuracy: boolean;
    agreed_to_legal_responsibility: boolean;
    published_images: string[];
    published_data_snapshot: any;
    created_at: string;
  }
  const [complianceLogs, setComplianceLogs] = useState<ComplianceLog[]>([]);
  const [complianceLoading, setComplianceLoading] = useState(false);
  const [compliancePage, setCompliancePage] = useState(1);
  const [complianceTotalPages, setComplianceTotalPages] = useState(1);
  const [complianceSearch, setComplianceSearch] = useState("");
  const [selectedLog, setSelectedLog] = useState<ComplianceLog | null>(null);
  const [isSnapshotOpen, setIsSnapshotOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    if (user.email !== ADMIN_EMAIL) { router.push("/dashboard"); return; }
    fetchStats();
    fetchSellerOrders();
    fetchListingOrders();
  }, [user]);

  useEffect(() => {
    if (activeTab === "behavior" && user?.email === ADMIN_EMAIL) {
      fetchBehaviorLogs();
    }
    if (activeTab === "compliance" && user?.email === ADMIN_EMAIL) {
      fetchComplianceLogs();
    }
    if (activeTab === "seller_orders" && user?.email === ADMIN_EMAIL) {
      fetchSellerOrders();
    }
    if (activeTab === "listing_orders" && user?.email === ADMIN_EMAIL) {
      fetchListingOrders();
    }
    if (activeTab === "attribution" && user?.email === ADMIN_EMAIL) {
      fetchAttributionData();
    }
  }, [activeTab]);

  const fetchComplianceLogs = async (pg: number = compliancePage) => {
    setComplianceLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/compliance-logs?page=${pg}&limit=20`, {
        credentials: "include",
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setComplianceLogs(data.data || []);
        setComplianceTotalPages(data.pagination?.total_pages || 1);
      }
    } catch (err) {
      console.error("Error fetching compliance logs:", err);
    } finally {
      setComplianceLoading(false);
    }
  };

  const fetchStats = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/stats`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) { router.push("/dashboard"); return; }
      const data = await res.json();
      setStats(data.stats);
      setUsers(data.users);
      setPromoCodes(data.promo_codes || []);
      setLastUpd(new Date());
    } catch { router.push("/dashboard"); }
    finally { setIsLoading(false); }
  };

  const fetchBehaviorLogs = async (limitVal: number = behaviorLimit) => {
    setBehaviorLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/behavior-logs?limit=${limitVal}`, {
        credentials: "include",
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setBehaviorLogs(data);
        setLastUpd(new Date());
      }
    } catch (err) {
      console.error("Error fetching behavior logs:", err);
    } finally {
      setBehaviorLoading(false);
    }
  };

  const downloadBehaviorFile = async (endpoint: string, filename: string, errorMsg: string) => {
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: "GET",
      credentials: "include",
    });
    if (!res.ok) throw new Error(errorMsg);
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const downloadBehaviorReport = async () => {
    try {
      toast({ title: "Generating PDF...", description: "Please wait while we generate the report. This might take a few seconds." });
      await downloadBehaviorFile("/api/admin/behavior-logs/export-pdf", `behavior_logs_${new Date().getTime()}.pdf`, "Failed to generate PDF");
    } catch (error: any) {
      console.error(error);
      toast({ title: "Export Error", description: error.message, variant: "destructive" });
    }
  };

  const downloadBehaviorCsv = async () => {
    setBehaviorCsvLoading(true);
    try {
      toast({ title: "Exporting Excel (CSV)...", description: "Streaming all behavior logs. Download will start shortly." });
      await downloadBehaviorFile("/api/admin/behavior-logs/export-csv", `behavior_logs_${new Date().getTime()}.csv`, "Failed to export Excel (CSV)");
    } catch (error: any) {
      console.error(error);
      toast({ title: "Export Error", description: error.message, variant: "destructive" });
    } finally {
      setBehaviorCsvLoading(false);
    }
  };

  const handleLimitChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newLimit = parseInt(e.target.value, 10);
    setBehaviorLimit(newLimit);
    fetchBehaviorLogs(newLimit);
  };

  const toggleSort = (field: keyof UserRow) => {
    if (sortField === field) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortField(field); setSortDir("asc"); }
    setUserPage(1);
  };

// Export data to Excel (.xlsx) with applied filters
  const exportToExcel = async () => {
    const rows = filtered;
    if (rows.length === 0) {
      toast({ title: "Nothing to export", description: "No users match the current filters.", variant: "destructive" });
      return;
    }

    // Dynamic filename based on active filters
    const parts: string[] = ["users"];
    if (filterTier !== "all") parts.push(filterTier);
    if (filterVerified !== "all") parts.push(filterVerified);
    if (filterActive !== "all") parts.push(filterActive);
    if (filterMonth !== "all") parts.push(filterMonth.replace(/ /g, "_"));
    if (filterMarketplace !== "all") parts.push(filterMarketplace);
    if (filterDate !== "all") parts.push(filterDate.replace(/ /g, "_"));
    if (search) parts.push("search");

    const sheetData = rows.map((u, i) => ({
      "#": i + 1,
      "First Name": u.first_name ?? "",
      "Last Name": u.last_name ?? "",
      "Email": u.email ?? "",
      "Mobile": u.mobile_number ?? "",
      "Tier": u.subscription_tier ?? "",
      "Business": u.business_name ?? "",
      "Location": u.location ?? "",
      "Marketplace": u.onboarding_marketplace ?? "",
      "Interests": Array.isArray(u.business_interests) ? u.business_interests.join(", ") : (u.business_interests ?? ""),
      "Joined Date": u.created_at
        ? new Date(u.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
        : "",
    }));

    try {
      // Dynamically load XLSX library if not already present on window
      const getXLSX = async (): Promise<any> => {
        if (typeof window !== "undefined" && (window as any).XLSX) {
          return (window as any).XLSX;
        }
        return new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
          script.onload = () => resolve((window as any).XLSX);
          script.onerror = () => reject(new Error("CDN load failed"));
          document.head.appendChild(script);
        });
      };

      const XLSXLib = await getXLSX();
      const ws = XLSXLib.utils.json_to_sheet(sheetData);

      ws["!cols"] = [
        { wch: 4 },  // #
        { wch: 14 }, // First Name
        { wch: 14 }, // Last Name
        { wch: 28 }, // Email
        { wch: 14 }, // Mobile
        { wch: 10 }, // Tier
        { wch: 20 }, // Business
        { wch: 18 }, // Location
        { wch: 16 }, // Marketplace
        { wch: 24 }, // Interests
        { wch: 14 }, // Joined Date
      ];

      const wb = XLSXLib.utils.book_new();
      XLSXLib.utils.book_append_sheet(wb, ws, "Users");
      const filename = `${parts.join("_")}_${new Date().toISOString().slice(0, 10)}.xlsx`;
      XLSXLib.writeFile(wb, filename);
      toast({ title: `Exported ${rows.length} user${rows.length !== 1 ? "s" : ""} to Excel`, description: filename });
    } catch {
      // Fallback: Excel XML Spreadsheet format (.xls) if CDN cannot be reached
      const headers = ["#", "First Name", "Last Name", "Email", "Mobile", "Tier", "Business", "Location", "Marketplace", "Interests", "Joined Date"];
      const escapeXml = (v: any) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      
      let xml = '<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>\n';
      xml += '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n';
      xml += '<Worksheet ss:Name="Users"><Table>\n';
      xml += '<Row>' + headers.map(h => `<Cell><Data ss:Type="String"><b>${escapeXml(h)}</b></Data></Cell>`).join("") + '</Row>\n';
      
      sheetData.forEach(row => {
        xml += '<Row>' + Object.values(row).map(val => `<Cell><Data ss:Type="String">${escapeXml(val)}</Data></Cell>`).join("") + '</Row>\n';
      });
      xml += '</Table></Worksheet></Workbook>';

      const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const filename = `${parts.join("_")}_${new Date().toISOString().slice(0, 10)}.xls`;
      link.href = url;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast({ title: `Exported ${rows.length} user${rows.length !== 1 ? "s" : ""} to Excel`, description: filename });
    }
  };

  const handleRecoverUser = async (e: React.MouseEvent, userId: number) => {
    e.stopPropagation();
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/users/${userId}/recover`, {
        method: "PATCH",
        credentials: "include",
      });
      if (res.ok) {
        toast({
          title: "Account Recovered",
          description: "The user account is now active again.",
        });
        setUsers(users.map(u => u.id === userId ? { ...u, is_active: true } : u));
      } else {
        toast({ title: "Recovery failed", variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Error recovering account", variant: "destructive" });
    }
  };

  const togglePromoStatus = async (e: React.MouseEvent, promoId: number) => {
    e.stopPropagation();
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/promo/${promoId}/toggle`, {
        method: "PATCH",
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setPromoCodes(prev => prev.map(p =>
          p.id === promoId ? { ...p, is_active: data.is_active } : p
        ));
      }
    } catch (err) {
      console.error("Failed to toggle promo code status", err);
    }
  };

  const starterCount = stats?.by_tier?.starter ?? 0;
  const basicCount = stats?.by_tier?.basic ?? 0;
  const premiumCount = stats?.by_tier?.premium ?? 0;
  const freeCount = stats?.by_tier?.free ?? 0;



  const tierTotal = freeCount + starterCount + basicCount + premiumCount;
  const totalMRR = starterCount * TIER_PRICE.starter + basicCount * TIER_PRICE.basic + premiumCount * TIER_PRICE.premium;
  const paidUsers = starterCount + basicCount + premiumCount;

  const chartData = useMemo(() => {
    const data: { date: string; users: number; dateObj: Date }[] = [];
    const sortedUsers = [...users].filter(u => u.created_at).sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

    if (sortedUsers.length === 0) return [];

    const earliestDate = new Date(sortedUsers[0].created_at);
    const now = new Date();

    let curr = new Date(earliestDate.getFullYear(), earliestDate.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 1);

    while (curr <= end) {
      const monthStr = curr.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
      data.push({ date: monthStr, users: 0, dateObj: new Date(curr) });
      curr.setMonth(curr.getMonth() + 1);
    }

    users.forEach(u => {
      if (!u.created_at) return;
      const uDate = new Date(u.created_at);
      const monthStr = uDate.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
      const monthData = data.find(d => d.date === monthStr);
      if (monthData) {
        monthData.users += 1;
      }
    });

    return data;
  }, [users]);

  const dayChartData = useMemo(() => {
    if (!selectedMonth) return [];

    const year = selectedMonth.dateObj.getFullYear();
    const month = selectedMonth.dateObj.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const days: { date: string; users: number; fullDate: string }[] = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      days.push({
        date: `${day}`,
        users: 0,
        fullDate: d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
      });
    }

    users.forEach(u => {
      if (!u.created_at) return;
      const uDate = new Date(u.created_at);
      if (uDate.getFullYear() === year && uDate.getMonth() === month) {
        const dayIndex = uDate.getDate() - 1;
        if (days[dayIndex]) {
          days[dayIndex].users += 1;
        }
      }
    });

    return days;
  }, [selectedMonth, users]);

  const handleMonthClick = (item: { date: string; dateObj: Date }) => {
    if (selectedMonth) return;
    const isHoverSupported = typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches;

    if (isHoverSupported) {
      // Desktop: clicking dot directly opens day-wise
      setSelectedMonth({ date: item.date, dateObj: item.dateObj });
    } else {
      // Mobile / Touchscreen:
      // First tap shows the tooltip and displays monthly count.
      // Second tap on the same month opens the day-wise view.
      if (activeTooltipMonth === item.date) {
        setSelectedMonth({ date: item.date, dateObj: item.dateObj });
        setActiveTooltipMonth(null);
      } else {
        setActiveTooltipMonth(item.date);
      }
    }
  };

  const uniqueMonths = useMemo(() => {
    const months = new Set<string>();
    users.forEach(u => {
      if (u.created_at) {
        const d = new Date(u.created_at);
        months.add(d.toLocaleDateString("en-IN", { month: "short", year: "numeric" }));
      }
    });
    return Array.from(months).sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
  }, [users]);

  const uniqueMarketplaces = useMemo(() => {
    const mps = new Set<string>();
    users.forEach(u => {
      if (u.onboarding_marketplace) {
        mps.add(u.onboarding_marketplace.toLowerCase().trim());
      }
    });
    return Array.from(mps).sort();
  }, [users]);

  const { uniqueDates, dateCounts } = useMemo(() => {
    const counts: Record<string, number> = {};
    const dates: string[] = [];
    users.forEach(u => {
      if (u.created_at) {
        const d = new Date(u.created_at);
        const dateStr = d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
        if (!counts[dateStr]) {
          counts[dateStr] = 0;
          dates.push(dateStr);
        }
        counts[dateStr]++;
      }
    });
    dates.sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
    return { uniqueDates: dates, dateCounts: counts };
  }, [users]);

  const filtered = useMemo(() => {
    return users
      .filter(u => {
        const q = (search || "").toLowerCase();
        const nameMatch = `${u.first_name || ""} ${u.last_name || ""}`.toLowerCase().includes(q);
        const emailMatch = (u.email || "").toLowerCase().includes(q);
        const bizMatch = (u.business_name || "").toLowerCase().includes(q);
        const locMatch = (u.location || "").toLowerCase().includes(q);
        const matchesSearch = !q || nameMatch || emailMatch || bizMatch || locMatch;
        const matchesTier = filterTier === "all" || u.subscription_tier === filterTier;
        const matchesVerified =
          filterVerified === "all" ||
          (filterVerified === "verified" && u.is_verified) ||
          (filterVerified === "unverified" && !u.is_verified);
        const matchesActive =
          filterActive === "all" ||
          (filterActive === "active" && u.is_active !== false) ||
          (filterActive === "deleted" && u.is_active === false);
        const matchesMarketplace = filterMarketplace === "all" || (u.onboarding_marketplace && u.onboarding_marketplace.toLowerCase() === filterMarketplace.toLowerCase());
        const matchesMonth = filterMonth === "all" || (
          u.created_at && new Date(u.created_at).toLocaleDateString("en-IN", { month: "short", year: "numeric" }) === filterMonth
        );
        const matchesDate = filterDate === "all" || (
          u.created_at && new Date(u.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) === filterDate
        );
        return matchesSearch && matchesTier && matchesVerified && matchesActive && matchesMarketplace && matchesMonth && matchesDate;
      })
      .sort((a, b) => {
        const av = a[sortField] ?? "";
        const bv = b[sortField] ?? "";
        return sortDir === "asc"
          ? String(av).localeCompare(String(bv))
          : String(bv).localeCompare(String(av));
      });
  }, [users, search, filterTier, filterVerified, filterActive, filterMarketplace, filterMonth, filterDate, sortField, sortDir]);

  const totalUserPages = Math.max(1, Math.ceil(filtered.length / userPageSize));
  const safeUserPage = Math.min(Math.max(1, userPage), totalUserPages);
  const paginatedUsers = useMemo(() => {
    return filtered.slice((safeUserPage - 1) * userPageSize, safeUserPage * userPageSize);
  }, [filtered, safeUserPage, userPageSize]);

  if (isLoading) return (
    <div style={{
      display: "flex", flexDirection: "column", alignItems: "center",
      justifyContent: "center", minHeight: 400, fontFamily: "Inter, sans-serif",
    }}>
      <div style={{
        width: 36, height: 36, borderRadius: "50%",
        border: "3px solid #e2e8f0", borderTop: "3px solid #6366f1",
        animation: "spin 0.8s linear infinite",
      }} />
      <p style={{ marginTop: 12, color: "#94a3b8", fontSize: 13 }}>Loading…</p>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  const SortIcon = ({ field }: { field: keyof UserRow }) =>
    sortField === field
      ? sortDir === "asc" ? <ChevronUp size={11} /> : <ChevronDown size={11} />
      : <span style={{ opacity: 0.3 }}><ChevronDown size={11} /></span>;

  const Th = ({ label, field }: { label: string; field?: keyof UserRow }) => (
    <th
      onClick={() => field && toggleSort(field)}
      style={{
        padding: "10px 14px", textAlign: "left", fontSize: 10, fontWeight: 700,
        color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em",
        whiteSpace: "nowrap", borderBottom: "1px solid #f1f5f9",
        background: "#f8fafc", cursor: field ? "pointer" : "default",
        userSelect: "none",
      }}
    >
      <span style={{ display: "flex", alignItems: "center", gap: 3 }}>
        {label} {field && <SortIcon field={field} />}
      </span>
    </th>
  );

  return (
    <div style={{ fontFamily: "Inter, -apple-system, sans-serif", color: "#1e293b" }}>
      <style>{CSS}</style>

      {/* Header */}
      <div className="flex-between mb-6 fade-in">
        <div>
          <h1 className="page-title">
            {activeTab === "overview"
              ? "Admin Overview"
              : activeTab === "behavior"
                ? "User Behavior Analytics"
                : activeTab === "promo"
                  ? "Promo Codes & Marketing"
                  : activeTab === "compliance"
                    ? "Publication Compliance Logs"
                    : activeTab === "listing_orders"
                      ? "Listing Wallet & Progress Tracker"
                      : activeTab === "attribution"
                        ? "Acquisition Attribution & Google Ads"
                        : "Assisted Seller Setup Orders"}
          </h1>
          <p className="page-subtitle">
            {activeTab === "overview"
              ? "Full user database — all columns visible."
              : activeTab === "behavior"
                ? "Detailed clickstreams, page views, and user journeys."
                : activeTab === "promo"
                  ? "Track active promotional campaigns and redemptions."
                  : activeTab === "compliance"
                    ? "Immutable proof-of-publish records. Every listing ever pushed live."
                    : activeTab === "listing_orders"
                      ? "Track wallet-purchased listings per platform and update how many listings are completed."
                      : activeTab === "attribution"
                        ? "Track signups by channel (Instagram Reels, Posts, Facebook, Google) and Google Ads Plan purchase conversions."
                        : "Direct assisted seller onboarding bookings & WhatsApp contacts."}
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 11, color: "#94a3b8" }}>
            Updated {lastUpd.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
          </span>
          <button
            onClick={
              activeTab === "overview"
                ? fetchStats
                : activeTab === "behavior"
                  ? () => fetchBehaviorLogs()
                  : activeTab === "compliance"
                    ? () => fetchComplianceLogs(compliancePage)
                    : activeTab === "listing_orders"
                      ? () => fetchListingOrders()
                      : activeTab === "attribution"
                        ? () => fetchAttributionData()
                        : () => fetchSellerOrders()
            }
            className="hdr-btn"
          >
            <RefreshCw size={13} /> Refresh
          </button>
        </div>
      </div>

      {/* Tab Switcher */}
      <div style={{
        display: "inline-flex",
        flexWrap: "wrap",
        gap: 2,
        background: "#f1f5f9",
        padding: 4,
        borderRadius: 10,
        marginBottom: 22,
        border: "1px solid #e2e8f0"
      }}>
        <button
          onClick={() => setActiveTab("overview")}
          style={{
            padding: "6px 16px",
            borderRadius: 8,
            fontSize: 12,
            fontWeight: 600,
            background: activeTab === "overview" ? "white" : "transparent",
            color: activeTab === "overview" ? "#4f46e5" : "#64748b",
            boxShadow: activeTab === "overview" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
            border: "none",
            cursor: "pointer",
            transition: "all 0.2s"
          }}
        >
          User Count
        </button>
        <button
          onClick={() => setActiveTab("behavior")}
          style={{
            padding: "6px 16px",
            borderRadius: 8,
            fontSize: 12,
            fontWeight: 600,
            background: activeTab === "behavior" ? "white" : "transparent",
            color: activeTab === "behavior" ? "#4f46e5" : "#64748b",
            boxShadow: activeTab === "behavior" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
            border: "none",
            cursor: "pointer",
            transition: "all 0.2s"
          }}
        >
          User Behavior & Journeys
        </button>
        <button
          onClick={() => setActiveTab("promo")}
          style={{
            padding: "6px 16px",
            borderRadius: 8,
            fontSize: 12,
            fontWeight: 600,
            background: activeTab === "promo" ? "white" : "transparent",
            color: activeTab === "promo" ? "#4f46e5" : "#64748b",
            boxShadow: activeTab === "promo" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
            border: "none",
            cursor: "pointer",
            transition: "all 0.2s"
          }}
        >
          Promo Codes
        </button>
        <button
          onClick={() => setActiveTab("compliance")}
          style={{
            padding: "6px 16px",
            borderRadius: 8,
            fontSize: 12,
            fontWeight: 600,
            background: activeTab === "compliance" ? "white" : "transparent",
            color: activeTab === "compliance" ? "#4f46e5" : "#64748b",
            boxShadow: activeTab === "compliance" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
            border: "none",
            cursor: "pointer",
            transition: "all 0.2s"
          }}
        >
          🛡️ Compliance Logs
        </button>
        <button
          onClick={() => setActiveTab("seller_orders")}
          style={{
            padding: "6px 16px",
            borderRadius: 8,
            fontSize: 12,
            fontWeight: 600,
            background: activeTab === "seller_orders" ? "white" : "transparent",
            color: activeTab === "seller_orders" ? "#4f46e5" : "#64748b",
            boxShadow: activeTab === "seller_orders" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
            border: "none",
            cursor: "pointer",
            transition: "all 0.2s"
          }}
        >
          Seller Setup Orders
        </button>
        <button
          onClick={() => setActiveTab("listing_orders")}
          style={{
            padding: "6px 16px",
            borderRadius: 8,
            fontSize: 12,
            fontWeight: 600,
            background: activeTab === "listing_orders" ? "white" : "transparent",
            color: activeTab === "listing_orders" ? "#4f46e5" : "#64748b",
            boxShadow: activeTab === "listing_orders" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
            border: "none",
            cursor: "pointer",
            transition: "all 0.2s"
          }}
        >
          Listing Wallet & Tracker
        </button>
        <button
          onClick={() => setActiveTab("attribution")}
          style={{
            padding: "6px 16px",
            borderRadius: 8,
            fontSize: 12,
            fontWeight: 600,
            background: activeTab === "attribution" ? "white" : "transparent",
            color: activeTab === "attribution" ? "#4f46e5" : "#64748b",
            boxShadow: activeTab === "attribution" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
            border: "none",
            cursor: "pointer",
            transition: "all 0.2s"
          }}
        >
          Attribution & Ads
        </button>
      </div>

      {activeTab === "overview" && (
        <>
          {/* KPI Cards */}
          <div className="kpi-grid fade-in" style={{ animationDelay: "0.04s" }}>
            {[
              { label: "Total Users", value: stats?.total_users ?? 0, sub: `+${stats?.recent_signups_7days ?? 0} this week`, up: true, isRupee: false, icon: <Users size={19} />, grad: "linear-gradient(135deg,#6366f1,#8b5cf6)", glow: "#6366f133" },
              { label: "New (7 Days)", value: stats?.recent_signups_7days ?? 0, sub: "recent signups", up: true, isRupee: false, icon: <TrendingUp size={19} />, grad: "linear-gradient(135deg,#06b6d4,#0284c7)", glow: "#06b6d433" },
              { label: "Verified", value: stats?.verified_users ?? 0, sub: `${pct(stats?.verified_users ?? 0, stats?.total_users ?? 0)}% of total`, up: true, isRupee: false, icon: <ShieldCheck size={19} />, grad: "linear-gradient(135deg,#10b981,#059669)", glow: "#10b98133" },
              { label: "Unverified", value: stats?.unverified_users ?? 0, sub: "pending verification", up: false, isRupee: false, icon: <ShieldOff size={19} />, grad: "linear-gradient(135deg,#f59e0b,#ef4444)", glow: "#f59e0b33" },
              { label: "Monthly Revenue", value: totalMRR, sub: `${paidUsers} paid users`, up: true, isRupee: true, icon: <IndianRupee size={19} />, grad: "linear-gradient(135deg,#10b981,#059669)", glow: "#10b98133" },
              { label: "Paid Users", value: paidUsers, sub: `${pct(paidUsers, tierTotal)}% conversion`, up: true, isRupee: false, icon: <Wallet size={19} />, grad: "linear-gradient(135deg,#f59e0b,#f97316)", glow: "#f59e0b33" },
            ].map((c, i) => (
              <div key={i} className="kpi-card" style={{ animationDelay: `${i * 0.05}s` }}>
                <div style={{ flex: 1 }}>
                  <p style={{ margin: "0 0 8px", fontSize: 10, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em" }}>{c.label}</p>
                  <p style={{ margin: "0 0 8px", fontSize: c.isRupee ? 20 : 28, fontWeight: 700, color: "#1e293b", lineHeight: 1 }}>
                    {c.isRupee ? "₹" + c.value.toLocaleString("en-IN") : c.value.toLocaleString("en-IN")}
                  </p>
                  <div style={{ display: "flex", alignItems: "center", gap: 3, fontSize: 11, color: c.up ? "#10b981" : "#ef4444" }}>
                    {c.up ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                    <span>{c.sub}</span>
                  </div>
                </div>
                <div style={{ width: 48, height: 48, borderRadius: 13, flexShrink: 0, background: c.grad, display: "flex", alignItems: "center", justifyContent: "center", color: "white", boxShadow: `0 6px 18px ${c.glow}` }}>
                  {c.icon}
                </div>
              </div>
            ))}
          </div>

          {/* User Signups Line Graph */}
          <div className="panel fade-in" style={{ marginBottom: 20, animationDelay: "0.10s" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
              <div>
                <p style={{ margin: "0 0 2px", fontSize: 15, fontWeight: 700, color: "#1e293b" }}>
                  {selectedMonth ? `User Growth — ${selectedMonth.date}` : "User Growth"}
                </p>
                <p style={{ margin: 0, fontSize: 12, color: "#94a3b8" }}>
                  {selectedMonth
                    ? `Showing day-wise signups for ${selectedMonth.date}`
                    : "New user signups per month"}
                </p>
              </div>
              {selectedMonth ? (
                <button
                  onClick={() => {
                    setSelectedMonth(null);
                    setActiveTooltipMonth(null);
                  }}
                  className="hdr-btn"
                  style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12 }}
                >
                  <ArrowLeft size={13} /> Back to Month View
                </button>
              ) : activeTooltipMonth && (
                <button
                  onClick={() => {
                    const item = chartData.find(d => d.date === activeTooltipMonth);
                    if (item) {
                      setSelectedMonth({ date: item.date, dateObj: item.dateObj });
                      setActiveTooltipMonth(null);
                    }
                  }}
                  className="hdr-btn"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    fontSize: 12,
                    color: "#6366f1",
                    borderColor: "#c7d2fe",
                    background: "#ede9fe",
                    fontWeight: 600,
                  }}
                >
                  View {activeTooltipMonth} Days →
                </button>
              )}
            </div>
            <div style={{ width: "100%", height: 300, marginTop: 16 }}>
              <ResponsiveContainer>
                <LineChart
                  data={selectedMonth ? dayChartData : chartData}
                  onClick={(e: any) => {
                    if (!selectedMonth && e && e.activePayload && e.activePayload.length) {
                      const item = e.activePayload[0].payload;
                      if (item && item.date && item.dateObj) {
                        handleMonthClick(item);
                      }
                    }
                  }}
                  style={{ cursor: selectedMonth ? "default" : "pointer" }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="date"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: "#94a3b8" }}
                    dy={10}
                    interval={selectedMonth ? (dayChartData.length > 25 ? 1 : 0) : 0}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: "#94a3b8" }}
                    dx={-10}
                    allowDecimals={false}
                  />
                  <Tooltip
                    wrapperStyle={{ pointerEvents: "auto" }}
                    content={({ active, payload }: any) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        return (
                          <div
                            style={{
                              background: "white",
                              padding: "9px 13px",
                              borderRadius: 8,
                              boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
                              border: "1px solid #e2e8f0",
                              fontSize: 12,
                              minWidth: 140,
                            }}
                          >
                            <p style={{ margin: "0 0 3px", fontSize: 12, fontWeight: 600, color: "#64748b" }}>
                              {selectedMonth ? data.fullDate : data.date}
                            </p>
                            <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: "#1e293b" }}>
                              <span style={{ color: "#6366f1" }}>{data.users}</span> {data.users === 1 ? "signup" : "signups"}
                            </p>
                            {!selectedMonth && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedMonth({ date: data.date, dateObj: data.dateObj });
                                  setActiveTooltipMonth(null);
                                }}
                                style={{
                                  marginTop: 8,
                                  padding: "5px 10px",
                                  border: "1px solid #c7d2fe",
                                  borderRadius: 6,
                                  background: "#f5f3ff",
                                  color: "#6366f1",
                                  fontSize: 11,
                                  fontWeight: 600,
                                  cursor: "pointer",
                                  width: "100%",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  gap: 4,
                                }}
                              >
                                <span>View day-wise →</span>
                              </button>
                            )}
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="users"
                    name="Signups"
                    stroke="#6366f1"
                    strokeWidth={3}
                    dot={{
                      fill: "#6366f1",
                      strokeWidth: 2,
                      r: selectedMonth ? 3 : 5,
                      cursor: selectedMonth ? "default" : "pointer",
                    }}
                    activeDot={{
                      r: selectedMonth ? 5 : 7,
                      strokeWidth: 0,
                      cursor: selectedMonth ? "default" : "pointer",
                    }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Tier + Revenue row */}
          <div className="mid-grid fade-in" style={{ animationDelay: "0.18s" }}>
            {/* Tier */}
            <div className="panel">
              <PanelHead title="Tier Distribution" sub="Users by subscription plan" />
              <div style={{ display: "flex", gap: 10, marginBottom: 18 }}>
                {[
                  { label: "Free", val: freeCount, color: "#94a3b8", bg: "#f1f5f9", border: "#e2e8f0" },
                  { label: "Starter", val: starterCount, color: "#10b981", bg: "#ecfdf5", border: "#a7f3d0" },
                  { label: "Basic", val: basicCount, color: "#6366f1", bg: "#ede9fe", border: "#c4b5fd" },
                  { label: "Premium", val: premiumCount, color: "#f59e0b", bg: "#fef3c7", border: "#fde68a" },
                ].map(t => (
                  <div key={t.label} style={{ flex: 1, padding: "12px 14px", background: t.bg, border: `1px solid ${t.border}`, borderRadius: 10 }}>
                    <p style={{ margin: "0 0 5px", fontSize: 10, fontWeight: 600, color: t.color, letterSpacing: "0.1em", textTransform: "uppercase" }}>{t.label}</p>
                    <p style={{ margin: "0 0 2px", fontSize: 22, fontWeight: 700, color: "#1e293b" }}>{t.val}</p>
                    <p style={{ margin: 0, fontSize: 11, color: "#64748b" }}>{pct(t.val, tierTotal)}%</p>
                  </div>
                ))}
              </div>
              <div style={{ height: 7, borderRadius: 5, display: "flex", overflow: "hidden", gap: 2 }}>
                <div style={{ width: `${pct(freeCount, tierTotal)}%`, background: "#94a3b8", transition: "width 0.8s ease" }} />
                <div style={{ width: `${pct(starterCount, tierTotal)}%`, background: "#10b981", transition: "width 0.85s ease" }} />
                <div style={{ width: `${pct(basicCount, tierTotal)}%`, background: "#6366f1", transition: "width 0.9s ease" }} />
                <div style={{ width: `${pct(premiumCount, tierTotal)}%`, background: "#f59e0b", transition: "width 1s ease" }} />
              </div>
            </div>

            {/* Revenue */}
            <div className="panel">
              <PanelHead title="Revenue" sub="Monthly recurring & annual" />
              <div style={{ background: "linear-gradient(135deg,#f0fdf4,#dcfce7)", border: "1px solid #bbf7d0", borderRadius: 10, padding: "14px 16px", marginBottom: 14 }}>
                <p style={{ margin: "0 0 4px", fontSize: 10, fontWeight: 600, color: "#16a34a", letterSpacing: "0.12em", textTransform: "uppercase" }}>MRR</p>
                <p style={{ margin: 0, fontSize: 26, fontWeight: 700, color: "#15803d" }}>{inr(totalMRR)}</p>
              </div>
              {[
                { label: "Starter", count: starterCount, mrr: starterCount * TIER_PRICE.starter, color: "#10b981" },
                { label: "Basic", count: basicCount, mrr: basicCount * TIER_PRICE.basic, color: "#6366f1" },
                { label: "Premium", count: premiumCount, mrr: premiumCount * TIER_PRICE.premium, color: "#f59e0b" },
              ].map((row, i, arr) => (
                <div key={row.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: i < arr.length - 1 ? "1px solid #f1f5f9" : "none" }}>
                  <span style={{ fontSize: 13, color: "#1e293b", fontWeight: 500 }}>{row.label} <span style={{ fontSize: 11, color: "#94a3b8", fontWeight: 400 }}>× {row.count}</span></span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: row.color }}>{inr(row.mrr)}</span>
                </div>
              ))}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 10, marginTop: 4, borderTop: "1px solid #f1f5f9" }}>
                <span style={{ fontSize: 11, color: "#94a3b8", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.1em" }}>ARR Projection</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: "#1e293b" }}>{inr(totalMRR * 12)}</span>
              </div>
            </div>

            {/* Quick Stats */}
            <div className="panel">
              <PanelHead title="Quick Stats" sub="Key metrics at a glance" />
              {[
                { label: "Verification Rate", value: `${pct(stats?.verified_users ?? 0, stats?.total_users ?? 0)}%`, color: "#10b981" },
                { label: "Stores Connected", value: users.filter(u => u.sp_api_connected).length, color: "#6366f1" },
                { label: "Ads Connected", value: stats?.ads_connected_users ?? 0, color: "#10b981" },
                { label: "Paid Users", value: paidUsers, color: "#6366f1" },
                { label: "Free Users", value: freeCount, color: "#94a3b8" },
                { label: "Weekly Growth", value: `+${stats?.recent_signups_7days ?? 0}`, color: "#f59e0b" },
                { label: "ARPU (Paid)", value: paidUsers ? inr(Math.round(totalMRR / paidUsers)) : "—", color: "#8b5cf6" },
              ].map((item, i, arr) => (
                <div key={item.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: i < arr.length - 1 ? "1px solid #f1f5f9" : "none" }}>
                  <span style={{ fontSize: 13, color: "#64748b" }}>{item.label}</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: item.color }}>{item.value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* â”€â”€ Full Users Table â”€â”€ */}
          <div className="panel fade-in" style={{ padding: 0, animationDelay: "0.3s", overflow: "hidden" }}>

            {/* Toolbar */}
            <div style={{ padding: "16px 22px", borderBottom: "1px solid #f1f5f9", display: "flex", flexDirection: "column", gap: 12 }}>
              {/* Row 1: title + export button */}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div>
                  <p style={{ margin: "0 0 2px", fontSize: 15, fontWeight: 700, color: "#1e293b" }}>All Users</p>
                  <p style={{ margin: 0, fontSize: 12, color: "#94a3b8" }}>{filtered.length} of {users.length} users · click a row to expand</p>
                </div>
                <button
                  onClick={exportToExcel}
                  style={{
                    display: "flex", alignItems: "center", gap: 6,
                    padding: "7px 14px", borderRadius: 8, border: "1px solid #bbf7d0",
                    background: "linear-gradient(135deg,#ecfdf5,#d1fae5)",
                    color: "#15803d", fontSize: 12, fontWeight: 600,
                    cursor: "pointer", whiteSpace: "nowrap",
                    boxShadow: "0 1px 3px rgba(16,185,129,0.15)",
                    transition: "all 0.15s",
                  }}
                  title={`Export ${filtered.length} filtered user${filtered.length !== 1 ? "s" : ""} to Excel/CSV`}
                >
                  <Download size={13} />
                  Export Excel ({filtered.length})
                </button>
              </div>
              {/* Row 2: all filters, horizontally scrollable so they never wrap/overflow */}
              <div style={{ display: "flex", gap: 8, alignItems: "center", overflowX: "auto", paddingBottom: 2 }}>
                <div style={{ position: "relative", flexShrink: 0 }}>
                  <Search size={12} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
                  <input value={search} onChange={e => { setSearch(e.target.value); setUserPage(1); }} placeholder="Search name, email, biz, location…" className="tbl-input" style={{ paddingLeft: 28, width: 220 }} />
                </div>
                <select value={filterTier} onChange={e => { setFilterTier(e.target.value); setUserPage(1); }} className="tbl-select">
                  <option value="all">All Tiers</option>
                  <option value="free">Free</option>
                  <option value="starter">Starter</option>
                  <option value="basic">Basic</option>
                  <option value="premium">Premium</option>
                  <option value="enterprise">Enterprise</option>
                </select>
                <select value={filterVerified} onChange={e => { setFilterVerified(e.target.value); setUserPage(1); }} className="tbl-select">
                  <option value="all">All Status</option>
                  <option value="verified">Verified</option>
                  <option value="unverified">Unverified</option>
                </select>
                <select value={filterActive} onChange={e => { setFilterActive(e.target.value); setUserPage(1); }} className="tbl-select">
                  <option value="all">All Accounts</option>
                  <option value="active">Active</option>
                  <option value="deleted">Deleted</option>
                </select>
                <select value={filterMonth} onChange={e => { setFilterMonth(e.target.value); setUserPage(1); }} className="tbl-select">
                  <option value="all">All Months</option>
                  {uniqueMonths.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
                <select value={filterMarketplace} onChange={e => { setFilterMarketplace(e.target.value); setUserPage(1); }} className="tbl-select">
                  <option value="all">All Marketplaces</option>
                  {uniqueMarketplaces.map(m => <option key={m} value={m}>{m.charAt(0).toUpperCase() + m.slice(1)}</option>)}
                </select>
                <select value={filterDate} onChange={e => { setFilterDate(e.target.value); setUserPage(1); }} className="tbl-select" style={{ flexShrink: 0 }}>
                  <option value="all">All Dates</option>
                  {uniqueDates.map(d => (
                    <option key={d} value={d}>
                      {d} ({dateCounts[d] || 0} users)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Table */}
            <div className="table-scroll-container">
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <Th label="User" field="first_name" />
                    <Th label="Email" field="email" />
                    <Th label="Mobile" />
                    <Th label="Tier" field="subscription_tier" />
                    <Th label="Status" field="is_verified" />
                    <Th label="Business" field="business_name" />
                    <Th label="Location" field="location" />
                    <Th label="Marketplace" field="onboarding_marketplace" />
                    <Th label="Store Linked" field="sp_api_connected" />
                    <Th label="Seller ID" field="seller_id" />
                    <Th label="Sync" field="seller_sync_status" />
                    <Th label="AI Chats" field="ai_chat_used" />
                    <Th label="Analysis" field="analysis_used" />
                    <Th label="SOV" field="sov_used" />
                    <Th label="KW Tracker" field="keyword_tracker_used" />
                    <Th label="KI Searches" field="ki_searches_used" />
                    <Th label="Total Paid" field="total_amount_paid" />
                    <Th label="Expires" field="subscription_expires_at" />
                    <Th label="Joined" field="created_at" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr><td colSpan={18} style={{ padding: 48, textAlign: "center", color: "#94a3b8", fontSize: 14 }}>No users found</td></tr>
                  ) : paginatedUsers.map(u => {
                    const hue = (u.id * 47) % 360;
                    const tierMeta = {
                      free: { color: "#64748b", bg: "#f1f5f9", border: "#e2e8f0" },
                      starter: { color: "#059669", bg: "#ecfdf5", border: "#a7f3d0" },
                      basic: { color: "#6366f1", bg: "#ede9fe", border: "#c4b5fd" },
                      premium: { color: "#f59e0b", bg: "#fef3c7", border: "#fde68a" },
                      enterprise: { color: "#c026d3", bg: "#fdf4ff", border: "#f5d0fe" },
                    }[u.subscription_tier] || { color: "#64748b", bg: "#f1f5f9", border: "#e2e8f0" };
                    const isOpen = expandedId === u.id;
                    const syncColor = {
                      COMPLETED: "#10b981", IDLE: "#94a3b8", PENDING: "#f59e0b", FAILED: "#ef4444",
                    }[u.seller_sync_status ?? "IDLE"] ?? "#94a3b8";

                    return (
                      <Fragment key={u.id}>
                        <tr key={u.id} className="tbl-row" onClick={() => setExpandedId(isOpen ? null : u.id)} style={{ cursor: "pointer" }}>

                          {/* User */}
                          <td style={{ padding: "11px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <div style={{ width: 32, height: 32, borderRadius: 9, flexShrink: 0, background: `hsl(${hue},60%,92%)`, border: `1px solid hsl(${hue},50%,82%)`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, color: `hsl(${hue},55%,38%)` }}>
                                {u.first_name?.[0]}{u.last_name?.[0]}
                              </div>
                              <div>
                                <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: "#1e293b", display: "flex", alignItems: "center", gap: 6 }}>
                                  {u.first_name || u.last_name ? `${u.first_name || ""} ${u.last_name || ""}` : "Anon User"}
                                  {u.ads_connected && (
                                    <span style={{ padding: "2px 5px", fontSize: 9, fontWeight: 700, borderRadius: 4, background: "#dcfce7", color: "#16a34a", border: "1px solid #bbf7d0", letterSpacing: "0.02em", whiteSpace: "nowrap" }}>
                                      Ads Connected 🟢
                                    </span>
                                  )}
                                </p>
                                <p style={{ margin: 0, fontSize: 10, color: "#94a3b8" }}>#{u.id}</p>
                              </div>
                              <span style={{ marginLeft: 2, color: "#94a3b8" }}>{isOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}</span>
                            </div>
                          </td>

                          {/* Email */}
                          <td style={{ padding: "11px 14px", fontSize: 12, color: "#64748b" }}>{u.email}</td>

                          {/* Mobile */}
                          <td style={{ padding: "11px 14px", fontSize: 12, color: "#64748b" }}>{fmt(u.mobile_number)}</td>

                          {/* Tier */}
                          <td style={{ padding: "11px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                              <span style={{ padding: "3px 9px", fontSize: 10, fontWeight: 600, borderRadius: 5, textTransform: "capitalize", background: tierMeta.bg, color: tierMeta.color, border: `1px solid ${tierMeta.border}` }}>
                                {u.subscription_tier}
                              </span>
                              {u.subscription_tier !== "free" && (
                                <button
                                  onClick={(e) => downloadLatestInvoice(u.id, e)}
                                  style={{ background: "#f0f9ff", border: "1px solid #bae6fd", color: "#0284c7", borderRadius: 4, padding: "2px 6px", cursor: "pointer", display: "flex", alignItems: "center", gap: 4, fontSize: 10, fontWeight: 600 }}
                                  title="Download Latest Invoice"
                                >
                                  <Download size={10} /> Invoice
                                </button>
                              )}
                            </div>
                          </td>

                          {/* Status */}
                          <td style={{ padding: "11px 14px" }}>
                            {!u.is_active ? (
                              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                                  <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#ef4444" }} />
                                  <span style={{ fontSize: 11, fontWeight: 500, color: "#ef4444" }}>
                                    {!u.email ? "Anonymized" : "Deleted"}
                                  </span>
                                </div>
                                {u.email && (
                                  <button
                                    onClick={(e) => handleRecoverUser(e, u.id)}
                                    style={{ fontSize: 10, padding: "2px 6px", background: "#3b82f6", color: "white", borderRadius: 4, cursor: "pointer", border: "none" }}
                                  >
                                    Recover
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                                <div style={{ width: 6, height: 6, borderRadius: "50%", background: u.is_verified ? "#10b981" : "#f59e0b" }} />
                                <span style={{ fontSize: 11, fontWeight: 500, color: u.is_verified ? "#10b981" : "#f59e0b" }}>
                                  {u.is_verified ? "Verified" : "Pending"}
                                </span>
                              </div>
                            )}
                          </td>

                          {/* Business */}
                          <td style={{ padding: "11px 14px", fontSize: 12, color: "#64748b" }}>{fmt(u.business_name)}</td>

                          {/* Location */}
                          <td style={{ padding: "11px 14px", fontSize: 12, color: "#64748b", textTransform: "capitalize" }}>{fmt(u.location)}</td>

                          {/* Marketplace */}
                          <td style={{ padding: "11px 14px", fontSize: 12, color: "#64748b" }}>{fmt(u.onboarding_marketplace)}</td>

                          {/* Store Linked */}
                          <td style={{ padding: "11px 14px", fontSize: 11 }}>
                            {u.sp_api_connected ? (
                              <span style={{ padding: "2px 5px", fontSize: 9, fontWeight: 700, borderRadius: 4, background: "#dcfce7", color: "#16a34a", border: "1px solid #bbf7d0", whiteSpace: "nowrap" }}>
                                Yes 🟢
                              </span>
                            ) : (
                              <span style={{ color: "#94a3b8" }}>—</span>
                            )}
                          </td>

                          {/* Seller ID */}
                          <td style={{ padding: "11px 14px", fontSize: 11, color: "#94a3b8", fontFamily: "monospace" }}>
                            {u.seller_id ? <span title={u.seller_id}>{u.seller_id.slice(0, 12)}…</span> : "—"}
                          </td>

                          {/* Sync */}
                          <td style={{ padding: "11px 14px" }}>
                            <span style={{ fontSize: 10, fontWeight: 600, color: syncColor, background: syncColor + "18", padding: "2px 7px", borderRadius: 4 }}>
                              {fmt(u.seller_sync_status)}
                            </span>
                          </td>

                          {/* AI Chats */}
                          <td style={{ padding: "11px 14px", textAlign: "center" }}>
                            <UsagePill used={u.ai_chat_used} color="#6366f1" />
                          </td>

                          {/* Analysis */}
                          <td style={{ padding: "11px 14px", textAlign: "center" }}>
                            <UsagePill used={u.analysis_used} color="#06b6d4" />
                          </td>

                          {/* SOV */}
                          <td style={{ padding: "11px 14px", textAlign: "center" }}>
                            <UsagePill used={u.sov_used} color="#8b5cf6" />
                          </td>

                          {/* KW Tracker */}
                          <td style={{ padding: "11px 14px", textAlign: "center" }}>
                            <UsagePill used={u.keyword_tracker_used} color="#f59e0b" />
                          </td>

                          {/* KI Searches */}
                          <td style={{ padding: "11px 14px", textAlign: "center" }}>
                            <UsagePill used={u.ki_searches_used} color="#ec4899" />
                          </td>

                          {/* Total Paid */}
                          <td style={{ padding: "11px 14px" }}>
                            {u.total_amount_paid > 0
                              ? <span style={{ fontSize: 12, fontWeight: 700, color: "#6366f1" }}>{inr(u.total_amount_paid)}</span>
                              : <span style={{ color: "#cbd5e1", fontSize: 12 }}>—</span>
                            }
                          </td>

                          {/* Expires */}
                          <td style={{ padding: "11px 14px", fontSize: 11, color: "#94a3b8", whiteSpace: "nowrap" }}>
                            {u.subscription_expires_at
                              ? new Date(u.subscription_expires_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
                              : "—"}
                          </td>

                          {/* Joined */}
                          <td style={{ padding: "11px 14px", fontSize: 11, color: "#94a3b8", whiteSpace: "nowrap" }}>
                            {new Date(u.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                          </td>
                        </tr>

                        {/* Expanded Detail Row */}
                        {isOpen && (
                          <tr key={`exp-${u.id}`}>
                            <td colSpan={18} style={{ padding: 0, background: "#f8fafc", borderTop: "1px solid #f1f5f9", borderBottom: "2px solid #e2e8f0" }}>
                              <div style={{ padding: "18px 24px" }}>
                                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>

                                  {/* Onboarding */}
                                  <DetailCard title="Onboarding" icon={<TrendingUp size={14} />} color="#6366f1">
                                    <DetailRow label="Completed" value={u.onboarding_completed ? "Yes" : "No"} />
                                    <DetailRow label="Goal" value={u.onboarding_goal} />
                                    <DetailRow label="Marketplace" value={u.onboarding_marketplace} />
                                    <DetailRow label="Details" value={u.onboarding_details} mono />
                                  </DetailCard>

                                  {/* Seller Info */}
                                  <DetailCard title="Seller Info" icon={<Globe size={14} />} color="#06b6d4">
                                    <DetailRow label="Seller ID" value={u.seller_id} mono />
                                    <DetailRow label="Sync Status" value={u.seller_sync_status} />
                                    <DetailRow label="Active" value={u.is_active ? "Yes" : "No"} />
                                    <DetailRow label="Downgrade To" value={u.scheduled_downgrade_to} />
                                  </DetailCard>

                                  {/* Business */}
                                  <DetailCard title="Business" icon={<BarChart2 size={14} />} color="#10b981">
                                    <DetailRow label="Name" value={u.business_name} />
                                    <DetailRow label="Location" value={u.location} />
                                    <DetailRow label="Mobile" value={u.mobile_number} />
                                    <DetailRow label="Interests" value={u.business_interests?.join(", ")} />
                                  </DetailCard>

                                  {/* Usage This Month */}
                                  <DetailCard title="Usage (This Month)" icon={<MessageSquare size={14} />} color="#f59e0b">
                                    <DetailRow label="AI Chat" value={`${u.ai_chat_used} (${u.ai_chat_month ?? "—"})`} />
                                    <DetailRow label="Analysis" value={u.analysis_used > 0 ? `${u.analysis_used} (${u.analysis_month ?? "—"})` : "0"} />
                                    <DetailRow label="SOV" value={u.sov_used > 0 ? `${u.sov_used} (${u.sov_month ?? "—"})` : "0"} />
                                    <DetailRow label="KW Tracker" value={u.keyword_tracker_used > 0 ? `${u.keyword_tracker_used} (${u.keyword_tracker_month ?? "—"})` : "0"} />
                                    <DetailRow label="KI Searches" value={u.ki_searches_used > 0 ? `${u.ki_searches_used} (Cycle start: ${u.ki_cycle_start ? new Date(u.ki_cycle_start).toLocaleDateString("en-IN") : "—"})` : "0"} />
                                  </DetailCard>

                                  {/* Subscription */}
                                  <DetailCard title="Subscription" icon={<Tag size={14} />} color="#8b5cf6">
                                    <DetailRow label="Tier" value={u.subscription_tier} />
                                    <DetailRow label="Expires" value={u.subscription_expires_at ? new Date(u.subscription_expires_at).toLocaleDateString("en-IN") : null} />
                                    <DetailRow label="Downgrade To" value={u.scheduled_downgrade_to} />
                                    <DetailRow label="Total Paid" value={u.total_amount_paid > 0 ? inr(u.total_amount_paid) : "₹0"} />
                                  </DetailCard>

                                  {/* Timestamps */}
                                  <DetailCard title="Timestamps" icon={<RefreshCw size={14} />} color="#94a3b8">
                                    <DetailRow label="Joined" value={u.created_at ? new Date(u.created_at).toLocaleString("en-IN") : "—"} />
                                    <DetailRow label="Updated" value={u.updated_at ? new Date(u.updated_at).toLocaleString("en-IN") : "—"} />
                                  </DetailCard>

                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Footer */}
            <div style={{ padding: "11px 22px", borderTop: "1px solid #f1f5f9", display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc", gap: 10, flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ fontSize: 12, color: "#94a3b8" }}>
                  Showing {filtered.length === 0 ? 0 : (safeUserPage - 1) * userPageSize + 1}–{Math.min(safeUserPage * userPageSize, filtered.length)} of {filtered.length} users
                </span>
                <select
                  value={userPageSize}
                  onChange={e => { setUserPageSize(Number(e.target.value)); setUserPage(1); }}
                  className="tbl-select"
                  style={{ padding: "3px 8px", fontSize: 11 }}
                >
                  <option value={25}>25 / page</option>
                  <option value={50}>50 / page</option>
                  <option value={100}>100 / page</option>
                </select>
              </div>

              {totalUserPages > 1 && (
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button
                    onClick={() => setUserPage(1)}
                    disabled={safeUserPage === 1}
                    className="hdr-btn"
                    style={{ opacity: safeUserPage === 1 ? 0.4 : 1, fontSize: 11 }}
                  >
                    «
                  </button>
                  <button
                    onClick={() => setUserPage(p => Math.max(1, p - 1))}
                    disabled={safeUserPage === 1}
                    className="hdr-btn"
                    style={{ opacity: safeUserPage === 1 ? 0.4 : 1, fontSize: 11 }}
                  >
                    ‹ Prev
                  </button>
                  <span style={{ fontSize: 12, color: "#64748b", fontWeight: 600, padding: "0 4px" }}>
                    Page {safeUserPage} of {totalUserPages}
                  </span>
                  <button
                    onClick={() => setUserPage(p => Math.min(totalUserPages, p + 1))}
                    disabled={safeUserPage >= totalUserPages}
                    className="hdr-btn"
                    style={{ opacity: safeUserPage >= totalUserPages ? 0.4 : 1, fontSize: 11 }}
                  >
                    Next ›
                  </button>
                  <button
                    onClick={() => setUserPage(totalUserPages)}
                    disabled={safeUserPage >= totalUserPages}
                    className="hdr-btn"
                    style={{ opacity: safeUserPage >= totalUserPages ? 0.4 : 1, fontSize: 11 }}
                  >
                    »
                  </button>
                </div>
              )}

              <span style={{ fontSize: 11, color: "#cbd5e1", letterSpacing: "0.1em", textTransform: "uppercase" }}>Insydz · Restricted Access</span>
            </div>
          </div>
        </>
      )}

      {activeTab === "promo" && (
        <div className="fade-in">
          <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
            <div style={{ padding: "18px 24px", borderBottom: "1px solid #f1f5f9", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <p style={{ margin: "0 0 2px", fontSize: 15, fontWeight: 700, color: "#1e293b" }}>Promo Codes & Campaigns</p>
                <p style={{ margin: 0, fontSize: 12, color: "#94a3b8" }}>{promoCodes.length} tracking codes found</p>
              </div>
            </div>
            <div className="table-scroll-container">
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: "#f8fafc" }}>
                    {["Code", "Channel", "Discount", "Valid From", "Expires At", "Redemptions", "Status", "Actions"].map(h => (
                      <th key={h} style={{ padding: "10px 18px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em", whiteSpace: "nowrap", borderBottom: "1px solid #f1f5f9" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {promoCodes.length === 0 ? (
                    <tr><td colSpan={8} style={{ padding: 52, textAlign: "center", color: "#94a3b8", fontSize: 14 }}>No promo codes found</td></tr>
                  ) : promoCodes.map(p => {
                    const isDateValid = !p.expires_at || new Date(p.expires_at).getTime() > Date.now();
                    const isActive = p.is_active && isDateValid;
                    const statusText = isActive ? "Active" : (p.is_active ? "Expired" : "Disabled");
                    const statusBg = isActive ? "#dcfce7" : (p.is_active ? "#fef2f2" : "#f1f5f9");
                    const statusColor = isActive ? "#16a34a" : (p.is_active ? "#ef4444" : "#64748b");

                    const isOpen = expandedPromoId === p.id;
                    return (
                      <Fragment key={p.id}>
                        <tr onClick={() => setExpandedPromoId(isOpen ? null : p.id)} className="tbl-row" style={{ cursor: "pointer", background: isOpen ? "#f8fafc" : "transparent" }}>
                          <td style={{ padding: "12px 18px", fontSize: 13, fontWeight: 600, color: "#1e293b" }}>{p.code}</td>
                          <td style={{ padding: "12px 18px", fontSize: 12, color: "#64748b" }}>{p.marketing_channel || "—"}</td>
                          <td style={{ padding: "12px 18px", fontSize: 13, fontWeight: 600, color: "#10b981" }}>{p.discount_percentage}% OFF</td>
                          <td style={{ padding: "12px 18px", fontSize: 12, color: "#94a3b8" }}>{p.valid_from ? new Date(p.valid_from).toLocaleString("en-IN", { timeZone: "UTC" }) : "—"}</td>
                          <td style={{ padding: "12px 18px", fontSize: 12, color: "#94a3b8" }}>{p.expires_at ? new Date(p.expires_at).toLocaleString("en-IN", { timeZone: "UTC" }) : "—"}</td>
                          <td style={{ padding: "12px 18px", fontSize: 13, fontWeight: 600, color: "#4f46e5" }}>{p.total_redemptions}</td>
                          <td style={{ padding: "12px 18px" }}>
                            <span style={{ fontSize: 11, fontWeight: 600, padding: "4px 8px", borderRadius: 6, background: statusBg, color: statusColor }}>{statusText}</span>
                          </td>
                          <td style={{ padding: "12px 18px" }}>
                            <div
                              onClick={(e) => togglePromoStatus(e, p.id)}
                              style={{
                                width: 44, height: 24, borderRadius: 12,
                                background: p.is_active ? "#10b981" : "#e2e8f0",
                                cursor: "pointer", position: "relative",
                                transition: "background 0.3s ease",
                                border: "1px solid",
                                borderColor: p.is_active ? "#10b981" : "#cbd5e1"
                              }}
                            >
                              <div style={{
                                width: 18, height: 18, borderRadius: "50%",
                                background: "white", position: "absolute",
                                top: 2, left: p.is_active ? 22 : 2,
                                transition: "left 0.3s ease",
                                boxShadow: "0 1px 2px rgba(0,0,0,0.2)"
                              }} />
                            </div>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr key={`exp-promo-${p.id}`}>
                            <td colSpan={8} style={{ padding: 0, background: "#f8fafc", borderTop: "1px solid #f1f5f9", borderBottom: "2px solid #e2e8f0" }}>
                              <div style={{ padding: "18px 24px" }}>
                                <p style={{ margin: "0 0 12px", fontSize: 13, fontWeight: 700, color: "#1e293b" }}>Redemption History</p>
                                {p.redemptions && p.redemptions.length > 0 ? (
                                  <table style={{ width: "100%", borderCollapse: "collapse", background: "white", borderRadius: 8, overflow: "hidden", border: "1px solid #e2e8f0" }}>
                                    <thead>
                                      <tr style={{ background: "#f1f5f9" }}>
                                        <th style={{ padding: "8px 12px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>User</th>
                                        <th style={{ padding: "8px 12px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Email</th>
                                        <th style={{ padding: "8px 12px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Times Used</th>
                                        <th style={{ padding: "8px 12px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Latest Redemption (IST)</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {Object.values(
                                        p.redemptions.reduce((acc, r) => {
                                          if (!acc[r.user_id]) acc[r.user_id] = { ...r, times_used: 1 };
                                          else {
                                            acc[r.user_id].times_used += 1;
                                            if (new Date(r.redeemed_at) > new Date(acc[r.user_id].redeemed_at)) {
                                              acc[r.user_id].redeemed_at = r.redeemed_at;
                                            }
                                          }
                                          return acc;
                                        }, {} as Record<number, typeof p.redemptions[0] & { times_used: number }>)
                                      )
                                        .sort((a, b) => new Date(b.redeemed_at).getTime() - new Date(a.redeemed_at).getTime())
                                        .map((r, i) => (
                                          <tr key={i} style={{ borderBottom: "1px solid #f1f5f9" }}>
                                            <td style={{ padding: "8px 12px", fontSize: 12, fontWeight: 500, color: "#1e293b" }}>{r.first_name || ""} {r.last_name || ""}</td>
                                            <td style={{ padding: "8px 12px", fontSize: 12, color: "#64748b" }}>{r.email}</td>
                                            <td style={{ padding: "8px 12px", fontSize: 12, fontWeight: 600, color: "#4f46e5" }}>{r.times_used} / {p.max_uses_per_user}</td>
                                            <td style={{ padding: "8px 12px", fontSize: 12, color: "#94a3b8" }}>{new Date(r.redeemed_at).toLocaleString("en-IN", { timeZone: "UTC" })}</td>
                                          </tr>
                                        ))}
                                    </tbody>
                                  </table>
                                ) : (
                                  <div style={{ padding: "16px", background: "white", borderRadius: 8, border: "1px dashed #cbd5e1", textAlign: "center", color: "#94a3b8", fontSize: 12 }}>
                                    No redemptions yet
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === "behavior" && (
        /* â”€â”€ BEHAVIOR TAB â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
        (() => {
          // â”€â”€ derived filter data â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
          const uniqueEmails = Array.from(new Set(behaviorLogs.map(l => l.user_email).filter(Boolean))) as string[];
          const uniquePaths = Array.from(new Set(behaviorLogs.map(l => l.page_path))).sort();
          const uniqueSessions = new Set(behaviorLogs.map(l => l.session_id)).size;

          const filteredLogs = behaviorLogs.filter(log => {
            const q = (behaviorSearch || "").toLowerCase();
            const matchesSearch = !q ||
              (log.user_email || "").toLowerCase().includes(q) ||
              (log.ip_address || "").toLowerCase().includes(q) ||
              (log.page_path || "").toLowerCase().includes(q) ||
              (log.properties?.track_id || "").toLowerCase().includes(q) ||
              (log.event_type || "").toLowerCase().includes(q);
            const matchesType = behaviorFilterType === "all" || log.event_type === behaviorFilterType;
            const matchesEmail = !behaviorEmailFilter || log.user_email === behaviorEmailFilter;
            const matchesPath = !behaviorPathFilter || log.page_path === behaviorPathFilter;
            const matchesHide = !behaviorHidePageViews || log.event_type !== "page_view";
            return matchesSearch && matchesType && matchesEmail && matchesPath && matchesHide;
          });

          const PAGE_SIZE = 25;
          const totalPages = Math.max(1, Math.ceil(filteredLogs.length / PAGE_SIZE));
          const safePage = Math.min(behaviorPage, totalPages - 1);
          const pageLogs = filteredLogs.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

          return (
            <div className="fade-in" style={{ animationDelay: "0.05s" }}>

              {/* Stats bar */}
              <div style={{ display: "flex", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
                {[
                  { label: "Unique Users", value: uniqueEmails.length },
                  { label: "Unique Paths", value: uniquePaths.length },
                  { label: "Unique Sessions", value: uniqueSessions },
                  { label: "Total Events", value: behaviorLogs.length },
                ].map(s => (
                  <div key={s.label} style={{ background: "white", border: "1px solid #f1f5f9", borderRadius: 10, padding: "8px 14px", display: "flex", flexDirection: "column", gap: 1 }}>
                    <span style={{ fontSize: 10, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em" }}>{s.label}</span>
                    <span style={{ fontSize: 18, fontWeight: 700, color: "#1e293b" }}>{s.value}</span>
                  </div>
                ))}
              </div>

              {/* Toolbar row 1 — search + event type + limit */}
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
                <div style={{ position: "relative", flexGrow: 1, maxWidth: 260 }}>
                  <Search size={12} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
                  <input value={behaviorSearch} onChange={e => { setBehaviorSearch(e.target.value); setBehaviorPage(0); }} placeholder="Search email, IP, path, track ID…" className="tbl-input" style={{ paddingLeft: 28, width: "100%" }} />
                </div>
                <select value={behaviorFilterType} onChange={e => setBehaviorFilterType(e.target.value)} className="tbl-select">
                  <option value="all">All Events</option>
                  <option value="page_view">Page Views</option>
                  <option value="element_click">Clicks</option>
                  <option value="rage_click">Rage Clicks</option>
                  <option value="product_search">Searches</option>
                </select>
                <select value={String(behaviorLimit)} onChange={handleLimitChange} className="tbl-select">
                  <option value="100">Last 100</option>
                  <option value="250">Last 250</option>
                  <option value="500">Last 500</option>
                  <option value="1000">Last 1000</option>
                </select>
                <button onClick={() => fetchBehaviorLogs()} disabled={behaviorLoading} className="hdr-btn" style={{ opacity: behaviorLoading ? 0.6 : 1 }}>
                  <RefreshCw size={13} style={{ animation: behaviorLoading ? "spin 0.8s linear infinite" : "none" }} />
                  {behaviorLoading ? "Loading…" : "Refresh"}
                </button>
                <button onClick={downloadBehaviorReport} className="hdr-btn" style={{ color: "#4f46e5", borderColor: "#c7d2fe", background: "#e0e7ff" }}>
                  <Download size={13} />
                  Export PDF
                </button>
                <button
                  onClick={downloadBehaviorCsv}
                  disabled={behaviorCsvLoading}
                  className="hdr-btn"
                  style={{ color: "#15803d", borderColor: "#bbf7d0", background: "#ecfdf5", opacity: behaviorCsvLoading ? 0.6 : 1 }}
                  title="Download all behavior logs as an Excel-compatible CSV file"
                >
                  <Download size={13} />
                  {behaviorCsvLoading ? "Exporting…" : "Export Excel (CSV)"}
                </button>
              </div>

              {/* Toolbar row 2 — user + path filters + hide toggle */}
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
                <select value={behaviorEmailFilter} onChange={e => { setBehaviorEmailFilter(e.target.value); setBehaviorPage(0); }} className="tbl-select">
                  <option value="">All Users ({uniqueEmails.length})</option>
                  {uniqueEmails.map(e => <option key={e} value={e}>{e}</option>)}
                </select>
                <select value={behaviorPathFilter} onChange={e => { setBehaviorPathFilter(e.target.value); setBehaviorPage(0); }} className="tbl-select">
                  <option value="">All Pages ({uniquePaths.length})</option>
                  {uniquePaths.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#64748b", cursor: "pointer", userSelect: "none" }}>
                  <input
                    type="checkbox"
                    checked={behaviorHidePageViews}
                    onChange={e => { setBehaviorHidePageViews(e.target.checked); setBehaviorPage(0); }}
                    style={{ accentColor: "#6366f1", width: 13, height: 13 }}
                  />
                  Hide page_views
                </label>
                {(behaviorEmailFilter || behaviorPathFilter || behaviorSearch || behaviorFilterType !== "all" || behaviorHidePageViews) && (
                  <button
                    className="hdr-btn"
                    onClick={() => { setBehaviorEmailFilter(""); setBehaviorPathFilter(""); setBehaviorSearch(""); setBehaviorFilterType("all"); setBehaviorHidePageViews(false); setBehaviorPage(0); }}
                    style={{ fontSize: 11, color: "#ef4444", borderColor: "#fca5a5" }}
                  >
                    Clear filters
                  </button>
                )}
                <span style={{ fontSize: 11, color: "#94a3b8", marginLeft: "auto" }}>
                  {filteredLogs.length} of {behaviorLogs.length} events
                </span>
              </div>

              {/* Behavior Table */}
              <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
                {behaviorLoading && behaviorLogs.length === 0 ? (
                  <div style={{ padding: 60, textAlign: "center" }}>
                    <div style={{ width: 32, height: 32, borderRadius: "50%", border: "3px solid #e2e8f0", borderTop: "3px solid #6366f1", animation: "spin 0.8s linear infinite", margin: "0 auto 12px" }} />
                    <p style={{ color: "#94a3b8", fontSize: 13, margin: 0 }}>Loading behavior logs…</p>
                  </div>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
                      <colgroup>
                        <col style={{ width: 48 }} />{/* # */}
                        <col style={{ width: 90 }} />{/* Time */}
                        <col style={{ width: 170 }} />{/* User */}
                        <col style={{ width: 100 }} />{/* Event */}
                        <col style={{ width: 160 }} />{/* Path */}
                        <col style={{ width: 160 }} />{/* Track ID */}
                        <col style={{ width: 130 }} />{/* Filter Val */}
                        <col style={{ width: 32 }} />{/* Chevron */}
                      </colgroup>
                      <thead>
                        <tr style={{ background: "#f8fafc" }}>
                          {["#", "Time", "User", "Event", "Page", "Track ID", "Filter Value", ""].map(h => (
                            <th key={h} style={{ padding: "8px 10px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em", whiteSpace: "nowrap", borderBottom: "1px solid #f1f5f9", overflow: "hidden" }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {pageLogs.length === 0 ? (
                          <tr><td colSpan={8} style={{ padding: 48, textAlign: "center", color: "#94a3b8", fontSize: 13 }}>No events match the current filters.</td></tr>
                        ) : pageLogs.map(log => {
                          const isLogOpen = !!expandedLogIds[log.id];
                          const eventMeta: Record<string, { color: string; bg: string; icon: React.ReactNode; label: string }> = {
                            page_view: { color: "#4f46e5", bg: "#ede9fe", icon: <Activity size={10} />, label: "Page View" },
                            page_exit: { color: "#0f766e", bg: "#ccfbf1", icon: <Clock size={10} />, label: "Exit/Dwell" },
                            element_click: { color: "#0284c7", bg: "#e0f2fe", icon: <MousePointerClick size={10} />, label: "Click" },
                            rage_click: { color: "#dc2626", bg: "#fee2e2", icon: <AlertOctagon size={10} />, label: "Rage" },
                            product_search: { color: "#7c3aed", bg: "#f3e8ff", icon: <Search size={10} />, label: "Search" },
                          };
                          const meta = eventMeta[log.event_type] ?? { color: "#64748b", bg: "#f1f5f9", icon: null, label: log.event_type };
                          const props = log.properties || {};
                          const trackId = props.track_id ?? props.id ?? null;
                          const filterVal = props.filter_value ?? null;
                          const tagName = props.tagName ?? null;
                          const ts = new Date(log.created_at);
                          const timeStr = ts.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
                          const dateStr = ts.toLocaleDateString("en-IN", { day: "numeric", month: "short" });

                          return (
                            <Fragment key={log.id}>
                              <tr className="tbl-row" style={{ cursor: "pointer", background: isLogOpen ? "#f8fafc" : undefined }} onClick={() => toggleLogExpanded(log.id)}>
                                {/* # */}
                                <td style={{ padding: "7px 10px", fontSize: 10, color: "#cbd5e1", fontFamily: "monospace", overflow: "hidden" }}>{log.id}</td>
                                {/* Time */}
                                <td style={{ padding: "7px 10px", overflow: "hidden" }}>
                                  <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color: "#1e293b" }}>{timeStr}</p>
                                  <p style={{ margin: 0, fontSize: 9, color: "#94a3b8" }}>{dateStr}</p>
                                </td>
                                {/* User */}
                                <td style={{ padding: "7px 10px", fontSize: 11, color: "#64748b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={log.user_email ?? ""}>
                                  {log.user_email ?? <span style={{ color: "#cbd5e1" }}>anon</span>}
                                </td>
                                {/* Event */}
                                <td style={{ padding: "7px 10px", overflow: "hidden" }}>
                                  <span style={{ display: "inline-flex", alignItems: "center", gap: 3, padding: "2px 7px", borderRadius: 5, fontSize: 10, fontWeight: 700, background: meta.bg, color: meta.color }}>
                                    {meta.icon}{meta.label}
                                  </span>
                                </td>
                                {/* Path */}
                                <td style={{ padding: "7px 10px", fontSize: 11, color: "#475569", fontFamily: "monospace", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={log.page_path}>
                                  {log.page_path}
                                </td>
                                {/* Track ID */}
                                <td style={{ padding: "7px 10px", overflow: "hidden" }}>
                                  {trackId
                                    ? <span style={{ display: "block", fontSize: 10, fontWeight: 600, color: "#0284c7", background: "#e0f2fe", padding: "2px 6px", borderRadius: 4, fontFamily: "monospace", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={String(trackId)}>{trackId}</span>
                                    : <span style={{ fontSize: 10, color: "#e2e8f0" }}>—</span>
                                  }
                                </td>
                                {/* Filter Value */}
                                <td style={{ padding: "7px 10px", fontSize: 11, color: "#64748b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={filterVal ?? ""}>
                                  {log.event_type === "page_view" && props.duration_seconds !== undefined
                                    ? <span style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 10, color: "#0f766e", fontWeight: 600 }} title={`Dwell time: ${props.duration_seconds}s`}><Clock size={10} /> {props.duration_seconds}s dwell</span>
                                    : (filterVal ?? <span style={{ color: "#e2e8f0" }}>—</span>)
                                  }
                                </td>
                                {/* Chevron */}
                                <td style={{ padding: "7px 10px", color: "#94a3b8", textAlign: "center" }}>
                                  {isLogOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                                </td>
                              </tr>

                              {/* Expanded detail row — modern card tiles */}
                              {isLogOpen && (() => {
                                // Parse browser & OS from user agent
                                const ua = log.user_agent ?? "";
                                const browser =
                                  ua.includes("Edg/") ? "Edge" :
                                    ua.includes("OPR/") ? "Opera" :
                                      ua.includes("Chrome/") ? "Chrome" :
                                        ua.includes("Safari/") && !ua.includes("Chrome") ? "Safari" :
                                          ua.includes("Firefox/") ? "Firefox" : "Browser";
                                const os =
                                  ua.includes("Windows NT 10") ? "Windows 10/11" :
                                    ua.includes("Windows NT 6") ? "Windows 7/8" :
                                      ua.includes("Mac OS X") ? "macOS" :
                                        ua.includes("Android") ? "Android" :
                                          ua.includes("iPhone") ? "iPhone" :
                                            ua.includes("Linux") ? "Linux" : "Unknown OS";

                                // Human readable label for track ID
                                const tidLabel = trackId
                                  ? String(trackId)
                                    .replace(/_/g, " ")
                                    .replace(/\bbtn\b/g, "button")
                                    .replace(/\bsidebar nav\b/g, "sidebar →")
                                    .replace(/\bselect\b/g, "dropdown")
                                    .replace(/\binput\b/g, "field")
                                    .replace(/^(.)/, (c: string) => c.toUpperCase())
                                  : null;

                                // What action label
                                const actionLabel =
                                  log.event_type === "page_view" ? "Visited a page" :
                                    log.event_type === "page_exit" ? "Left page (Dwell Time)" :
                                      log.event_type === "element_click" ? "Clicked an element" :
                                        log.event_type === "rage_click" ? "Rapidly clicked (frustrated)" :
                                          log.event_type === "product_search" ? `Searched "${props.query || filterVal || ""}"` :
                                            log.event_type;

                                // Is filterVal a navigation path?
                                const navTarget = filterVal && String(filterVal).startsWith("/") ? String(filterVal) : null;

                                const pill = (text: string, color: string, bg: string) => (
                                  <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: 5, fontSize: 10, fontWeight: 600, background: bg, color, marginRight: 5, marginBottom: 3 }}>{text}</span>
                                );

                                return (
                                  <tr key={`bexp-${log.id}`}>
                                    <td colSpan={8} style={{ padding: "12px 16px", background: "#f8fafc", borderTop: "1px solid #e2e8f0", borderBottom: "2px solid #cbd5e1" }}>
                                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>

                                        {/* Card 1: Action */}
                                        <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 8, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 6, boxShadow: "0 1px 2px rgba(0,0,0,0.03)" }}>
                                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                            <span style={{ fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em" }}>Action</span>
                                            <span style={{ display: "inline-flex", alignItems: "center", gap: 3, padding: "2px 6px", borderRadius: 4, fontSize: 10, fontWeight: 700, background: meta.bg, color: meta.color }}>
                                              {meta.icon}{meta.label}
                                            </span>
                                          </div>
                                          <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: "#1e293b" }}>{actionLabel}</p>
                                          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 2 }}>
                                            {tidLabel && pill(tidLabel, "#0284c7", "#e0f2fe")}
                                            {navTarget && pill(`→ ${navTarget}`, "#10b981", "#f0fdf4")}
                                            {(log.event_type === "page_exit" || log.event_type === "page_view") && props.duration_seconds !== undefined && pill(`⏱️ Stayed ${props.duration_seconds}s`, "#0f766e", "#ccfbf1")}
                                            {log.event_type === "product_search" && props.results_count !== undefined && (
                                              props.results_count === 0
                                                ? pill("0 results (No matches)", "#dc2626", "#fee2e2")
                                                : pill(`${props.results_count} results found`, "#059669", "#d1fae5")
                                            )}
                                            {log.event_type === "product_search" && props.trigger && pill(`Trigger: ${props.trigger}`, "#6366f1", "#ede9fe")}
                                            {Array.isArray(props.top_results) && props.top_results.length > 0 && pill(`Top: ${props.top_results.slice(0, 2).join(", ")}`, "#334155", "#f1f5f9")}
                                            {log.event_type === "rage_click" && props.click_count && pill(`⚡ ${props.click_count} rapid clicks`, "#dc2626", "#fee2e2")}
                                            {props.text && !tidLabel && pill(String(props.text).slice(0, 35), "#64748b", "#f1f5f9")}
                                            {!props.text && !tidLabel && (log.event_type === "element_click" || log.event_type === "rage_click") && pill(
                                              props.aria_label
                                                ? `"${props.aria_label}"`
                                                : `<${(props.tagName || "element").toLowerCase()}> ${props.className ? `.${String(props.className).split(" ")[0].slice(0, 20)}` : ""}`.trim(),
                                              "#64748b",
                                              "#f1f5f9"
                                            )}
                                          </div>
                                        </div>

                                        {/* Card 2: Page Route */}
                                        <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 8, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 6, boxShadow: "0 1px 2px rgba(0,0,0,0.03)" }}>
                                          <span style={{ fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em" }}>Page Route</span>
                                          <div style={{ background: "#f8fafc", padding: "6px 8px", borderRadius: 6, border: "1px solid #f1f5f9" }}>
                                            <p style={{ margin: 0, fontSize: 12, color: "#334155", fontFamily: "monospace", fontWeight: 600, wordBreak: "break-all" }}>
                                              {log.page_path}
                                            </p>
                                          </div>
                                          <span style={{ fontSize: 10, color: "#94a3b8", fontFamily: "monospace" }}>
                                            Session: {log.session_id ? log.session_id.slice(0, 16) + "…" : "—"}
                                          </span>
                                        </div>

                                        {/* Card 3: Device & System */}
                                        <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 8, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 6, boxShadow: "0 1px 2px rgba(0,0,0,0.03)" }}>
                                          <span style={{ fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em" }}>Device & Browser</span>
                                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                            <span style={{ padding: "3px 8px", borderRadius: 6, background: "#ede9fe", color: "#6366f1", fontSize: 11, fontWeight: 600 }}>{browser}</span>
                                            <span style={{ padding: "3px 8px", borderRadius: 6, background: "#f1f5f9", color: "#475569", fontSize: 11, fontWeight: 600 }}>{os}</span>
                                          </div>
                                          <p style={{ margin: 0, fontSize: 10, color: "#94a3b8", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={log.user_agent ?? ""}>
                                            {log.user_agent ? (log.user_agent.length > 35 ? log.user_agent.slice(0, 35) + "…" : log.user_agent) : "Unknown agent"}
                                          </p>
                                        </div>

                                        {/* Card 4: User */}
                                        <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 8, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 6, boxShadow: "0 1px 2px rgba(0,0,0,0.03)" }}>
                                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                            <span style={{ fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em" }}>User Account</span>
                                            {log.user_id && <span style={{ fontSize: 10, color: "#64748b", background: "#f1f5f9", padding: "1px 5px", borderRadius: 4 }}>ID: #{log.user_id}</span>}
                                          </div>
                                          <p style={{ margin: 0, fontSize: 12, color: "#1e293b", fontWeight: 600, wordBreak: "break-all" }}>
                                            {log.user_email || <span style={{ color: "#94a3b8", fontStyle: "italic" }}>Anonymous Visitor</span>}
                                          </p>
                                          <span style={{ fontSize: 10, color: "#94a3b8" }}>
                                            Logged at {new Date(log.created_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                                          </span>
                                        </div>

                                        {/* Card 5: IP Address & Network */}
                                        <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 8, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 6, boxShadow: "0 1px 2px rgba(0,0,0,0.03)" }}>
                                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                            <span style={{ fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em" }}>IP Address</span>
                                            {log.ip_address && (
                                              <span style={{ fontSize: 9, fontWeight: 700, padding: "1px 5px", borderRadius: 4, background: log.ip_address.includes(":") ? "#eff6ff" : "#f0fdf4", color: log.ip_address.includes(":") ? "#2563eb" : "#16a34a" }}>
                                                {log.ip_address.includes(":") ? "IPv6" : "IPv4"}
                                              </span>
                                            )}
                                          </div>
                                          <div style={{ background: "#f8fafc", padding: "5px 7px", borderRadius: 6, border: "1px solid #f1f5f9" }}>
                                            <p style={{ margin: 0, fontSize: 11, color: "#1e293b", fontFamily: "monospace", fontWeight: 600, wordBreak: "break-all" }}>
                                              {log.ip_address || <span style={{ color: "#cbd5e1", fontWeight: 400 }}>Not recorded</span>}
                                            </p>
                                          </div>
                                          <span style={{ fontSize: 10, color: "#94a3b8" }}>
                                            {log.ip_address ? "Client network IP" : "No network data"}
                                          </span>
                                        </div>

                                      </div>
                                    </td>
                                  </tr>
                                );
                              })()}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Pagination footer */}
                <div style={{ padding: "10px 18px", borderTop: "1px solid #f1f5f9", display: "flex", alignItems: "center", justifyContent: "space-between", background: "#f8fafc", gap: 10, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 12, color: "#94a3b8" }}>
                    Page {safePage + 1} of {totalPages} · {filteredLogs.length} events
                  </span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button onClick={() => setBehaviorPage(0)} disabled={safePage === 0} className="hdr-btn" style={{ opacity: safePage === 0 ? 0.4 : 1, fontSize: 11 }}>«</button>
                    <button onClick={() => setBehaviorPage(p => Math.max(0, p - 1))} disabled={safePage === 0} className="hdr-btn" style={{ opacity: safePage === 0 ? 0.4 : 1, fontSize: 11 }}>‹ Prev</button>
                    <button onClick={() => setBehaviorPage(p => Math.min(totalPages - 1, p + 1))} disabled={safePage >= totalPages - 1} className="hdr-btn" style={{ opacity: safePage >= totalPages - 1 ? 0.4 : 1, fontSize: 11 }}>Next ›</button>
                    <button onClick={() => setBehaviorPage(totalPages - 1)} disabled={safePage >= totalPages - 1} className="hdr-btn" style={{ opacity: safePage >= totalPages - 1 ? 0.4 : 1, fontSize: 11 }}>»</button>
                  </div>
                  <span style={{ fontSize: 11, color: "#cbd5e1", letterSpacing: "0.08em", textTransform: "uppercase" }}>Insydz · Behavior Analytics</span>
                </div>
              </div>
            </div>
          );
        })()
      )}


      {/* Seller Setup Orders Tab */}
      {activeTab === "seller_orders" && (
        <div className="fade-in" style={{ animationDelay: "0.04s" }}>
          {/* Summary KPI Cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14, marginBottom: 20 }} className="fade-in">
            <div className="kpi-card">
              <div style={{ flex: 1 }}>
                <p style={{ margin: "0 0 6px", fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Paid Setup Orders
                </p>
                <p style={{ margin: "0 0 4px", fontSize: 28, fontWeight: 800, color: "#1e293b", lineHeight: 1 }}>
                  {sellerOrdersSummary?.paid_orders ?? 0}
                </p>
                <span style={{ fontSize: 11, color: "#10b981", fontWeight: 600 }}>
                  Confirmed bookings
                </span>
              </div>
              <div style={{ width: 46, height: 46, borderRadius: 12, background: "linear-gradient(135deg,#10b981,#059669)", display: "flex", alignItems: "center", justifyContent: "center", color: "white", boxShadow: "0 6px 18px rgba(16,185,129,0.25)" }}>
                <CheckCircle2 size={20} />
              </div>
            </div>

            <div className="kpi-card">
              <div style={{ flex: 1 }}>
                <p style={{ margin: "0 0 6px", fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Unpaid / Leads
                </p>
                <p style={{ margin: "0 0 4px", fontSize: 28, fontWeight: 800, color: "#d97706", lineHeight: 1 }}>
                  {sellerOrdersSummary?.unpaid_orders ?? 0}
                </p>
                <span style={{ fontSize: 11, color: "#d97706", fontWeight: 600 }}>
                  Checkout initiated / Leads
                </span>
              </div>
              <div style={{ width: 46, height: 46, borderRadius: 12, background: "linear-gradient(135deg,#f59e0b,#d97706)", display: "flex", alignItems: "center", justifyContent: "center", color: "white", boxShadow: "0 6px 18px rgba(245,158,11,0.25)" }}>
                <Clock size={20} />
              </div>
            </div>

            <div className="kpi-card">
              <div style={{ flex: 1 }}>
                <p style={{ margin: "0 0 6px", fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Total Setup Revenue
                </p>
                <p style={{ margin: "0 0 4px", fontSize: 24, fontWeight: 800, color: "#1e293b", lineHeight: 1 }}>
                  ₹{(sellerOrdersSummary?.total_revenue ?? 0).toLocaleString("en-IN")}
                </p>
                <span style={{ fontSize: 11, color: "#64748b" }}>
                  ₹999 / platform fee
                </span>
              </div>
              <div style={{ width: 46, height: 46, borderRadius: 12, background: "linear-gradient(135deg,#6366f1,#4f46e5)", display: "flex", alignItems: "center", justifyContent: "center", color: "white", boxShadow: "0 6px 18px rgba(99,102,241,0.25)" }}>
                <IndianRupee size={20} />
              </div>
            </div>

            <div className="kpi-card">
              <div style={{ flex: 1 }}>
                <p style={{ margin: "0 0 6px", fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Amazon India
                </p>
                <p style={{ margin: "0 0 4px", fontSize: 28, fontWeight: 800, color: "#ea580c", lineHeight: 1 }}>
                  {sellerOrdersSummary?.platform_counts?.amazon ?? 0}
                </p>
                <span style={{ fontSize: 11, color: "#ea580c", fontWeight: 600 }}>
                  Amazon store creations
                </span>
              </div>
              <div style={{ width: 46, height: 46, borderRadius: 12, background: "linear-gradient(135deg,#f97316,#ea580c)", display: "flex", alignItems: "center", justifyContent: "center", color: "white", boxShadow: "0 6px 18px rgba(249,115,22,0.25)" }}>
                <ShoppingBag size={20} />
              </div>
            </div>

            <div className="kpi-card">
              <div style={{ flex: 1 }}>
                <p style={{ margin: "0 0 6px", fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Flipkart & Meesho
                </p>
                <p style={{ margin: "0 0 4px", fontSize: 24, fontWeight: 800, color: "#1e293b", lineHeight: 1 }}>
                  {(sellerOrdersSummary?.platform_counts?.flipkart ?? 0) + (sellerOrdersSummary?.platform_counts?.meesho ?? 0)}
                </p>
                <span style={{ fontSize: 11, color: "#64748b" }}>
                  FK: {sellerOrdersSummary?.platform_counts?.flipkart ?? 0} • Meesho: {sellerOrdersSummary?.platform_counts?.meesho ?? 0}
                </span>
              </div>
              <div style={{ width: 46, height: 46, borderRadius: 12, background: "linear-gradient(135deg,#0284c7,#2563eb)", display: "flex", alignItems: "center", justifyContent: "center", color: "white", boxShadow: "0 6px 18px rgba(37,99,235,0.25)" }}>
                <Package size={20} />
              </div>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, gap: 12, flexWrap: "wrap" }}>
            <div>
              <p style={{ margin: "0 0 3px", fontSize: 16, fontWeight: 700, color: "#1e293b" }}>
                Assisted Seller Setup Customers & Leads
              </p>
              <p style={{ margin: 0, fontSize: 12, color: "#94a3b8" }}>
                Customers who paid or initiated checkout for marketplace store setup & product listings.
              </p>
            </div>

            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <input
                value={sellerOrdersSearch}
                onChange={e => setSellerOrdersSearch(e.target.value)}
                placeholder="Search name, WhatsApp, email..."
                className="tbl-input"
                style={{ width: 220 }}
              />

              <select
                value={sellerStatusFilter}
                onChange={e => setSellerStatusFilter(e.target.value)}
                className="tbl-select"
              >
                <option value="all">All Orders & Leads</option>
                <option value="paid">Paid Bookings Only</option>
                <option value="created">Unpaid / Leads Only</option>
              </select>

              <select
                value={sellerPlatformFilter}
                onChange={e => setSellerPlatformFilter(e.target.value)}
                className="tbl-select"
              >
                <option value="all">All Marketplaces</option>
                <option value="amazon">Amazon India</option>
                <option value="flipkart">Flipkart</option>
                <option value="meesho">Meesho</option>
              </select>

              <button onClick={fetchSellerOrders} className="hdr-btn">
                <RefreshCw size={13} /> Refresh
              </button>
            </div>
          </div>

          {/* Orders Data Table */}
          <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
            {sellerOrdersLoading ? (
              <div style={{ display: "flex", justifyContent: "center", padding: 60 }}>
                <div style={{ width: 32, height: 32, borderRadius: "50%", border: "3px solid #e2e8f0", borderTop: "3px solid #4f46e5", animation: "spin 0.8s linear infinite" }} />
              </div>
            ) : (
              <div className="table-scroll-container">
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc" }}>
                      {["Order #", "Customer Name", "Registered Email", "WhatsApp Contact", "Marketplaces", "Amount", "GSTIN", "Status", "Date & Time"].map(h => (
                        <th
                          key={h}
                          style={{
                            padding: "10px 14px",
                            textAlign: "left",
                            fontSize: 10,
                            fontWeight: 700,
                            color: "#94a3b8",
                            textTransform: "uppercase",
                            letterSpacing: "0.08em",
                            whiteSpace: "nowrap",
                            borderBottom: "1px solid #f1f5f9"
                          }}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sellerOrders
                      .filter(o => {
                        if (sellerStatusFilter === "paid" && o.status !== "paid") return false;
                        if (sellerStatusFilter === "created" && o.status === "paid") return false;
                        if (sellerPlatformFilter !== "all") {
                          const hasPlat = o.platforms.some(p => p.toLowerCase() === sellerPlatformFilter.toLowerCase());
                          if (!hasPlat) return false;
                        }
                        if (sellerOrdersSearch) {
                          const q = sellerOrdersSearch.toLowerCase();
                          const matchName = o.contact_full_name?.toLowerCase().includes(q);
                          const matchEmail = o.user_email?.toLowerCase().includes(q);
                          const matchPhone = o.contact_mobile?.includes(q);
                          const matchId = String(o.id).includes(q);
                          if (!matchName && !matchEmail && !matchPhone && !matchId) return false;
                        }
                        return true;
                      })
                      .map(order => {
                        return (
                          <tr key={order.id} className="tbl-row">
                            {/* Order # */}
                            <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                              <span style={{ fontFamily: "monospace", fontSize: 12, fontWeight: 700, background: "#f1f5f9", padding: "2px 8px", borderRadius: 6, color: "#334155" }}>
                                #{order.id}
                              </span>
                            </td>

                            {/* Customer Name */}
                            <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                              <span style={{ fontSize: 13, fontWeight: 700, color: "#0f172a" }}>
                                {order.contact_full_name}
                              </span>
                            </td>

                            {/* Registered Email */}
                            <td style={{ padding: "12px 14px", fontSize: 12, color: "#64748b", whiteSpace: "nowrap" }}>
                              {order.user_email}
                            </td>

                            {/* WhatsApp / Phone (Non-clickable plain text) */}
                            <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                              <span style={{ fontSize: 12, fontWeight: 600, color: "#1e293b", fontFamily: "monospace" }}>
                                +91 {order.contact_mobile}
                              </span>
                            </td>

                            {/* Marketplaces */}
                            <td style={{ padding: "12px 14px" }}>
                              <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                                {order.platforms.map((plat: string) => {
                                  const p = plat.toLowerCase();
                                  let bg = "#f1f5f9";
                                  let color = "#475569";
                                  let label = plat;

                                  if (p === "amazon") {
                                    bg = "#fff7ed";
                                    color = "#c2410c";
                                    label = "Amazon India";
                                  } else if (p === "flipkart") {
                                    bg = "#eff6ff";
                                    color = "#1d4ed8";
                                    label = "Flipkart";
                                  } else if (p === "meesho") {
                                    bg = "#fdf2f8";
                                    color = "#be185d";
                                    label = "Meesho";
                                  }

                                  return (
                                    <span
                                      key={plat}
                                      style={{
                                        fontSize: 11,
                                        fontWeight: 700,
                                        background: bg,
                                        color: color,
                                        padding: "2px 7px",
                                        borderRadius: 6,
                                        border: `1px solid ${color}25`
                                      }}
                                    >
                                      {label}
                                    </span>
                                  );
                                })}
                              </div>
                            </td>

                            {/* Amount */}
                            <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                              <span style={{ fontSize: 13, fontWeight: 800, color: "#0f172a" }}>
                                ₹{order.amount.toLocaleString("en-IN")}
                              </span>
                            </td>

                            {/* GSTIN */}
                            <td style={{ padding: "12px 14px", fontSize: 11, color: "#64748b", fontFamily: "monospace", whiteSpace: "nowrap" }}>
                              {order.gst_number || "—"}
                            </td>

                            {/* Status */}
                            <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                              {order.status === "paid" ? (
                                <span style={{
                                  fontSize: 11,
                                  fontWeight: 700,
                                  color: "#059669",
                                  background: "#ecfdf5",
                                  border: "1px solid #a7f3d0",
                                  padding: "3px 9px",
                                  borderRadius: 12,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4
                                }}>
                                  <CheckCircle2 size={11} /> Paid
                                </span>
                              ) : (
                                <span style={{
                                  fontSize: 11,
                                  fontWeight: 700,
                                  color: "#d97706",
                                  background: "#fffbeb",
                                  border: "1px solid #fde68a",
                                  padding: "3px 9px",
                                  borderRadius: 12,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4
                                }}>
                                  <Clock size={11} /> Unpaid Lead
                                </span>
                              )}
                            </td>

                            {/* Date & Time */}
                            <td style={{ padding: "12px 14px", fontSize: 11, color: "#64748b", whiteSpace: "nowrap" }}>
                              {(() => {
                                const raw = order.paid_at || order.created_at;
                                if (!raw) return "—";
                                const str = raw.endsWith("Z") || raw.includes("+") ? raw : raw + "Z";
                                const formatted = new Date(str).toLocaleString("en-IN", {
                                  timeZone: "UTC",
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                });
                                return (
                                  <div>
                                    <span style={{ fontWeight: 600, color: "#334155" }}>{formatted}</span>
                                    <p style={{ margin: "2px 0 0", fontSize: 10, color: order.status === "paid" ? "#10b981" : "#d97706" }}>
                                      {order.status === "paid" ? "Payment confirmed" : "Checkout initiated"}
                                    </p>
                                  </div>
                                );
                              })()}
                            </td>
                          </tr>
                        );
                      })}

                    {sellerOrders.length === 0 && !sellerOrdersLoading && (
                      <tr>
                        <td colSpan={9} style={{ padding: 48, textAlign: "center", color: "#94a3b8", fontSize: 14 }}>
                          No seller setup bookings or leads found yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ padding: "11px 22px", borderTop: "1px solid #f1f5f9", display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc" }}>
              <span style={{ fontSize: 12, color: "#94a3b8" }}>
                Total: {sellerOrders.length} records ({sellerOrders.filter(o => o.status === "paid").length} paid, {sellerOrders.filter(o => o.status !== "paid").length} unpaid leads)
              </span>
              <span style={{ fontSize: 11, color: "#cbd5e1", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                Insydz · Assisted Setup Orders
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Listing Wallet & Progress Tracker Tab */}
      {activeTab === "listing_orders" && (
        <div className="fade-in" style={{ animationDelay: "0.04s" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 20 }}>
            <div className="kpi-card">
              <div style={{ flex: 1 }}>
                <p style={{ margin: "0 0 6px", fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Listings Done / Bought
                </p>
                <p style={{ margin: "0 0 4px", fontSize: 26, fontWeight: 800, color: "#1e293b", lineHeight: 1 }}>
                  {listingOrdersSummary?.total_listings_done ?? 0} / {listingOrdersSummary?.total_listings_bought ?? 0}
                </p>
                <span style={{ fontSize: 11, color: "#10b981", fontWeight: 600 }}>
                  {listingOrdersSummary?.total_orders ?? 0} paid orders
                </span>
              </div>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: "linear-gradient(135deg,#10b981,#059669)", display: "flex", alignItems: "center", justifyContent: "center", color: "white" }}>
                <CheckCircle2 size={20} />
              </div>
            </div>

            <div className="kpi-card">
              <div style={{ flex: 1 }}>
                <p style={{ margin: "0 0 6px", fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Unpaid / Leads
                </p>
                <p style={{ margin: "0 0 4px", fontSize: 26, fontWeight: 800, color: "#d97706", lineHeight: 1 }}>
                  {listingOrdersSummary?.unpaid_leads ?? 0}
                </p>
                <span style={{ fontSize: 11, color: "#d97706", fontWeight: 600 }}>
                  Opened Pay, closed without paying
                </span>
              </div>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: "linear-gradient(135deg,#f59e0b,#d97706)", display: "flex", alignItems: "center", justifyContent: "center", color: "white" }}>
                <Clock size={20} />
              </div>
            </div>

            <div className="kpi-card">
              <div style={{ flex: 1 }}>
                <p style={{ margin: "0 0 6px", fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Listing Wallet Spent
                </p>
                <p style={{ margin: "0 0 4px", fontSize: 24, fontWeight: 800, color: "#1e293b", lineHeight: 1 }}>
                  ₹{(listingOrdersSummary?.total_revenue_inr ?? 0).toLocaleString("en-IN")}
                </p>
                <span style={{ fontSize: 11, color: "#64748b" }}>
                  From paid listing orders
                </span>
              </div>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: "linear-gradient(135deg,#6366f1,#4f46e5)", display: "flex", alignItems: "center", justifyContent: "center", color: "white" }}>
                <IndianRupee size={20} />
              </div>
            </div>

            <div className="kpi-card">
              <div style={{ flex: 1 }}>
                <p style={{ margin: "0 0 6px", fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Amazon India
                </p>
                <p style={{ margin: "0 0 4px", fontSize: 24, fontWeight: 800, color: "#ea580c", lineHeight: 1 }}>
                  {listingOrdersSummary?.platform_breakdown?.amazon?.done ?? 0} / {listingOrdersSummary?.platform_breakdown?.amazon?.bought ?? 0}
                </p>
                <span style={{ fontSize: 11, color: "#ea580c", fontWeight: 600 }}>
                  {listingOrdersSummary?.platform_breakdown?.amazon?.orders ?? 0} orders
                </span>
              </div>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: "linear-gradient(135deg,#f97316,#ea580c)", display: "flex", alignItems: "center", justifyContent: "center", color: "white" }}>
                <ShoppingBag size={20} />
              </div>
            </div>

            <div className="kpi-card">
              <div style={{ flex: 1 }}>
                <p style={{ margin: "0 0 6px", fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Flipkart & Meesho
                </p>
                <p style={{ margin: "0 0 4px", fontSize: 22, fontWeight: 800, color: "#1e293b", lineHeight: 1 }}>
                  FK: {listingOrdersSummary?.platform_breakdown?.flipkart?.done ?? 0}/{listingOrdersSummary?.platform_breakdown?.flipkart?.bought ?? 0} • MS: {listingOrdersSummary?.platform_breakdown?.meesho?.done ?? 0}/{listingOrdersSummary?.platform_breakdown?.meesho?.bought ?? 0}
                </p>
                <span style={{ fontSize: 11, color: "#64748b" }}>
                  Done / Bought per site
                </span>
              </div>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: "linear-gradient(135deg,#0284c7,#2563eb)", display: "flex", alignItems: "center", justifyContent: "center", color: "white" }}>
                <Package size={20} />
              </div>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, gap: 12, flexWrap: "wrap" }}>
            <div>
              <p style={{ margin: "0 0 3px", fontSize: 16, fontWeight: 700, color: "#1e293b" }}>
                Wallet Listing Orders & Fulfillment Tracker
              </p>
              <p style={{ margin: 0, fontSize: 12, color: "#94a3b8" }}>
                Type the number of completed listings in the Done field and click Save to update the user&apos;s live tracker.
              </p>
            </div>

            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <input
                value={listingOrdersSearch}
                onChange={e => setListingOrdersSearch(e.target.value)}
                placeholder="Search name, WhatsApp, email, batch..."
                className="tbl-input"
                style={{ width: 230 }}
              />
              <select
                value={listingPlatformFilter}
                onChange={e => setListingPlatformFilter(e.target.value)}
                className="tbl-select"
              >
                <option value="all">All Platforms</option>
                <option value="amazon">Amazon India</option>
                <option value="flipkart">Flipkart</option>
                <option value="meesho">Meesho</option>
              </select>
              <select
                value={listingStatusFilter}
                onChange={e => setListingStatusFilter(e.target.value)}
                className="tbl-select"
              >
                <option value="all">All Orders & Leads</option>
                <option value="paid_only">Paid Orders Only</option>
                <option value="awaiting_payment">Unpaid / Leads Only</option>
                <option value="pending">Pending</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>
              <button onClick={fetchListingOrders} className="hdr-btn">
                <RefreshCw size={13} /> Refresh
              </button>
            </div>
          </div>

          <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
            {listingOrdersLoading ? (
              <div style={{ display: "flex", justifyContent: "center", padding: 60 }}>
                <div style={{ width: 32, height: 32, borderRadius: "50%", border: "3px solid #e2e8f0", borderTop: "3px solid #4f46e5", animation: "spin 0.8s linear infinite" }} />
              </div>
            ) : (
              <div className="table-scroll-container">
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc" }}>
                      {["Order #", "Customer", "WhatsApp", "Platform", "Bought", "Done (Update Count)", "Amount & Rate", "Status", "Date"].map(h => (
                        <th
                          key={h}
                          style={{
                            padding: "10px 14px",
                            textAlign: "left",
                            fontSize: 10,
                            fontWeight: 700,
                            color: "#94a3b8",
                            textTransform: "uppercase",
                            letterSpacing: "0.08em",
                            whiteSpace: "nowrap",
                            borderBottom: "1px solid #f1f5f9"
                          }}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {listingOrders
                      .filter(o => {
                        if (listingPlatformFilter !== "all" && o.platform.toLowerCase() !== listingPlatformFilter) return false;
                        if (listingStatusFilter === "paid_only" && o.status === "awaiting_payment") return false;
                        if (listingStatusFilter !== "all" && listingStatusFilter !== "paid_only" && o.status !== listingStatusFilter) return false;
                        if (listingOrdersSearch) {
                          const q = listingOrdersSearch.toLowerCase();
                          const match =
                            o.contact_full_name?.toLowerCase().includes(q) ||
                            o.user_email?.toLowerCase().includes(q) ||
                            o.contact_mobile?.includes(q) ||
                            o.batch_id?.toLowerCase().includes(q) ||
                            String(o.id).includes(q);
                          if (!match) return false;
                        }
                        return true;
                      })
                      .map(order => {
                        const p = order.platform.toLowerCase();
                        const platStyle =
                          p === "amazon"
                            ? { bg: "#fff7ed", color: "#c2410c", label: "Amazon India" }
                            : p === "flipkart"
                              ? { bg: "#eff6ff", color: "#1d4ed8", label: "Flipkart" }
                              : { bg: "#fdf2f8", color: "#be185d", label: "Meesho" };
                        const draftVal = draftDoneMap[order.id] ?? String(order.listings_done);
                        const isDirty = Number(draftVal) !== order.listings_done;

                        return (
                          <tr key={order.id} className="tbl-row">
                            <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                              <span style={{ fontFamily: "monospace", fontSize: 12, fontWeight: 700, background: "#f1f5f9", padding: "2px 8px", borderRadius: 6, color: "#334155" }}>
                                #{order.id}
                              </span>
                              <div style={{ fontSize: 10, color: "#94a3b8", fontFamily: "monospace", marginTop: 2 }}>
                                {order.batch_id}
                              </div>
                            </td>

                            <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                              <div style={{ fontSize: 13, fontWeight: 700, color: "#0f172a" }}>{order.contact_full_name}</div>
                              <div style={{ fontSize: 11, color: "#64748b" }}>{order.user_email}</div>
                            </td>

                            <td style={{ padding: "12px 14px", whiteSpace: "nowrap", fontFamily: "monospace", fontSize: 12, fontWeight: 600 }}>
                              +91 {order.contact_mobile}
                            </td>

                            <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                              <span style={{ fontSize: 11, fontWeight: 700, background: platStyle.bg, color: platStyle.color, padding: "3px 8px", borderRadius: 6, border: `1px solid ${platStyle.color}25` }}>
                                {platStyle.label}
                              </span>
                            </td>

                            <td style={{ padding: "12px 14px", whiteSpace: "nowrap", fontSize: 13, fontWeight: 800, color: "#0f172a" }}>
                              {order.listings_bought}
                            </td>

                            <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                              {order.status === "awaiting_payment" ? (
                                <span style={{ fontSize: 11, color: "#94a3b8", fontStyle: "italic" }}>
                                  Not paid
                                </span>
                              ) : (
                                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={draftVal}
                                    onChange={e => {
                                      const raw = e.target.value.replace(/\D/g, "");
                                      if (!raw) {
                                        setDraftDoneMap(prev => ({ ...prev, [order.id]: "" }));
                                        return;
                                      }
                                      const cleaned = Math.min(order.listings_bought, parseInt(raw, 10));
                                      setDraftDoneMap(prev => ({ ...prev, [order.id]: String(cleaned) }));
                                    }}
                                    onBlur={() => {
                                      if (draftDoneMap[order.id] === "") {
                                        setDraftDoneMap(prev => ({ ...prev, [order.id]: "0" }));
                                      }
                                    }}
                                    onKeyDown={e => {
                                      if (e.key === "Enter") handleSaveListingDone(order);
                                    }}
                                    className="tbl-input"
                                    style={{ width: 72, textAlign: "center", fontWeight: 700, padding: "5px 8px" }}
                                  />
                                  <button
                                    onClick={() => handleSaveListingDone(order)}
                                    disabled={savingOrderId === order.id}
                                    style={{
                                      padding: "5px 10px",
                                      borderRadius: 6,
                                      fontSize: 11,
                                      fontWeight: 700,
                                      border: "none",
                                      cursor: "pointer",
                                      background: isDirty ? "#4f46e5" : "#e2e8f0",
                                      color: isDirty ? "#ffffff" : "#475569",
                                    }}
                                  >
                                    {savingOrderId === order.id ? "..." : "Save"}
                                  </button>
                                </div>
                              )}
                            </td>

                            <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                              <div style={{ fontSize: 13, fontWeight: 800, color: "#0f172a" }}>₹{order.amount_inr.toLocaleString("en-IN")}</div>
                              <div style={{ fontSize: 10, color: "#64748b" }}>@ ₹{order.rate_per_listing}/listing</div>
                            </td>

                            <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                              {order.status === "completed" ? (
                                <span style={{ fontSize: 11, fontWeight: 700, color: "#059669", background: "#ecfdf5", border: "1px solid #a7f3d0", padding: "3px 9px", borderRadius: 12, display: "inline-flex", alignItems: "center", gap: 4 }}>
                                  <CheckCircle2 size={11} /> Completed
                                </span>
                              ) : order.status === "in_progress" ? (
                                <span style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", background: "#eff6ff", border: "1px solid #bfdbfe", padding: "3px 9px", borderRadius: 12, display: "inline-flex", alignItems: "center", gap: 4 }}>
                                  In Progress
                                </span>
                              ) : order.status === "awaiting_payment" ? (
                                <span style={{ fontSize: 11, fontWeight: 700, color: "#b45309", background: "#fffbeb", border: "1px solid #fde68a", padding: "3px 9px", borderRadius: 12, display: "inline-flex", alignItems: "center", gap: 4 }}>
                                  <Clock size={11} /> Unpaid Lead
                                </span>
                              ) : (
                                <span style={{ fontSize: 11, fontWeight: 700, color: "#d97706", background: "#fffbeb", border: "1px solid #fde68a", padding: "3px 9px", borderRadius: 12, display: "inline-flex", alignItems: "center", gap: 4 }}>
                                  <Clock size={11} /> Pending
                                </span>
                              )}
                            </td>

                            <td style={{ padding: "12px 14px", fontSize: 11, color: "#64748b", whiteSpace: "nowrap" }}>
                              <div>{order.created_at ? new Date(order.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—"}</div>
                              {order.status === "awaiting_payment" && (
                                <div style={{ fontSize: 10, color: "#d97706", marginTop: 2 }}>
                                  Closed without paying
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}

                    {listingOrders.length === 0 && !listingOrdersLoading && (
                      <tr>
                        <td colSpan={9} style={{ padding: 48, textAlign: "center", color: "#94a3b8", fontSize: 14 }}>
                          No listing wallet orders found yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ padding: "11px 22px", borderTop: "1px solid #f1f5f9", display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc" }}>
              <span style={{ fontSize: 12, color: "#94a3b8" }}>
                Total: {listingOrders.length} records ({listingOrdersSummary?.total_orders ?? 0} paid, {listingOrdersSummary?.unpaid_leads ?? 0} unpaid leads) · {listingOrdersSummary?.total_listings_done ?? 0} / {listingOrdersSummary?.total_listings_bought ?? 0} listings done
              </span>
              <span style={{ fontSize: 11, color: "#cbd5e1", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                Insydz · Listing Wallet & Tracker
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Compliance Logs Tab */}
      {activeTab === "compliance" && (
        <div className="fade-in" style={{ animationDelay: "0.04s" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div>
              <p style={{ margin: "0 0 3px", fontSize: 15, fontWeight: 700, color: "#1e293b" }}>Publication Compliance Logs</p>
              <p style={{ margin: 0, fontSize: 12, color: "#94a3b8" }}>Immutable proof-of-publish records. Every listing ever pushed live.</p>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <input value={complianceSearch} onChange={e => setComplianceSearch(e.target.value)} placeholder="Search email or listing ID..." className="tbl-input" style={{ width: 240 }} />
              <button onClick={() => fetchComplianceLogs(compliancePage)} className="hdr-btn"><RefreshCw size={13} /> Refresh</button>
            </div>
          </div>
          <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
            {complianceLoading ? (
              <div style={{ display: "flex", justifyContent: "center", padding: 60 }}>
                <div style={{ width: 32, height: 32, borderRadius: "50%", border: "3px solid #e2e8f0", borderTop: "3px solid #6366f1", animation: "spin 0.8s linear infinite" }} />
              </div>
            ) : (
              <div className="table-scroll-container">
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      {["Timestamp", "Seller", "Listing ID", "Accuracy", "Legal", "Images", "Action"].map(h => (
                        <th key={h} style={{ padding: "10px 14px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em", whiteSpace: "nowrap", borderBottom: "1px solid #f1f5f9", background: "#f8fafc" }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {complianceLogs.filter(l => !complianceSearch || l.user_email?.toLowerCase().includes(complianceSearch.toLowerCase()) || l.user_name?.toLowerCase().includes(complianceSearch.toLowerCase()) || String(l.listing_id).includes(complianceSearch)).map(log => (
                      <tr key={log.id} className="tbl-row">
                        <td style={{ padding: "11px 14px", fontSize: 12, color: "#475569", whiteSpace: "nowrap" }}>{new Date(log.created_at).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" })}</td>
                        <td style={{ padding: "11px 14px" }}><p style={{ margin: "0 0 2px", fontSize: 12, fontWeight: 600, color: "#1e293b" }}>{log.user_name}</p><p style={{ margin: 0, fontSize: 11, color: "#94a3b8" }}>{log.user_email}</p></td>
                        <td style={{ padding: "11px 14px" }}><span style={{ fontFamily: "monospace", fontSize: 12, fontWeight: 600, background: "#f1f5f9", padding: "2px 8px", borderRadius: 6 }}>#{log.listing_id}</span></td>
                        <td style={{ padding: "11px 14px", textAlign: "center" }}>{log.agreed_to_accuracy ? <span style={{ fontSize: 11, fontWeight: 600, color: "#10b981", background: "#d1fae5", padding: "2px 8px", borderRadius: 12 }}>Yes</span> : <span style={{ fontSize: 11, fontWeight: 600, color: "#ef4444", background: "#fee2e2", padding: "2px 8px", borderRadius: 12 }}>No</span>}</td>
                        <td style={{ padding: "11px 14px", textAlign: "center" }}>{log.agreed_to_legal_responsibility ? <span style={{ fontSize: 11, fontWeight: 600, color: "#10b981", background: "#d1fae5", padding: "2px 8px", borderRadius: 12 }}>Yes</span> : <span style={{ fontSize: 11, fontWeight: 600, color: "#ef4444", background: "#fee2e2", padding: "2px 8px", borderRadius: 12 }}>No</span>}</td>
                        <td style={{ padding: "11px 14px", textAlign: "center" }}><span style={{ fontSize: 12, fontWeight: 600, color: "#6366f1" }}>{log.published_images?.length ?? 0}</span></td>
                        <td style={{ padding: "11px 14px" }}><button onClick={() => { setSelectedLog(log); setIsSnapshotOpen(true); }} className="hdr-btn" style={{ fontSize: 11 }}>View Snapshot</button></td>
                      </tr>
                    ))}
                    {complianceLogs.length === 0 && !complianceLoading && (<tr><td colSpan={7} style={{ padding: 48, textAlign: "center", color: "#94a3b8", fontSize: 14 }}>No compliance logs found yet.</td></tr>)}
                  </tbody>
                </table>
              </div>
            )}
            {complianceTotalPages > 1 && (
              <div style={{ padding: "10px 18px", borderTop: "1px solid #f1f5f9", display: "flex", alignItems: "center", justifyContent: "space-between", background: "#f8fafc" }}>
                <span style={{ fontSize: 12, color: "#94a3b8" }}>Page {compliancePage} of {complianceTotalPages}</span>
                <div style={{ display: "flex", gap: 6 }}>
                  <button onClick={() => { const p = Math.max(1, compliancePage - 1); setCompliancePage(p); fetchComplianceLogs(p); }} disabled={compliancePage === 1} className="hdr-btn" style={{ opacity: compliancePage === 1 ? 0.4 : 1, fontSize: 11 }}>Prev</button>
                  <button onClick={() => { const p = Math.min(complianceTotalPages, compliancePage + 1); setCompliancePage(p); fetchComplianceLogs(p); }} disabled={compliancePage === complianceTotalPages} className="hdr-btn" style={{ opacity: compliancePage === complianceTotalPages ? 0.4 : 1, fontSize: 11 }}>Next</button>
                </div>
              </div>
            )}
          </div>
          {isSnapshotOpen && selectedLog && (
            <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }} onClick={() => setIsSnapshotOpen(false)}>
              <div style={{ background: "white", borderRadius: 16, width: "90vw", maxWidth: 1000, maxHeight: "90vh", overflow: "hidden", display: "flex", flexDirection: "column", boxShadow: "0 24px 80px rgba(0,0,0,0.3)" }} onClick={e => e.stopPropagation()}>
                <div style={{ background: "#0f172a", padding: "20px 24px", color: "white" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div>
                      <p style={{ margin: "0 0 4px", fontSize: 18, fontWeight: 700 }}>Snapshot - Listing #{selectedLog.listing_id}</p>
                      <p style={{ margin: 0, fontSize: 12, color: "#94a3b8" }}>Published {new Date(selectedLog.created_at).toLocaleString("en-IN")} by {selectedLog.user_name} ({selectedLog.user_email})</p>
                    </div>
                    <button onClick={() => setIsSnapshotOpen(false)} style={{ background: "#1e293b", border: "none", borderRadius: 8, color: "#94a3b8", padding: "6px 12px", cursor: "pointer", fontSize: 18 }}>X</button>
                  </div>
                  <div style={{ display: "flex", gap: 12, marginTop: 12 }}>
                    <span style={{ fontSize: 11, background: "#10b98120", color: "#10b981", padding: "3px 10px", borderRadius: 12, fontWeight: 600 }}>Accuracy Confirmed</span>
                    <span style={{ fontSize: 11, background: "#10b98120", color: "#10b981", padding: "3px 10px", borderRadius: 12, fontWeight: 600 }}>Legal Responsibility Assumed</span>
                  </div>
                </div>
                <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
                  <div style={{ width: 200, flexShrink: 0, borderRight: "1px solid #f1f5f9", padding: 16, overflowY: "auto" }}>
                    <p style={{ margin: "0 0 10px", fontSize: 11, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase" }}>Evidence ({selectedLog.published_images?.length ?? 0})</p>
                    {(selectedLog.published_images?.length ?? 0) > 0 ? selectedLog.published_images.map((img, i) => (
                      <div key={i} style={{ marginBottom: 8, borderRadius: 8, overflow: "hidden", border: "1px solid #e2e8f0", background: "#f8fafc", position: "relative" }}>
                        <img src={img} alt={`Img ${i + 1}`} style={{ width: "100%", height: 120, objectFit: "contain" }} />
                        <span style={{ position: "absolute", top: 4, left: 4, background: "rgba(0,0,0,0.6)", color: "white", fontSize: 9, padding: "1px 5px", borderRadius: 4 }}>IMG {i + 1}</span>
                      </div>
                    )) : <p style={{ fontSize: 12, color: "#94a3b8", textAlign: "center", paddingTop: 32 }}>No images</p>}
                  </div>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
                    <div style={{ padding: "12px 16px", borderBottom: "1px solid #f1f5f9", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <p style={{ margin: 0, fontSize: 11, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase" }}>Text Payload</p>
                      <span style={{ fontSize: 10, background: "#fef3c7", color: "#92400e", padding: "2px 8px", borderRadius: 6, fontWeight: 600 }}>READ-ONLY</span>
                    </div>
                    <div style={{ flex: 1, overflowY: "auto", padding: 16, background: "#0f172a" }}>
                      <pre style={{ margin: 0, fontSize: 11, color: "#4ade80", fontFamily: "monospace", whiteSpace: "pre-wrap", wordBreak: "break-all", lineHeight: 1.7 }}>
                        {selectedLog.published_data_snapshot ? JSON.stringify(selectedLog.published_data_snapshot, null, 2) : "No snapshot stored."}
                      </pre>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "attribution" && (
        <div className="fade-in">
          {/* Summary KPI Cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14, marginBottom: 18 }}>
            {[
              {
                label: "Attributed Signups",
                value: attrChannels.reduce((acc, r) => acc + (r.signups || 0), 0),
                sub: `${attrChannels.length} channel/campaign groups`,
                icon: <Globe size={18} />,
                grad: "linear-gradient(135deg,#6366f1,#8b5cf6)",
              },
              {
                label: "Attributed Paid Users",
                value: attrChannels.reduce((acc, r) => acc + (r.paid_users || 0), 0),
                sub: "Subscribed from tracked channels",
                icon: <TrendingUp size={18} />,
                grad: "linear-gradient(135deg,#10b981,#059669)",
              },
              {
                label: "Google Ads Pending",
                value: attrConvCounts.pending ?? 0,
                sub: "Ready for Google Ads upload",
                icon: <Clock size={18} />,
                grad: "linear-gradient(135deg,#f59e0b,#f97316)",
              },
              {
                label: "Google Ads Uploaded",
                value: attrConvCounts.uploaded ?? 0,
                sub: `${attrConvCounts.skipped_expired ?? 0} expired (>90d)`,
                icon: <CheckCircle2 size={18} />,
                grad: "linear-gradient(135deg,#06b6d4,#0284c7)",
              },
            ].map((c, idx) => (
              <div key={idx} className="kpi-card" style={{ opacity: 1 }}>
                <div style={{ flex: 1 }}>
                  <p style={{ margin: "0 0 8px", fontSize: 10, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em" }}>
                    {c.label}
                  </p>
                  <p style={{ margin: "0 0 6px", fontSize: 26, fontWeight: 700, color: "#1e293b", lineHeight: 1 }}>
                    {c.value.toLocaleString("en-IN")}
                  </p>
                  <p style={{ margin: 0, fontSize: 11, color: "#64748b" }}>{c.sub}</p>
                </div>
                <div style={{ width: 44, height: 44, borderRadius: 12, flexShrink: 0, background: c.grad, display: "flex", alignItems: "center", justifyContent: "center", color: "white" }}>
                  {c.icon}
                </div>
              </div>
            ))}
          </div>

          {/* Channel Attribution Breakdown */}
          <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
            <div style={{ padding: "16px 18px", borderBottom: "1px solid #f1f5f9", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
              <div>
                <p style={{ margin: "0 0 2px", fontSize: 15, fontWeight: 700, color: "#1e293b" }}>Signups & Paid Conversions by Channel</p>
                <p style={{ margin: 0, fontSize: 12, color: "#94a3b8" }}>Tracks Instagram (Reel, Post, Story, Bio), Facebook, Google Ads, Google Organic & Direct</p>
              </div>
            </div>

            {attrLoading ? (
              <div style={{ padding: 40, textAlign: "center", color: "#94a3b8", fontSize: 13 }}>Loading attribution summary...</div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      {["Channel", "Placement / Medium", "Campaign", "Content / Creative", "Signups", "Paid Users", "Conv. Rate"].map((h) => (
                        <th key={h} style={{ padding: "10px 14px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em", whiteSpace: "nowrap", borderBottom: "1px solid #f1f5f9", background: "#f8fafc" }}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {attrChannels.map((row, idx) => (
                      <tr key={idx} className="tbl-row">
                        <td style={{ padding: "11px 14px" }}>
                          <span style={{ fontSize: 11, fontWeight: 700, background: "#eef2ff", color: "#4f46e5", padding: "3px 10px", borderRadius: 12, textTransform: "capitalize" }}>
                            {row.channel}
                          </span>
                        </td>
                        <td style={{ padding: "11px 14px", fontSize: 12, fontWeight: 600, color: "#334155", textTransform: "capitalize" }}>
                          {row.sub_channel}
                        </td>
                        <td style={{ padding: "11px 14px", fontSize: 12, color: "#64748b" }}>{row.utm_campaign || "—"}</td>
                        <td style={{ padding: "11px 14px", fontSize: 12, color: "#64748b" }}>{row.utm_content || "—"}</td>
                        <td style={{ padding: "11px 14px", fontSize: 13, fontWeight: 700, color: "#1e293b" }}>{row.signups}</td>
                        <td style={{ padding: "11px 14px", fontSize: 13, fontWeight: 700, color: "#10b981" }}>{row.paid_users}</td>
                        <td style={{ padding: "11px 14px", fontSize: 12, fontWeight: 600, color: "#475569" }}>
                          {pct(row.paid_users, row.signups)}%
                        </td>
                      </tr>
                    ))}
                    {attrChannels.length === 0 && (
                      <tr>
                        <td colSpan={7} style={{ padding: 40, textAlign: "center", color: "#94a3b8", fontSize: 13 }}>
                          No attributed signups recorded yet. New signups from tracked links will appear here.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Google Ads Plan Purchase Conversions */}
          <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
            <div style={{ padding: "16px 18px", borderBottom: "1px solid #f1f5f9", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
              <div>
                <p style={{ margin: "0 0 2px", fontSize: 15, fontWeight: 700, color: "#1e293b" }}>Google Ads &ldquo;Plan purchase&rdquo; Conversions</p>
                <p style={{ margin: 0, fontSize: 12, color: "#94a3b8" }}>First paid subscription per Google Ads click (excludes renewals, AI credits, and ₹999 setup orders)</p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <select
                  value={attrStatusFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAttrStatusFilter(val);
                    fetchAttributionData(val);
                  }}
                  className="tbl-select"
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="uploaded">Uploaded</option>
                  <option value="skipped_expired">Skipped (&gt;90d)</option>
                  <option value="failed">Failed</option>
                </select>
                <button
                  onClick={() => downloadGoogleAdsCsv(false)}
                  disabled={attrCsvDownloading}
                  className="hdr-btn"
                >
                  <Download size={13} /> Download Pending CSV
                </button>
                <button
                  onClick={() => downloadGoogleAdsCsv(true)}
                  disabled={attrCsvDownloading}
                  className="hdr-btn"
                  style={{ background: "#4f46e5", color: "white", borderColor: "#4f46e5" }}
                >
                  <Download size={13} /> Download &amp; Mark Uploaded
                </button>
              </div>
            </div>

            {attrLoading ? (
              <div style={{ padding: 40, textAlign: "center", color: "#94a3b8", fontSize: 13 }}>Loading Google Ads conversions...</div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      {["User ID", "Plan", "Value (INR)", "Conversion Time (IST)", "Click ID (gclid / gbraid / wbraid)", "Order ID", "Status"].map((h) => (
                        <th key={h} style={{ padding: "10px 14px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em", whiteSpace: "nowrap", borderBottom: "1px solid #f1f5f9", background: "#f8fafc" }}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {googleAdsConvs.map((c) => {
                      const clickId = c.gclid || c.gbraid || c.wbraid || "—";
                      const badgeStyle =
                        c.upload_status === "uploaded"
                          ? { bg: "#d1fae5", color: "#059669" }
                          : c.upload_status === "pending"
                            ? { bg: "#fef3c7", color: "#d97706" }
                            : { bg: "#fee2e2", color: "#dc2626" };
                      return (
                        <tr key={c.id} className="tbl-row">
                          <td style={{ padding: "11px 14px", fontSize: 12, fontWeight: 600, color: "#1e293b" }}>#{c.user_id}</td>
                          <td style={{ padding: "11px 14px", fontSize: 12, fontWeight: 600, color: "#4f46e5", textTransform: "capitalize" }}>{c.plan_id}</td>
                          <td style={{ padding: "11px 14px", fontSize: 12, fontWeight: 700, color: "#1e293b" }}>{inr(c.conversion_value)}</td>
                          <td style={{ padding: "11px 14px", fontSize: 12, fontFamily: "monospace", color: "#475569", whiteSpace: "nowrap" }}>{c.conversion_time}</td>
                          <td style={{ padding: "11px 14px", fontSize: 11, fontFamily: "monospace", color: "#64748b", maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={clickId}>
                            {clickId}
                          </td>
                          <td style={{ padding: "11px 14px", fontSize: 11, fontFamily: "monospace", color: "#64748b" }}>{c.order_id}</td>
                          <td style={{ padding: "11px 14px" }}>
                            <span style={{ fontSize: 11, fontWeight: 700, background: badgeStyle.bg, color: badgeStyle.color, padding: "2px 10px", borderRadius: 12 }}>
                              {c.upload_status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                    {googleAdsConvs.length === 0 && (
                      <tr>
                        <td colSpan={7} style={{ padding: 40, textAlign: "center", color: "#94a3b8", fontSize: 13 }}>
                          No Google Ads Plan purchase conversions found for this filter yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}

// — Sub-components ——————————————————————————————————————————————————————————————————————————

function UsagePill({ used, color }: { used: number; color: string }) {
  if (!used) return <span style={{ fontSize: 11, color: "#cbd5e1" }}>0</span>;
  return (
    <span style={{ fontSize: 11, fontWeight: 700, color, background: color + "18", padding: "2px 8px", borderRadius: 4 }}>
      {used}
    </span>
  );
}

function DetailCard({ title, icon, color, children }: { title: string; icon: React.ReactNode; color: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "white", border: "1px solid #f1f5f9", borderRadius: 10, padding: "14px 16px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
        <span style={{ color }}>{icon}</span>
        <p style={{ margin: 0, fontSize: 11, fontWeight: 700, color: "#1e293b", textTransform: "uppercase", letterSpacing: "0.1em" }}>{title}</p>
      </div>
      {children}
    </div>
  );
}

function DetailRow({ label, value, mono }: { label: string; value: string | number | null | undefined; mono?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "4px 0", borderBottom: "1px solid #f8fafc" }}>
      <span style={{ fontSize: 11, color: "#94a3b8", flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: 11, color: value ? "#1e293b" : "#cbd5e1", fontWeight: value ? 500 : 400, textAlign: "right", fontFamily: mono ? "monospace" : "inherit", wordBreak: "break-all" }}>
        {value === null || value === undefined || value === "" ? "—" : String(value)}
      </span>
    </div>
  );
}

function PanelHead({ title, sub }: { title: string; sub: string }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <p style={{ margin: "0 0 2px", fontSize: 15, fontWeight: 700, color: "#1e293b" }}>{title}</p>
      <p style={{ margin: 0, fontSize: 12, color: "#94a3b8" }}>{sub}</p>
    </div>
  );
}

// â”€â”€ CSS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
  * { box-sizing: border-box; }
  ::-webkit-scrollbar       { width: 5px; height: 5px; }
  ::-webkit-scrollbar-track { background: #f8fafc; }
  ::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 3px; }

  /* Beautiful Table Slider (Scrollbar) */
  .table-scroll-container {
    overflow-x: auto;
    overflow-y: auto;
    max-height: calc(100vh - 240px);
    padding-bottom: 8px;
  }
  .table-scroll-container::-webkit-scrollbar {
    height: 14px;
  }
  .table-scroll-container::-webkit-scrollbar-track {
    background: #f1f5f9;
    border-radius: 10px;
  }
  .table-scroll-container::-webkit-scrollbar-thumb {
    background: #94a3b8;
    border-radius: 10px;
    border: 3px solid #f1f5f9;
  }
  .table-scroll-container::-webkit-scrollbar-thumb:hover {
    background: #64748b;
  }

  @keyframes spin   { to { transform: rotate(360deg); } }
  @keyframes fadeIn { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:translateY(0); } }
  @keyframes cellIn { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }

  .fade-in { animation: fadeIn 0.45s ease forwards; }
  .flex-between { display:flex; justify-content:space-between; align-items:flex-start; }
  .mb-6 { margin-bottom: 24px; }

  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 14px;
    margin-bottom: 18px;
  }
  .kpi-card {
    background: white; border-radius: 14px; padding: 18px 16px;
    display: flex; align-items: center; gap: 12px;
    box-shadow: 0 1px 8px rgba(0,0,0,0.06); border: 1px solid #f1f5f9;
    animation: cellIn 0.45s ease forwards; opacity: 0;
    transition: box-shadow 0.2s, transform 0.2s;
  }
  .kpi-card:hover { box-shadow: 0 6px 22px rgba(0,0,0,0.1); transform: translateY(-2px); }

  .mid-grid {
    display: grid;
    grid-template-columns: 1.5fr 1.2fr 1fr;
    gap: 14px;
    margin-bottom: 18px;
  }

  .panel {
    background: white; border-radius: 14px; padding: 20px 22px;
    box-shadow: 0 1px 8px rgba(0,0,0,0.06); border: 1px solid #f1f5f9;
    margin-bottom: 18px;
  }

  .hdr-btn {
    display: flex; align-items: center; gap: 6px;
    background: white; border: 1px solid #e2e8f0; border-radius: 8px;
    padding: 6px 13px; color: #64748b; font-size: 12px; cursor: pointer;
    font-family: inherit; font-weight: 500; transition: all 0.15s;
  }
  .hdr-btn:hover { background: #f8fafc; border-color: #6366f1; color: #6366f1; }

  .tbl-input {
    background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;
    padding: 7px 12px; color: #1e293b; font-size: 12px;
    font-family: inherit; outline: none;
  }
  .tbl-input::placeholder { color: #94a3b8; }
  .tbl-input:focus { border-color: #6366f1; }

  .tbl-select {
    background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;
    padding: 7px 12px; color: #64748b; font-size: 12px; cursor: pointer;
    font-family: inherit; outline: none;
  }
  .tbl-select:focus { border-color: #6366f1; }

  /* Table styling */
  table thead th {
    position: sticky;
    top: 0;
    z-index: 10;
    background: #f8fafc;
    box-shadow: 0 1px 0 #f1f5f9;
  }
  
  .tbl-row { border-top: 1px solid #f8fafc; transition: background 0.12s; }
  .tbl-row:hover { background: #f0f4ff; }

  @media (max-width: 1280px) { .kpi-grid { grid-template-columns: repeat(3,1fr); } }
  @media (max-width: 900px)  { .mid-grid { grid-template-columns: 1fr; } }
  @media (max-width: 768px)  { .kpi-grid { grid-template-columns: repeat(2,1fr); } }
`;
