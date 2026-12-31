import { useState, useEffect, useRef, useCallback } from "react";
import { sanitizeApiError } from "@/lib/sanitize-error";
import { createPortal } from "react-dom";
import {
  X, CreditCard, Building2, CheckCircle2, AlertCircle,
  Loader2, ChevronDown, Shield, User, Mail,
  Phone, MapPin, FileText, Sparkles, Lock, RefreshCw, Tag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { API_BASE_URL } from "@/lib/config";

const API_BASE = API_BASE_URL;

export interface PaymentPlan {
  id: string;
  name: string;
  price: number;      // prorated charge from /billing-preview
  description: string;
  priceNote?: string; // e.g. "₹400 credit applied — pay ₹1599 today"
}

interface BillingForm {
  fullName: string;
  email: string;
  mobile: string;
  companyName: string;
  billingAddress: string;
}

interface PriceBreakup {
  originalPrice: number;
  discountAmount: number;
  total: number;
}

export interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  plan: PaymentPlan;
  userId: number;
  userEmail?: string;
  userName?: string;
  userMobile?: string;
  onPaymentSuccess: (planId: string) => void;
  isCreditMode?: boolean;
  /** Optional promo code pre-filled and auto-validated when the modal opens */
  initialPromoCode?: string;
}

// ─── Razorpay globals ─────────────────────────────────────────────────────────

declare global {
  interface Window {
    Razorpay: new (options: RazorpayOptions) => RazorpayInstance;
  }
}
interface RazorpayOptions {
  key: string;
  amount?: number;
  currency?: string;
  name: string;
  description: string;
  order_id?: string;
  subscription_id?: string;
  prefill: { name: string; email: string; contact: string; method?: string };
  config?: Record<string, unknown>;
  notes: Record<string, string>;
  theme: { color: string };
  handler: (response: RazorpayResponse) => void;
  modal: { ondismiss: () => void; escape: boolean; animation: boolean };
}
interface RazorpayResponse {
  razorpay_payment_id: string;
  razorpay_order_id?: string;
  razorpay_subscription_id?: string;
  razorpay_signature: string;
}
interface RazorpayInstance {
  open: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const normalizeIndianMobile = (raw?: string): string => {
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  if (digits.length > 10) return digits.slice(-10);
  return digits;
};

const loadRazorpay = (): Promise<boolean> =>
  new Promise((resolve) => {
    if (typeof window !== "undefined" && window.Razorpay) return resolve(true);
    if (document.getElementById("rzp-sdk")) return resolve(true);
    const s = document.createElement("script");
    s.id = "rzp-sdk";
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });

// ─── Field wrapper ────────────────────────────────────────────────────────────

function Field({
  label, required = false, icon, error, hint, children, span2 = false,
}: {
  label: string; required?: boolean; icon?: React.ReactNode;
  error?: string; hint?: string; children: React.ReactNode; span2?: boolean;
}) {
  return (
    <div className={span2 ? "sm:col-span-2" : ""}>
      <Label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1 block">
        {label}{required && <span className="text-rose-400 ml-0.5">*</span>}
      </Label>
      <div className="relative">
        {icon && (
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none z-10">
            {icon}
          </span>
        )}
        <div className={icon ? "[&_input]:pl-9 [&_textarea]:pl-9" : ""}>{children}</div>
      </div>
      {error && (
        <p className="text-xs text-rose-500 mt-1 flex items-center gap-1">
          <AlertCircle className="h-3 w-3 flex-shrink-0" />{error}
        </p>
      )}
      {hint && !error && <p className="text-xs text-slate-400 mt-1">{hint}</p>}
    </div>
  );
}

// ─── MAIN COMPONENT ───────────────────────────────────────────────────────────

export default function PaymentModal(props: PaymentModalProps) {
  if (!props.isOpen || typeof document === "undefined") return null;

  return createPortal(<PaymentModalInner {...props} />, document.body);
}

function PaymentModalInner({
  isOpen, onClose, plan, userId, userEmail = "", userName = "", userMobile = "",
  onPaymentSuccess, isCreditMode = false, initialPromoCode = "",
}: PaymentModalProps) {
  const [processing, setProcessing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [invoiceId, setInvoiceId] = useState<number | null>(null);
  const [autoRenew, setAutoRenew] = useState(true);

  const [showPromo, setShowPromo] = useState(false);
  const [showOptionalCompany, setShowOptionalCompany] = useState(false);

  const mountedRef = useRef(true);
  const paymentHandledRef = useRef(false);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (mountedRef.current && !closingRef.current) {
          setIsVisible(true);
        }
      });
    });

    return () => {
      mountedRef.current = false;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const handleClose = useCallback(() => {
    if ((processing && !done) || closingRef.current) return;
    closingRef.current = true;
    setIsVisible(false);
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 280);
  }, [processing, done, onClose]);

  const [form, setForm] = useState<BillingForm>({
    fullName: userName,
    email: userEmail,
    mobile: normalizeIndianMobile(userMobile),
    companyName: "",
    billingAddress: "",
  });
  const [errs, setErrs] = useState<Partial<Record<keyof BillingForm, string>>>({});
  const [promoCode, setPromoCode] = useState("");
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [promoError, setPromoError] = useState("");
  const [promoSuccess, setPromoSuccess] = useState("");
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);

  const [breakup, setBreakup] = useState<PriceBreakup>({
    originalPrice: plan.price,
    discountAmount: 0,
    total: plan.price,
  });

  const validatePromoCode = useCallback(async (rawCode: string) => {
    const trimmed = rawCode.trim();
    if (!trimmed) return;
    setIsValidatingPromo(true);
    setPromoError("");
    setPromoSuccess("");
    try {
      const res = await fetch(
        `${API_BASE}/api/promo/validate?code=${encodeURIComponent(trimmed)}&user_id=${userId}`
      );
      const data = await res.json();
      if (!res.ok) throw new Error(sanitizeApiError(data.detail, "Invalid promo code."));

      if (!mountedRef.current) return;
      setPromoDiscount(data.discount_percentage);
      setPromoSuccess(`${data.discount_percentage}% discount applied!`);
    } catch (err) {
      if (!mountedRef.current) return;
      setPromoError(
        err instanceof Error
          ? sanitizeApiError(err.message, "Invalid promo code.")
          : "Invalid promo code."
      );
      setPromoDiscount(0);
    } finally {
      if (mountedRef.current) {
        setIsValidatingPromo(false);
      }
    }
  }, [userId]);

  const validatePromo = async () => {
    await validatePromoCode(promoCode);
  };

  useEffect(() => {
    if (isOpen) {
      setProcessing(false);
      setLoading(false);
      setError(null);
      setDone(false);
      setInvoiceId(null);
      setErrs({});
      paymentHandledRef.current = false;
      setAutoRenew(true);
      const prefilled = initialPromoCode.trim();
      setPromoCode(prefilled);
      setPromoDiscount(0);
      setPromoError("");
      setPromoSuccess("");
      setShowPromo(Boolean(prefilled));
      setShowOptionalCompany(false);
      setForm({
        fullName: userName || "",
        email: userEmail || "",
        mobile: normalizeIndianMobile(userMobile),
        companyName: "",
        billingAddress: "",
      });
      setBreakup({ originalPrice: plan.price, discountAmount: 0, total: plan.price });
      if (prefilled && userId) {
        void validatePromoCode(prefilled);
      }
    }
  }, [isOpen, plan.price, userName, userEmail, userMobile, initialPromoCode, userId, validatePromoCode]);

  useEffect(() => {
    const discountAmount = promoDiscount
      ? Math.floor((plan.price * promoDiscount) / 100)
      : 0;
    const total = Math.max(0, plan.price - discountAmount);
    setBreakup({ originalPrice: plan.price, discountAmount, total });
  }, [plan.price, promoDiscount]);

  const set = (k: keyof BillingForm, v: string) => {
    setForm((p) => ({ ...p, [k]: v }));
    setErrs((p) => ({ ...p, [k]: undefined }));
  };

  const validate = (): boolean => {
    const e: Partial<Record<keyof BillingForm, string>> = {};
    if (!form.fullName.trim()) e.fullName = "Full name is required.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) e.email = "Enter a valid email.";
    if (!/^[6-9]\d{9}$/.test(form.mobile)) e.mobile = "Enter a valid 10-digit mobile number.";
    if (!form.billingAddress.trim()) e.billingAddress = "Billing address is required.";
    setErrs(e);
    return Object.keys(e).length === 0;
  };

  const clearPromo = () => {
    setPromoCode("");
    setPromoDiscount(0);
    setPromoSuccess("");
    setPromoError("");
  };

  const verify = useCallback(async (r: RazorpayResponse, dbId: number) => {
    try {
      const verifyEndpoint = isCreditMode
        ? `${API_BASE}/api/payments/verify-credit-order`
        : r.razorpay_subscription_id
          ? `${API_BASE}/api/payments/verify-subscription`
          : `${API_BASE}/api/payments/verify`;

      const verifyBody = isCreditMode
        ? {
            razorpay_payment_id: r.razorpay_payment_id,
            razorpay_order_id: r.razorpay_order_id,
            razorpay_signature: r.razorpay_signature,
            order_db_id: dbId,
            user_id: userId,
            credits: parseInt(plan.id.replace("ai_credits_", "")),
          }
        : r.razorpay_subscription_id
          ? {
              razorpay_payment_id: r.razorpay_payment_id,
              razorpay_subscription_id: r.razorpay_subscription_id,
              razorpay_signature: r.razorpay_signature,
              user_id: userId,
              plan_id: plan.id,
            }
          : {
              razorpay_payment_id: r.razorpay_payment_id,
              razorpay_order_id: r.razorpay_order_id,
              razorpay_signature: r.razorpay_signature,
              order_db_id: dbId,
              user_id: userId,
              plan_id: plan.id,
            };

      const res = await fetch(verifyEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(verifyBody),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(sanitizeApiError(d.detail, "Verification failed. Contact support."));
      }
      const resData = await res.json().catch(() => ({}));
      if (!mountedRef.current) return;
      setInvoiceId(resData.order_id || dbId);
      setDone(true);
      setProcessing(false);
      onPaymentSuccess(plan.id);
    } catch (err) {
      if (!mountedRef.current) return;
      setError(
        err instanceof Error
          ? sanitizeApiError(err.message, "Verification failed. Contact support@insydz.com")
          : "Verification failed. Contact support@insydz.com"
      );
      setProcessing(false);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [userId, plan.id, isCreditMode, onPaymentSuccess]);

  const pay = async () => {
    if (!mountedRef.current) return;
    if (!validate()) return;

    setLoading(true);
    setError(null);

    try {
      const sdkLoaded = await loadRazorpay();
      if (!sdkLoaded) throw new Error("Failed to load Razorpay. Check your internet connection.");

      const isRecurring =
        !isCreditMode &&
        (plan.id === "starter" || plan.id === "basic" || plan.id === "premium") &&
        autoRenew;

      let createEndpoint = `${API_BASE}/api/payments/create-order`;
      if (isCreditMode) {
        createEndpoint = `${API_BASE}/api/payments/create-credit-order`;
      } else if (isRecurring) {
        createEndpoint = `${API_BASE}/api/payments/create-subscription`;
      }

      const billingDetails = {
        full_name: form.fullName.trim(),
        email: form.email.trim(),
        mobile: form.mobile,
        company_name: form.companyName.trim() || null,
        billing_address: form.billingAddress.trim(),
        gst_number: null,
        gst_amount: 0,
        base_amount: breakup.total,
      };

      const bodyPayload = isCreditMode
        ? {
            user_id: userId,
            credits: parseInt(plan.id.replace("ai_credits_", "")),
            amount: breakup.total,
            billing: billingDetails,
          }
        : {
            user_id: userId,
            plan_id: plan.id,
            amount: breakup.total,
            billing: billingDetails,
            promo_code: promoDiscount ? promoCode.trim() : null,
          };

      const res = await fetch(createEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(bodyPayload),
      });

      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(sanitizeApiError(d.detail, "Failed to create payment order."));
      }

      const data = await res.json();

      if (data.already_active) {
        if (!mountedRef.current) return;
        setDone(true);
        onPaymentSuccess(plan.id);
        setLoading(false);
        return;
      }

      if (!mountedRef.current) return;
      setProcessing(true);
      paymentHandledRef.current = false;

      const options: RazorpayOptions = {
        key: data.razorpay_key_id,
        name: "Insydz Analytics",
        description: isCreditMode
          ? "AI Credits Pack"
          : isRecurring
            ? `${plan.name} Plan – Monthly Recurring`
            : `${plan.name} Plan – 30 Days Access`,
        prefill: {
          name: form.fullName.trim(),
          email: form.email.trim(),
          contact: `+91${form.mobile}`,
        },
        notes: {
          plan_id: plan.id,
          user_id: String(userId),
        },
        theme: { color: "#0284c7" },
        handler: async (response: RazorpayResponse) => {
          paymentHandledRef.current = true;
          await verify(response, data.order_db_id);
        },
        modal: {
          escape: false,
          animation: true,
          ondismiss: () => {
            if (!paymentHandledRef.current && mountedRef.current) {
              setLoading(false);
              setProcessing(false);
            }
          },
        },
      };

      if (data.razorpay_subscription_id) {
        options.subscription_id = data.razorpay_subscription_id;
      } else {
        options.order_id = data.razorpay_order_id;
        options.amount = data.amount;
        options.currency = data.currency;
      }

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err) {
      if (!mountedRef.current) return;
      setError(
        err instanceof Error
          ? sanitizeApiError(err.message, "Payment failed. Please try again.")
          : "Payment failed. Please try again."
      );
      setLoading(false);
      setProcessing(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      className={`fixed inset-0 z-[99999] flex items-end sm:items-center justify-center p-0 sm:p-4 transition-opacity duration-300 ease-out ${
        isVisible ? "opacity-100" : "opacity-0"
      }`}
      style={{ backgroundColor: "rgba(15,23,42,0.65)", backdropFilter: "blur(6px)" }}
    >
      <div
        className={`bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col will-change-transform transition-all duration-[350ms] ${
          isVisible
            ? "translate-y-0 opacity-100 sm:scale-100 ease-[cubic-bezier(0.32,0.72,0,1)]"
            : "translate-y-full sm:translate-y-3 opacity-100 sm:opacity-0 sm:scale-95 ease-in"
        }`}
        style={{ maxHeight: "94vh" }}
      >
        {/* Mobile bottom-sheet handle */}
        <div className="sm:hidden pt-2.5 pb-0.5 flex-shrink-0">
          <div className="mx-auto h-1 w-10 rounded-full bg-slate-300" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 flex-shrink-0 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-700 flex items-center justify-center shadow-lg shadow-sky-200 flex-shrink-0">
              <CreditCard className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-sky-600 uppercase tracking-widest">Checkout</p>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight truncate">
                {plan.name} Plan
              </h2>
            </div>
          </div>
          <button
            onClick={handleClose}
            disabled={processing && !done}
            aria-label="Close checkout"
            className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 sm:py-5">
          {done ? (
            <div className="text-center py-4">
              <div className="relative w-24 h-24 mx-auto mb-6">
                <div className="absolute inset-0 rounded-full bg-green-100 animate-pulse" />
                <div className="relative w-24 h-24 rounded-full bg-green-50 border-2 border-green-200 flex items-center justify-center">
                  <CheckCircle2 className="h-12 w-12 text-green-500" />
                </div>
              </div>
              <h3 className="text-2xl font-extrabold text-slate-900 mb-1">Payment Successful!</h3>
              <p className="text-slate-500 mb-1">
                You're now on the <span className="font-bold text-sky-600">{plan.name}</span> plan.
              </p>
              <p className="text-sm text-slate-400 mb-8">
                Confirmation email sent to <strong className="text-slate-600">{form.email}</strong>
              </p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                {invoiceId && (
                  <a
                    href={`${API_BASE}/api/payments/invoice/${invoiceId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border-2 border-sky-200 text-sky-700 hover:bg-sky-50 transition-colors text-sm font-semibold"
                  >
                    <FileText className="h-4 w-4" />
                    Download Invoice PDF
                  </a>
                )}
                <Button
                  onClick={handleClose}
                  className="bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-700 hover:to-blue-800 text-white px-8 rounded-xl font-bold shadow-md shadow-sky-200"
                >
                  Go to Dashboard
                </Button>
              </div>
            </div>
          ) : processing ? (
            <div className="text-center py-10 space-y-5">
              <div className="relative w-20 h-20 mx-auto">
                <div className="absolute inset-0 rounded-full bg-sky-100 animate-ping opacity-50" />
                <div className="relative w-20 h-20 rounded-full bg-sky-50 border-2 border-sky-200 flex items-center justify-center">
                  <Loader2 className="h-9 w-9 text-sky-600 animate-spin" />
                </div>
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">Razorpay is open</h3>
                <p className="text-sm text-slate-500 max-w-xs mx-auto mt-2">
                  Complete payment in the Razorpay window. Do not close or refresh this tab.
                </p>
              </div>
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-sky-50 border border-sky-200">
                <Lock className="h-3.5 w-3.5 text-sky-500" />
                <span className="text-xs font-semibold text-sky-700">
                  ₹{breakup.total.toLocaleString("en-IN")} · {plan.name} Plan
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {error && (
                <Alert variant="destructive" className="rounded-xl border-rose-200 bg-rose-50">
                  <AlertCircle className="h-4 w-4 text-rose-500" />
                  <AlertDescription className="text-rose-700 text-sm">{error}</AlertDescription>
                </Alert>
              )}

              {/* Billing Fields (pre-filled from account) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Field
                  label="Full Name"
                  required
                  icon={<User className="h-4 w-4" />}
                  error={errs.fullName}
                  span2
                >
                  <Input
                    value={form.fullName}
                    onChange={(e) => set("fullName", e.target.value)}
                    autoComplete="off"
                    placeholder="Your full name"
                    className={`rounded-xl border-slate-200 bg-slate-50 focus:bg-white transition-colors h-10 ${
                      errs.fullName ? "border-rose-400 bg-rose-50" : ""
                    }`}
                  />
                </Field>

                <Field
                  label="Email"
                  required
                  icon={<Mail className="h-4 w-4" />}
                  error={errs.email}
                >
                  <Input
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    value={form.email}
                    onChange={(e) => set("email", e.target.value)}
                    placeholder="you@example.com"
                    className={`rounded-xl border-slate-200 bg-slate-50 focus:bg-white transition-colors h-10 ${
                      errs.email ? "border-rose-400 bg-rose-50" : ""
                    }`}
                  />
                </Field>

                <Field
                  label="Mobile Number"
                  required
                  icon={<Phone className="h-4 w-4" />}
                  error={errs.mobile}
                >
                  <Input
                    type="tel"
                    inputMode="tel"
                    autoComplete="off"
                    value={form.mobile}
                    onChange={(e) => set("mobile", normalizeIndianMobile(e.target.value))}
                    placeholder="10-digit mobile"
                    maxLength={10}
                    className={`rounded-xl border-slate-200 bg-slate-50 focus:bg-white transition-colors h-10 ${
                      errs.mobile ? "border-rose-400 bg-rose-50" : ""
                    }`}
                  />
                </Field>

                <Field
                  label="Billing Address"
                  required
                  icon={<MapPin className="h-4 w-4" />}
                  error={errs.billingAddress}
                  span2
                >
                  <Textarea
                    id="inv_details"
                    name="inv_details"
                    value={form.billingAddress}
                    onChange={(e) => set("billingAddress", e.target.value)}
                    autoComplete="one-time-code"
                    data-1p-ignore="true"
                    data-lpignore="true"
                    data-form-type="other"
                    placeholder="Flat / office, area & PIN code"
                    rows={2}
                    className={`rounded-xl border-slate-200 bg-slate-50 focus:bg-white transition-colors resize-none pt-2 ${
                      errs.billingAddress ? "border-rose-400 bg-rose-50" : ""
                    }`}
                  />
                </Field>
              </div>

              {/* Optional Company Name & Promo Code (collapsed by default) */}
              <div className="space-y-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowOptionalCompany((v) => !v)}
                    aria-expanded={showOptionalCompany}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-slate-600 hover:bg-slate-100/70 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Building2 className="h-3.5 w-3.5 text-slate-400" />
                      Add company name (optional)
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${
                        showOptionalCompany ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {showOptionalCompany && (
                    <div className="px-3.5 pb-3 pt-2 border-t border-slate-200/70 bg-white">
                      <Field label="Company Name" icon={<Building2 className="h-4 w-4" />}>
                        <Input
                          value={form.companyName}
                          onChange={(e) => set("companyName", e.target.value)}
                          autoComplete="off"
                          placeholder="Company name (optional)"
                          className="rounded-xl border-slate-200 bg-slate-50 focus:bg-white transition-colors h-10"
                        />
                      </Field>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowPromo((v) => !v)}
                    aria-expanded={showPromo || Boolean(promoSuccess)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Tag className="h-3.5 w-3.5 text-sky-600" />
                      {promoSuccess ? (
                        <span className="text-emerald-700">
                          Promo applied: <span className="font-mono font-bold">{promoCode}</span> (−{promoDiscount}%)
                        </span>
                      ) : (
                        "Have a promo code?"
                      )}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${
                        showPromo ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {(showPromo || Boolean(promoSuccess)) && (
                    <div className="px-3.5 pb-3 pt-2 border-t border-slate-100 space-y-2">
                      <div className="flex gap-2">
                        <Input
                          value={promoCode}
                          onChange={(e) => {
                            setPromoCode(e.target.value.toUpperCase());
                            if (promoDiscount) {
                              setPromoDiscount(0);
                              setPromoSuccess("");
                            }
                            setPromoError("");
                          }}
                          placeholder="Enter promo code"
                          className={`rounded-xl h-10 transition-colors flex-1 uppercase ${
                            promoSuccess ? "border-emerald-400 bg-emerald-50" : ""
                          } ${promoError ? "border-rose-400 bg-rose-50" : ""}`}
                        />
                        {promoSuccess ? (
                          <Button
                            type="button"
                            onClick={clearPromo}
                            variant="outline"
                            className="h-10 rounded-xl px-4 font-semibold text-slate-600"
                          >
                            Remove
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            onClick={validatePromo}
                            disabled={!promoCode.trim() || isValidatingPromo}
                            variant="secondary"
                            className="h-10 rounded-xl px-5 font-semibold"
                          >
                            {isValidatingPromo ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              "Apply"
                            )}
                          </Button>
                        )}
                      </div>
                      {promoError && (
                        <p className="text-xs text-rose-500 flex items-center gap-1">
                          <AlertCircle className="h-3 w-3" />
                          {promoError}
                        </p>
                      )}
                      {promoSuccess && (
                        <p className="text-xs text-emerald-600 flex items-center gap-1 font-semibold">
                          <CheckCircle2 className="h-3 w-3" />
                          {promoSuccess}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Auto-Renewal Toggle (Subscription Plans Only) */}
              {!isCreditMode && (
                <div className="rounded-xl border border-sky-100 bg-sky-50/70 px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors ${
                        autoRenew ? "bg-sky-500 text-white" : "bg-slate-200 text-slate-500"
                      }`}
                    >
                      <RefreshCw className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800">
                        Auto-Renewal{" "}
                        <span
                          className={`ml-1 text-[10px] px-1.5 py-0.5 rounded-full ${
                            autoRenew ? "bg-sky-100 text-sky-700" : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          {autoRenew ? "ON" : "OFF"}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {autoRenew
                          ? "Renews monthly. Cancel anytime."
                          : "One-time payment for 30 days."}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoRenew}
                    onClick={() => setAutoRenew((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      autoRenew ? "bg-sky-600" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                        autoRenew ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              )}

              {/* Final Payable Amount (Single Clear Summary) */}
              <div className="rounded-2xl bg-sky-50 border border-sky-100 px-4 py-3.5">
                {plan.priceNote && (
                  <p className="text-xs text-sky-700 mb-2 leading-relaxed">{plan.priceNote}</p>
                )}
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-sky-700 uppercase tracking-wider">
                      Final Payable Amount
                    </p>
                    {breakup.discountAmount > 0 ? (
                      <p className="text-xs text-emerald-700 font-medium mt-0.5">
                        Promo {promoCode.toUpperCase()} saved ₹{breakup.discountAmount.toLocaleString("en-IN")}
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {autoRenew && !isCreditMode ? "Per month · cancel anytime" : "One-time · 30 days access"}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    {breakup.discountAmount > 0 && (
                      <p className="text-xs text-slate-400 line-through tabular-nums">
                        ₹{breakup.originalPrice.toLocaleString("en-IN")}
                      </p>
                    )}
                    <p className="text-2xl sm:text-3xl font-extrabold text-sky-700 leading-none tabular-nums">
                      ₹{breakup.total.toLocaleString("en-IN")}
                    </p>
                  </div>
                </div>
              </div>

              {/* Payment Action */}
              <Button
                onClick={pay}
                disabled={loading}
                className="w-full h-12 rounded-xl font-bold text-sm bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-700 hover:to-blue-800 text-white shadow-lg shadow-sky-200 transition-all duration-200"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Initialising…
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 mr-2" />
                    Pay ₹{breakup.total.toLocaleString("en-IN")}
                    {autoRenew && !isCreditMode ? " / mo" : ""}
                  </>
                )}
              </Button>

              <div className="flex items-center justify-center gap-2 flex-wrap pt-0.5">
                <Lock className="h-3.5 w-3.5 text-green-500 shrink-0" />
                <span className="text-[11px] text-slate-400 font-medium">
                  UPI · Cards · Netbanking · 256-bit SSL · Razorpay
                </span>
                <Shield className="h-3.5 w-3.5 text-green-500 shrink-0" />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
