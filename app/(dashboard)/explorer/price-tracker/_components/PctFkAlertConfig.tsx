// app/(dashboard)/explorer/price-tracker/_components/PctFkAlertConfig.tsx
"use client";

import React, { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/hooks/use-toast";
import { pctFkApi, sanitizeUserText } from "./pct-fk-api";
import { Bell, Mail, Check, Loader2, AlertCircle } from "lucide-react";

interface PctFkAlertConfigProps {
  trackerId: number;
  initialAlertEnabled: boolean;
  initialThreshold: number;
  initialEmails: string[];
  onSaved: () => void;
}

export function PctFkAlertConfig({
  trackerId,
  initialAlertEnabled,
  initialThreshold,
  initialEmails,
  onSaved,
}: PctFkAlertConfigProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [alertEnabled, setAlertEnabled] = useState(initialAlertEnabled);
  const [threshold, setThreshold] = useState(initialThreshold || 5.0);
  const [email, setEmail] = useState<string>(
    initialEmails.length > 0 ? initialEmails[0] : (user?.email || "")
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    setAlertEnabled(initialAlertEnabled);
    setThreshold(initialThreshold || 5.0);
    setEmail(initialEmails.length > 0 ? initialEmails[0] : (user?.email || ""));
    setError(null);
    setSuccess(false);
  }, [trackerId, initialAlertEnabled, initialThreshold, initialEmails, user?.email]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(false);

    const trimmed = email.trim();
    const validEmails = trimmed && trimmed.includes("@") ? [trimmed] : (user?.email ? [user.email] : []);

    try {
      await pctFkApi.updateAlert(trackerId, {
        alert_enabled: alertEnabled,
        alert_threshold: Number(threshold),
        alert_emails: validEmails,
      });

      setSuccess(true);
      toast({
        title: "Alert Settings Saved",
        description: `We will email you when Flipkart competitor prices drop ${threshold}% lower than yours.`,
      });
      setTimeout(() => setSuccess(false), 3000);
      onSaved();
    } catch (err: any) {
      setError(
        sanitizeUserText(
          err?.message,
          "Unable to save alert preferences right now. Please try again."
        )
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-5 w-full min-w-0 max-w-full">
      <div className="flex items-center justify-between gap-3 p-3.5 sm:p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 w-full min-w-0">
        <div className="min-w-0 flex-1">
          <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Bell className="w-4 h-4 text-blue-600 shrink-0" />
            <span>Send Price Drop Email Alerts</span>
          </h4>
          <p className="text-xs text-slate-500 mt-0.5 break-words">
            Get an email notification as soon as any tracked competitor lowers their price below your threshold
          </p>
        </div>
        <label className="relative inline-flex items-center cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={alertEnabled}
            onChange={(e) => setAlertEnabled(e.target.checked)}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
        </label>
      </div>

      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex justify-between items-center mb-2">
          <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Alert Trigger (% Price Difference)
          </label>
          <span className="text-sm font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 px-2 py-0.5 rounded">
            {threshold}% cheaper than your price
          </span>
        </div>
        <input
          type="range"
          min="1"
          max="50"
          step="0.5"
          value={threshold}
          onChange={(e) => setThreshold(parseFloat(e.target.value))}
          disabled={!alertEnabled}
          className="w-full accent-blue-600 cursor-pointer disabled:opacity-40"
        />
        <p className="text-[11px] text-slate-500 mt-1">
          For example: If your product is ₹1,000, we&apos;ll email you if any competitor drops to ₹
          {(1000 * (1 - threshold / 100)).toFixed(0)} or below.
        </p>
      </div>

      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 mb-2">
          <Mail className="w-3.5 h-3.5 text-slate-500" />
          <span>Alert Recipient Email Address</span>
        </label>

        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="your-name@company.com"
          className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
        />
        <p className="text-[11px] text-slate-500 mt-2">
          Your email address is kept private and will only be used to notify you of competitor price drops.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>Alert settings saved successfully!</span>
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold shadow-md transition-all"
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Saving...</span>
            </>
          ) : (
            <span>Save Alert Settings</span>
          )}
        </button>
      </div>
    </form>
  );
}
