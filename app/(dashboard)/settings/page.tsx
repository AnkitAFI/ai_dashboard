"use client";

import { useState, useEffect } from "react";
import { API_BASE_URL } from "@/lib/config";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { LOCATIONS } from "@/lib/locations";
import {
  Shield,
  ShieldAlert,
  CheckCircle2,
  Key,
  User,
  Lock,
  IndianRupee,
  Crown,
  Smartphone,
  Download,
  Trash2,
  LogOut,
  Loader2,
  Settings as SettingsIcon,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { QRCodeSVG } from "qrcode.react";
import { sanitizeApiError } from "@/lib/sanitize-error";
import { useTranslation } from "react-i18next";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

type SettingsTab = "profile" | "security" | "privacy";

export default function Settings() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { user, refreshUser, isLoading: authLoading } = useAuth();

  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");

  const [profileData, setProfileData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    businessName: "",
    location: "",
    mobileNumber: "",
  });

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // --- Mobile number change OTP flow ---
  const [mobileChangeMode, setMobileChangeMode] = useState<"view" | "edit" | "otp">("view");
  const [newMobileInput, setNewMobileInput] = useState("");
  const [mobileOtpCode, setMobileOtpCode] = useState("");
  const [isSendingMobileOtp, setIsSendingMobileOtp] = useState(false);
  const [isVerifyingMobileOtp, setIsVerifyingMobileOtp] = useState(false);
  const [mobileOtpCooldown, setMobileOtpCooldown] = useState(0);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [sessions, setSessions] = useState<any[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);

  // --- DPDP Compliance State ---
  const [consents, setConsents] = useState<any[]>([]);
  const [consentsLoading, setConsentsLoading] = useState(true);
  const [isDownloading, setIsDownloading] = useState(false);

  // --- Listing Wallet Spend Summary ---
  const [listingTotalSpentInr, setListingTotalSpentInr] = useState<number>(0);

  // --- MFA State ---
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [mfaSetupStep, setMfaSetupStep] = useState<"idle" | "scan_qr" | "enter_code" | "backup_codes">("idle");
  const [qrUri, setQrUri] = useState("");
  const [mfaSecret, setMfaSecret] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [isDisablingMfa, setIsDisablingMfa] = useState(false);
  const [disablePassword, setDisablePassword] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [mfaLoading, setMfaLoading] = useState(true);

  const checkMfaStatus = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/mfa/status`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setMfaEnabled(data.mfa_enabled);
      }
    } catch (e) {
      console.error("Failed to check MFA status", e);
    } finally {
      setMfaLoading(false);
    }
  };

  const handleStartMfaSetup = async () => {
    setMfaLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/mfa/setup`, { method: "POST", credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setQrUri(data.provisioning_uri);
        setMfaSecret(data.secret);
        setMfaSetupStep("scan_qr");
      } else {
        toast({ title: "Error", description: "Failed to initialize MFA setup", variant: "destructive" });
      }
    } catch {
      toast({ title: "Error", description: "Failed to initialize MFA setup", variant: "destructive" });
    } finally {
      setMfaLoading(false);
    }
  };

  const handleVerifyMfaSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verificationCode.length !== 6) return;
    setMfaLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/mfa/verify-setup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ secret: mfaSecret, code: verificationCode }),
      });
      if (res.ok) {
        const data = await res.json();
        setBackupCodes(data.backup_codes);
        setMfaEnabled(true);
        setMfaSetupStep("backup_codes");
        toast({ title: "Success", description: "Two-Factor Authentication is now enabled." });
      } else {
        const err = await res.json();
        toast({ title: "Invalid Code", description: err.detail || "The code was incorrect.", variant: "destructive" });
      }
    } catch {
      toast({ title: "Error", description: "An error occurred.", variant: "destructive" });
    } finally {
      setMfaLoading(false);
    }
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/mfa/disable`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ password: disablePassword, code: disableCode }),
      });
      if (res.ok) {
        setMfaEnabled(false);
        setIsDisablingMfa(false);
        setDisablePassword("");
        setDisableCode("");
        toast({ title: "MFA Disabled", description: "Two-Factor Authentication has been removed." });
      } else {
        const err = await res.json();
        toast({ title: "Error", description: err.detail || "Failed to disable MFA.", variant: "destructive" });
      }
    } catch {
      toast({ title: "Error", description: "An error occurred.", variant: "destructive" });
    } finally {
      setMfaLoading(false);
    }
  };

  useEffect(() => {
    if (user && !authLoading) {
      checkMfaStatus();
    }
  }, [user, authLoading]);

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== "DELETE" || !user?.id) return;

    setIsDeleting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/users/${user.id}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(sanitizeApiError(errorData.detail, "Failed to delete account"));
      }

      toast({
        title: "Account deactivated",
        description: "Your account has been deactivated. Your personal data will be permanently deleted within 30 days per our retention policy.",
      });

      window.location.href = "/signup";
    } catch (error: any) {
      console.error("Error deleting account:", error);
      toast({
        title: "Deletion failed",
        description: sanitizeApiError(error.message, "Could not delete your account. Please try again."),
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
      setIsDeleteDialogOpen(false);
      setDeleteConfirmText("");
    }
  };

  useEffect(() => {
    if (user) {
      setProfileData({
        firstName: user.firstName || "",
        lastName: user.lastName || "",
        email: user.email || "",
        businessName: user.businessName || "",
        location: user.location || "",
        mobileNumber: user.mobileNumber || "",
      });
    }
  }, [user]);

  const fetchSessions = async () => {
    if (!user?.id) return;
    try {
      const response = await fetch(`${API_BASE_URL}/users/${user.id}/sessions`, {
        credentials: "include",
      });
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setSessions(data.sessions || []);
        }
      }
    } catch (error) {
      console.error("Error fetching sessions:", error);
    } finally {
      setSessionsLoading(false);
    }
  };

  const fetchConsents = async () => {
    if (!user?.id) return;
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/users/me/consents`, {
        credentials: "include",
      });
      if (response.ok) {
        const data = await response.json();
        setConsents(data);
      }
    } catch (error) {
      console.error("Error fetching consents:", error);
    } finally {
      setConsentsLoading(false);
    }
  };

  const handleToggleConsent = async (consentType: string, newStatus: boolean) => {
    try {
      setConsents((prev) =>
        prev.map((c) => (c.consent_type === consentType ? { ...c, status: newStatus } : c))
      );

      const response = await fetch(`${API_BASE_URL}/api/v1/users/me/consents`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consents: [{ consent_type: consentType, status: newStatus }],
        }),
      });

      if (!response.ok) throw new Error("Failed to update consent");

      toast({
        title: "Preferences Updated",
        description: "Your privacy preferences have been saved.",
      });
    } catch (error) {
      console.error("Error updating consent:", error);
      toast({
        title: "Update Failed",
        description: "Could not save your preferences. Please try again.",
        variant: "destructive",
      });
      fetchConsents();
    }
  };

  const handleDownloadData = async () => {
    if (!user?.id) return;
    setIsDownloading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/data/export`, {
        credentials: "include",
      });

      if (!response.ok) {
        const errText = await response.text();
        console.error("Export data failed on backend:", errText);
        throw new Error(`Failed to export data: ${errText}`);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `my_data_export_${new Date().toISOString().split("T")[0]}.json`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      toast({
        title: "Export Successful",
        description: "Your data has been downloaded securely.",
      });
    } catch (error) {
      console.error("Error downloading data:", error);
      toast({
        title: "Export Failed",
        description: "Could not export your data. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const handleRevokeSession = async (token: string) => {
    if (!user?.id) return;
    try {
      const response = await fetch(`${API_BASE_URL}/users/${user.id}/sessions/${token}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(sanitizeApiError(errorData.detail, "Failed to revoke session"));
      }
      toast({
        title: "Session revoked",
        description: "The device has been successfully logged out.",
      });
      fetchSessions();
    } catch (error: any) {
      console.error("Error revoking session:", error);
      toast({
        title: "Revocation failed",
        description: sanitizeApiError(error.message, "Could not log out the device."),
        variant: "destructive",
      });
    }
  };

  const fetchListingSpend = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/listing-services/wallet`, {
        credentials: "include",
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setListingTotalSpentInr(Number(data.total_spent_inr || 0));
      }
    } catch {
      // Silent fallback
    }
  };

  useEffect(() => {
    if (user?.id) {
      fetchSessions();
      fetchConsents();
      fetchListingSpend();
    }
  }, [user]);

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user?.id) {
      toast({ title: "Authentication required", description: "Please login again to update your profile", variant: "destructive" });
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch(`${API_BASE_URL}/users/${user.id}`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          first_name: profileData.firstName,
          last_name: profileData.lastName,
          business_name: profileData.businessName,
          location: profileData.location,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(sanitizeApiError(errorData.detail, "Failed to update profile"));
      }

      await refreshUser();
      toast({ title: "Settings saved successfully!", description: "Your profile has been updated." });
    } catch {
      toast({ title: "Couldn't save changes", description: "Please try again — previous settings are intact.", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendMobileOtp = async () => {
    const mobile = newMobileInput.replace(/\s+/g, "");
    const mobileRegex = /^[6-9]\d{9}$/;
    if (!mobileRegex.test(mobile)) {
      toast({ title: "Invalid number", description: "Enter a valid 10-digit Indian mobile number.", variant: "destructive" });
      return;
    }
    if (mobile === (profileData.mobileNumber || "").replace(/\s+/g, "")) {
      toast({ title: "Same number", description: "This is already your current mobile number. Enter a different one.", variant: "destructive" });
      return;
    }
    setIsSendingMobileOtp(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/mobile/send-otp`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile_number: mobile }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(sanitizeApiError(err.detail, "Failed to send OTP"));
      }
      setMobileChangeMode("otp");
      setMobileOtpCode("");
      setMobileOtpCooldown(60);
      const interval = setInterval(() => {
        setMobileOtpCooldown((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      toast({ title: "OTP Sent", description: `A 6-digit code was sent to +91 ${mobile}` });
    } catch (error: any) {
      toast({ title: "Failed to send OTP", description: error.message, variant: "destructive" });
    } finally {
      setIsSendingMobileOtp(false);
    }
  };

  const handleVerifyMobileOtp = async () => {
    if (mobileOtpCode.length !== 6) return;
    setIsVerifyingMobileOtp(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/mobile/verify-otp`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile_number: newMobileInput.replace(/\s+/g, ""), otp: mobileOtpCode }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(sanitizeApiError(err.detail, "OTP verification failed"));
      }
      await refreshUser();
      setMobileChangeMode("view");
      setNewMobileInput("");
      setMobileOtpCode("");
      toast({ title: "Number Updated!", description: "Your mobile number has been verified and saved." });
    } catch (error: any) {
      toast({ title: "Verification Failed", description: error.message, variant: "destructive" });
    } finally {
      setIsVerifyingMobileOtp(false);
    }
  };

  const handleInputChange = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setProfileData((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleLocationChange = (value: string) => {
    setProfileData((prev) => ({ ...prev, location: value }));
  };

  const handleResetSettings = () => {
    if (user) {
      setProfileData({
        firstName: user.firstName || "",
        lastName: user.lastName || "",
        email: user.email || "",
        businessName: user.businessName || "",
        location: user.location || "",
        mobileNumber: user.mobileNumber || "",
      });
    }
    toast({ title: "Settings reset", description: "Profile fields have been reset." });
  };

  if (authLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mx-auto mb-3" />
          <p className="text-sm text-slate-500">{t("settings.loadingSettings", "Loading your settings...")}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-4 shadow-xs">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {t("settings.authRequired", "Authentication Required")}
          </h2>
          <p className="text-sm text-slate-500">
            {t("settings.loginToAccess", "Please login to access settings")}
          </p>
          <Button onClick={() => (window.location.href = "/login")} className="w-full rounded-full bg-indigo-600 hover:bg-indigo-700 text-white">
            {t("settings.goToLogin", "Go to Login")}
          </Button>
        </div>
      </div>
    );
  }

  const planLabel = user.subscriptionTier
    ? `${user.subscriptionTier.charAt(0).toUpperCase() + user.subscriptionTier.slice(1)} Plan`
    : "Free Plan";

  const tabs: { id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "profile", label: "Profile & Account", icon: User },
    { id: "security", label: "Security & Sessions", icon: Lock },
    { id: "privacy", label: "Privacy & Data", icon: Shield },
  ];

  return (
    <div className="w-full max-w-full space-y-5">
      {/* Minimalist Top Header Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:px-6 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-100 dark:border-indigo-900/60 flex items-center justify-center shrink-0">
            <SettingsIcon className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              {t("settings.title", "Profile Settings")}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {t("settings.updatePersonal", "Manage your personal details, preferences, security, and privacy")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 xl:border-l xl:border-slate-100 dark:xl:border-slate-800 xl:pl-6 shrink-0">
          <div className="px-4 py-2.5 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/25 border border-indigo-100/80 dark:border-indigo-900/50 flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-white dark:bg-slate-900 shadow-2xs flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Crown className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block leading-none mb-1">
                {t("settings.subscription", "Plan")}
              </span>
              <span className="text-sm font-black text-slate-900 dark:text-white leading-none capitalize">
                {planLabel}
              </span>
            </div>
          </div>

          <div className="px-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-white dark:bg-slate-900 shadow-2xs flex items-center justify-center text-slate-600 dark:text-slate-300">
              <IndianRupee className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block leading-none mb-1">
                Listing Wallet Total Spent
              </span>
              <span className="text-sm font-black text-slate-900 dark:text-white leading-none">
                ₹{listingTotalSpentInr.toLocaleString("en-IN")}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Pill Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-2 shadow-xs">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                isActive
                  ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/20"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PROFILE & ACCOUNT */}
      {activeTab === "profile" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Profile Form */}
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Personal & Business Details</h2>
                <p className="text-xs text-slate-500 mt-0.5">Keep your profile and contact details up to date</p>
              </div>
              <Badge variant="secondary" className="rounded-full text-[11px] font-semibold">
                {t("settings.sessionAuth", "Verified Session")}
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="firstName" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t("settings.firstName", "First Name")}
                </Label>
                <Input
                  id="firstName"
                  value={profileData.firstName}
                  onChange={handleInputChange("firstName")}
                  className="h-10 rounded-xl bg-slate-50/70 dark:bg-slate-800/60"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lastName" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t("settings.lastName", "Last Name")}
                </Label>
                <Input
                  id="lastName"
                  value={profileData.lastName}
                  onChange={handleInputChange("lastName")}
                  className="h-10 rounded-xl bg-slate-50/70 dark:bg-slate-800/60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t("settings.email", "Email")}
                </Label>
                <Input
                  id="email"
                  type="email"
                  value={profileData.email}
                  disabled
                  className="h-10 rounded-xl bg-slate-100 dark:bg-slate-800/90 text-slate-500"
                />
                <p className="text-[11px] text-slate-400">
                  {t("settings.emailNote", "Email cannot be changed directly for security.")}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="businessName" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t("settings.businessName", "Business Name")}
                </Label>
                <Input
                  id="businessName"
                  value={profileData.businessName}
                  onChange={handleInputChange("businessName")}
                  placeholder="Optional"
                  className="h-10 rounded-xl bg-slate-50/70 dark:bg-slate-800/60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t("settings.primaryLocation", "Primary Location")}
                </Label>
                <Select value={profileData.location} onValueChange={handleLocationChange}>
                  <SelectTrigger className="w-full h-10 rounded-xl bg-slate-50/70 dark:bg-slate-800/60">
                    <SelectValue placeholder="Select state or city" />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {LOCATIONS.map((loc) => (
                      <SelectItem key={loc.value} value={loc.value}>
                        {loc.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Mobile Number — OTP-verified flow */}
              <div className="space-y-1.5">
                <Label htmlFor="mobileNumber" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t("settings.mobileNumber", "Mobile Number")}
                </Label>

                {mobileChangeMode === "view" && (
                  <div className="flex gap-2 items-center">
                    <div className="flex items-center h-10 flex-1 rounded-xl border border-input bg-slate-100 dark:bg-slate-800/90 overflow-hidden">
                      <span className="px-3 text-xs font-bold text-slate-500 border-r border-input h-full flex items-center">+91</span>
                      <input
                        id="mobileNumber"
                        type="tel"
                        value={profileData.mobileNumber || ""}
                        disabled
                        className="w-full h-full px-3 text-sm bg-transparent text-slate-500 focus:outline-none"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-10 rounded-xl px-3.5 text-xs font-semibold"
                      onClick={() => {
                        setNewMobileInput("");
                        setMobileChangeMode("edit");
                      }}
                    >
                      Change
                    </Button>
                  </div>
                )}

                {mobileChangeMode === "edit" && (
                  <div className="space-y-2">
                    <div className="flex items-center h-10 rounded-xl border border-input bg-slate-50/70 dark:bg-slate-800/60 overflow-hidden">
                      <span className="px-3 text-xs font-bold text-slate-500 border-r border-input h-full flex items-center">+91</span>
                      <input
                        type="tel"
                        value={newMobileInput}
                        onChange={(e) => setNewMobileInput(e.target.value.replace(/\D/g, "").slice(0, 10))}
                        placeholder="New 10-digit number"
                        maxLength={10}
                        autoFocus
                        className="w-full h-full px-3 text-sm bg-transparent focus:outline-none"
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white"
                        onClick={handleSendMobileOtp}
                        disabled={isSendingMobileOtp || newMobileInput.length < 10}
                      >
                        {isSendingMobileOtp ? "Sending..." : "Send OTP"}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setMobileChangeMode("view");
                          setNewMobileInput("");
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}

                {mobileChangeMode === "otp" && (
                  <div className="space-y-2.5">
                    <p className="text-xs text-slate-500">
                      Enter the 6-digit OTP sent to <span className="font-semibold text-slate-900 dark:text-white">+91 {newMobileInput}</span>
                    </p>
                    <InputOTP maxLength={6} value={mobileOtpCode} onChange={setMobileOtpCode}>
                      <InputOTPGroup>
                        <InputOTPSlot index={0} />
                        <InputOTPSlot index={1} />
                        <InputOTPSlot index={2} />
                        <InputOTPSlot index={3} />
                        <InputOTPSlot index={4} />
                        <InputOTPSlot index={5} />
                      </InputOTPGroup>
                    </InputOTP>
                    <div className="flex gap-2 flex-wrap">
                      <Button
                        type="button"
                        size="sm"
                        className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white"
                        onClick={handleVerifyMobileOtp}
                        disabled={isVerifyingMobileOtp || mobileOtpCode.length !== 6}
                      >
                        {isVerifyingMobileOtp ? "Verifying..." : "Verify & Save"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleSendMobileOtp}
                        disabled={isSendingMobileOtp || mobileOtpCooldown > 0}
                      >
                        {mobileOtpCooldown > 0 ? `Resend in ${mobileOtpCooldown}s` : "Resend OTP"}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setMobileChangeMode("view");
                          setNewMobileInput("");
                          setMobileOtpCode("");
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button
                onClick={handleProfileSubmit}
                disabled={isSaving}
                className="rounded-full px-6 bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-sm shadow-indigo-600/20"
              >
                {isSaving ? t("settings.saving", "Saving...") : t("settings.saveChanges", "Save Changes")}
              </Button>
              <Button type="button" variant="ghost" onClick={handleResetSettings} className="rounded-full text-slate-500">
                {t("settings.resetDefaults", "Reset")}
              </Button>
            </div>
          </div>

          {/* Right: Clean Account Summary */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {t("settings.accountInfo", "Account Overview")}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {t("settings.accountInfoDesc", "Your membership and wallet summary")}
              </p>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800/70">
                <span className="text-slate-500">{t("settings.accountId", "Account ID")}</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">#{user.id}</span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800/70">
                <span className="text-slate-500">{t("settings.mobile", "Mobile")}</span>
                <span className="font-medium text-slate-900 dark:text-white">+91 {user.mobileNumber || "—"}</span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800/70">
                <span className="text-slate-500">{t("settings.subscription", "Subscription")}</span>
                <Badge className="rounded-full bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800">
                  {planLabel}
                </Badge>
              </div>
              {user.subscriptionTier !== "free" && user.subscriptionExpiresAt && (
                <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800/70">
                  <span className="text-slate-500">{t("settings.planExpires", "Plan Expires On")}</span>
                  <span className="font-medium text-slate-900 dark:text-white">
                    {new Date(user.subscriptionExpiresAt).toLocaleDateString(undefined, {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                </div>
              )}
              {user.createdAt && (
                <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800/70">
                  <span className="text-slate-500">{t("settings.memberSince", "Member Since")}</span>
                  <span className="font-medium text-slate-900 dark:text-white">
                    {new Date(user.createdAt).toLocaleDateString()}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-center pt-1">
                <span className="text-slate-500">Listing Wallet Total Spent</span>
                <span className="font-extrabold text-slate-900 dark:text-white">
                  ₹{listingTotalSpentInr.toLocaleString("en-IN")}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SECURITY & SESSIONS */}
      {activeTab === "security" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Two-Factor Authentication */}
          <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  {mfaEnabled ? <Shield className="h-4 w-4 text-emerald-500" /> : <ShieldAlert className="h-4 w-4 text-amber-500" />}
                  {t("settings.twoFactorAuth", "Two-Factor Authentication (2FA)")}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t("settings.twoFactorAuthDesc", "Add an extra layer of security requiring a code from your authenticator app.")}
                </p>
              </div>
            </div>

            {mfaEnabled && !isDisablingMfa && (
              <div className="space-y-4">
                <Alert className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20 rounded-xl py-2.5">
                  <CheckCircle2 className="h-4 w-4" />
                  <AlertTitle className="text-sm font-bold">{t("settings.mfaEnabled", "2FA is Enabled")}</AlertTitle>
                </Alert>
                <Button variant="destructive" size="sm" className="rounded-full px-5" onClick={() => setIsDisablingMfa(true)}>
                  {t("settings.disable2FA", "Disable 2FA")}
                </Button>
              </div>
            )}

            {mfaEnabled && isDisablingMfa && (
              <form onSubmit={handleDisableMfa} className="space-y-4 border border-slate-200 dark:border-slate-800 p-4 rounded-xl bg-slate-50/60 dark:bg-slate-950/30">
                <h3 className="text-sm font-bold">{t("settings.disable2FATitle", "Disable Two-Factor Authentication")}</h3>
                <div className="space-y-2.5 max-w-sm">
                  <Input
                    type="password"
                    placeholder={t("settings.currentPassword", "Current Password")}
                    value={disablePassword}
                    onChange={(e) => setDisablePassword(e.target.value)}
                    required
                    className="h-9 rounded-xl"
                  />
                  <Input
                    type="text"
                    placeholder={t("settings.authCode", "6-Digit Authenticator Code")}
                    value={disableCode}
                    onChange={(e) => setDisableCode(e.target.value)}
                    required
                    maxLength={6}
                    className="h-9 rounded-xl"
                  />
                </div>
                <div className="flex gap-2">
                  <Button variant="destructive" size="sm" type="submit" disabled={mfaLoading} className="rounded-full px-4">
                    {mfaLoading ? t("settings.disabling", "Disabling...") : t("settings.confirmDisable", "Confirm Disable")}
                  </Button>
                  <Button variant="outline" size="sm" type="button" onClick={() => setIsDisablingMfa(false)} className="rounded-full">
                    {t("settings.cancel", "Cancel")}
                  </Button>
                </div>
              </form>
            )}

            {!mfaEnabled && mfaSetupStep === "idle" && (
              <Button
                size="sm"
                onClick={handleStartMfaSetup}
                disabled={mfaLoading}
                className="rounded-full px-5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
              >
                {mfaLoading ? t("settings.settingUp", "Setting up...") : t("settings.setup2FA", "Set up Two-Factor Authentication")}
              </Button>
            )}

            {!mfaEnabled && mfaSetupStep === "scan_qr" && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row gap-5 items-start">
                  <div className="p-3 bg-white rounded-xl shadow-xs border border-slate-200">
                    {qrUri && <QRCodeSVG value={qrUri} size={140} />}
                  </div>
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-bold">{t("settings.scanQrTitle", "1. Scan the QR Code")}</h3>
                    <p className="text-xs text-slate-500">
                      {t("settings.scanQrDesc", "Open your authenticator app (like Google Authenticator) and scan this QR code.")}
                    </p>
                    <div className="flex gap-2 pt-2">
                      <Button size="sm" onClick={() => setMfaSetupStep("enter_code")} className="rounded-full bg-indigo-600 hover:bg-indigo-700 text-white">
                        {t("settings.nextScanDone", "Next: Enter Code")}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setMfaSetupStep("idle")} className="rounded-full">
                        {t("settings.cancel", "Cancel")}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {!mfaEnabled && mfaSetupStep === "enter_code" && (
              <div className="space-y-4 border border-slate-200 dark:border-slate-800 p-4 rounded-xl bg-slate-50/50 dark:bg-slate-950/30">
                <h3 className="text-sm font-bold">{t("settings.enterCodeTitle", "2. Enter the Code")}</h3>
                <p className="text-xs text-slate-500">
                  {t("settings.enterCodeDesc", "Enter the 6-digit code from your authenticator app to verify setup.")}
                </p>
                <form onSubmit={handleVerifyMfaSetup} className="space-y-4">
                  <InputOTP maxLength={6} value={verificationCode} onChange={setVerificationCode} autoFocus>
                    <InputOTPGroup>
                      <InputOTPSlot index={0} />
                      <InputOTPSlot index={1} />
                      <InputOTPSlot index={2} />
                      <InputOTPSlot index={3} />
                      <InputOTPSlot index={4} />
                      <InputOTPSlot index={5} />
                    </InputOTPGroup>
                  </InputOTP>
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={mfaLoading || verificationCode.length !== 6} className="rounded-full bg-indigo-600 hover:bg-indigo-700 text-white">
                      {mfaLoading ? t("settings.verifying", "Verifying...") : t("settings.verifyEnable", "Verify & Enable")}
                    </Button>
                    <Button variant="outline" size="sm" type="button" onClick={() => setMfaSetupStep("scan_qr")} className="rounded-full">
                      {t("settings.back", "Back")}
                    </Button>
                  </div>
                </form>
              </div>
            )}

            {mfaSetupStep === "backup_codes" && (
              <div className="space-y-4">
                <Alert className="border-amber-500/40 bg-amber-500/10 rounded-xl py-2.5">
                  <Key className="h-4 w-4 text-amber-600" />
                  <AlertTitle className="text-amber-800 dark:text-amber-300 text-sm font-bold">{t("settings.backupCodesTitle", "Save Your Backup Codes")}</AlertTitle>
                  <AlertDescription className="text-amber-700 dark:text-amber-400 text-xs">
                    {t("settings.backupCodesDesc", "They will only be shown once. Keep them safe!")}
                  </AlertDescription>
                </Alert>
                <div className="grid grid-cols-2 gap-2 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border font-mono text-xs tracking-wider">
                  {backupCodes.map((code, i) => (
                    <div key={i} className="bg-white dark:bg-slate-900 p-2 text-center rounded-lg border border-slate-200 dark:border-slate-700">
                      {code}
                    </div>
                  ))}
                </div>
                <Button size="sm" onClick={() => setMfaSetupStep("idle")} className="rounded-full bg-indigo-600 hover:bg-indigo-700 text-white">
                  {t("settings.savedBackupCodes", "I have saved my backup codes")}
                </Button>
              </div>
            )}
          </div>

          {/* Active Sessions */}
          <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-indigo-600" />
                {t("settings.activeSessions", "Active Sessions")}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {t("settings.activeSessionsDesc", "Devices currently logged into your account.")}
              </p>
            </div>

            {sessionsLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
              </div>
            ) : sessions.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-4">No active sessions found.</p>
            ) : (
              <div className="space-y-2.5">
                {sessions.map((session) => (
                  <div
                    key={session.session_token}
                    className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">{session.device}</span>
                        {session.is_current && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                            Current
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 flex flex-wrap gap-x-2">
                        <span>{session.location}</span>
                        {session.created_at && (
                          <>
                            <span>•</span>
                            <span>{new Date(session.created_at).toLocaleString()}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {!session.is_current && (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="outline" size="sm" className="rounded-full text-xs text-destructive hover:bg-destructive/10 border-destructive/20 shrink-0">
                            <LogOut className="w-3.5 h-3.5 mr-1" /> Log out
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Log out of device?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This device will be immediately logged out of your account. Any unsaved progress on that device will be lost.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => handleRevokeSession(session.session_token)}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              Log Out Device
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: PRIVACY & DATA */}
      {activeTab === "privacy" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Privacy & Consents */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                {t("settings.privacyConsents", "Privacy & Consents")}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {t("settings.privacyConsentsDesc", "Manage your legal agreements and privacy preferences.")}
              </p>
            </div>

            {consentsLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
              </div>
            ) : consents.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-4">No consent records found.</p>
            ) : (
              <div className="space-y-2.5">
                {consents
                  .filter((c) => ["terms_of_service", "privacy_policy", "data_processing", "marketing_emails"].includes(c.consent_type))
                  .map((consent, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30"
                    >
                      <div>
                        <Label className="capitalize text-sm font-semibold text-slate-900 dark:text-white">
                          {consent.consent_type.replace(/_/g, " ")}
                        </Label>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Recorded on: {consent.created_at ? new Date(consent.created_at).toLocaleDateString() : "Unknown"}
                        </p>
                      </div>
                      <Switch
                        checked={consent.status}
                        onCheckedChange={(checked) => handleToggleConsent(consent.consent_type, checked)}
                        disabled={
                          consent.consent_type === "terms_of_service" ||
                          consent.consent_type === "privacy_policy" ||
                          consent.consent_type === "data_processing"
                        }
                      />
                    </div>
                  ))}
              </div>
            )}
          </div>

          {/* Data Export & Account Deletion */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-3">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                {t("settings.downloadData", "Download My Data")}
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                {t("settings.downloadDataDesc", "Export a copy of all your personal data in JSON format.")}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadData}
                disabled={isDownloading}
                className="rounded-full px-4 font-semibold"
              >
                <Download className="w-3.5 h-3.5 mr-1.5" />
                {isDownloading ? t("settings.downloading", "Downloading...") : t("settings.exportData", "Export Data")}
              </Button>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-5 sm:p-6 shadow-xs space-y-3">
              <h2 className="text-base font-extrabold text-destructive">
                {t("settings.deleteAccount", "Delete Account")}
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                {t("settings.deleteAccountDesc", "Permanently delete your account and all associated data.")}
              </p>
              <AlertDialog
                open={isDeleteDialogOpen}
                onOpenChange={(open) => {
                  setIsDeleteDialogOpen(open);
                  if (!open) setDeleteConfirmText("");
                }}
              >
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" size="sm" type="button" className="rounded-full px-4 font-semibold">
                    <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                    Delete Account
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle className="text-destructive">Are you absolutely sure?</AlertDialogTitle>
                    <AlertDialogDescription className="space-y-3">
                      <span>
                        This will immediately deactivate your account and cancel all active subscriptions. Your personal data will be permanently and irreversibly deleted from our servers within 30 days, in accordance with our DPDP data retention policy.
                      </span>
                      <span className="block font-medium text-foreground mt-2">
                        Please type <span className="font-mono bg-muted px-1.5 py-0.5 rounded border border-destructive/20 text-destructive font-bold">DELETE</span> to confirm:
                      </span>
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <div className="my-4">
                    <Input
                      placeholder="Type DELETE"
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      className="border-destructive/30 focus-visible:ring-destructive"
                    />
                  </div>
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
                    <Button
                      variant="destructive"
                      disabled={deleteConfirmText !== "DELETE" || isDeleting}
                      onClick={handleDeleteAccount}
                    >
                      {isDeleting ? "Deleting..." : "Permanently Delete"}
                    </Button>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
