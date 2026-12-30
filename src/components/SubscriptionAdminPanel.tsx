import {useCallback, useEffect, useState} from 'react';
import type {User} from 'firebase/auth';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpCircle,
  Ban,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  ClipboardList,
  Copy,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  ExternalLink,
  FlaskConical,
  Keyboard,
  KeyRound,
  Landmark,
  Laptop,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  MessageCircle,
  Monitor,
  Package,
  Plus,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Smartphone,
  Timer,
  Trash2,
  TrendingUp,
  Users,
  XCircle,
} from 'lucide-react';
import type {Language} from '../types';
import {AdminBrandLogo} from './AdminBrandLogo';
import {
  adminApproveRequest,
  adminApproveWithDuration,
  adminCreateBulkLicenseKeys,
  adminCreateLicenseKey,
  adminDeleteSubscription,
  adminExtendSubscription,
  adminExtendSubscriptionByDuration,
  adminForceRemoteLogout,
  adminPublishBroadcastNotice,
  adminPublishVersionUpdate,
  adminRejectRequest,
  adminRevokeLicenseKey,
  adminSetSubscriptionStatus,
  adminUpdateSubscriberPermissions,
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_SUBSCRIPTION_PACKAGES,
  fetchAdminAuditLogs,
  fetchAllLicenseKeys,
  fetchAllSubscriptionRequests,
  fetchAllSubscriptions,
  formatDurationLabel,
  formatRemainingTime,
  formatShortDate,
  getEffectiveQuotas,
  getPaymentMethodLabel,
  isBankPaymentMethod,
  isSubscriptionCurrentlyActive,
  issueExtensionAccessPass,
  normalizeDirectApkUrl,
  normalizeLicenseKeyInput,
  PLAN_DURATION_DAYS,
  recordAdminAuditLog,
  redeemLicenseKey,
  sanitizePaymentMethodId,
  sanitizePlanId,
  saveSubscriptionConfig,
  sendPaymentConfirmationEmail,
  subscribeAllLicenseKeys,
  subscribeAllSubscriptionRequests,
  subscribeAllSubscriptions,
  type AdminAuditAction,
  type AdminAuditLogRecord,
  type LicenseKeyRecord,
  type PaymentMethodConfig,
  type SubscriptionAppConfig,
  type SubscriptionPackage,
  type SubscriptionRequestRecord,
  type TrialDurationUnit,
  type UserSubscriptionRecord,
  type VerifiedExtPassInfo,
} from '../utils/subscriptionService';
import {
  BUILD_APP_VERSION,
  compareSemver,
  formatBrandTitle,
  incrementPatchVersion,
  isValidSemver,
  resolveHighestVersion,
} from '../utils/appVersion';

interface SubscriptionAdminPanelProps {
  lang: Language;
  appVersion?: string;
  isExtensionMode: boolean;
  user: User | null;
  isAdmin: boolean;
  subscription: UserSubscriptionRecord | null;
  extPassInfo: VerifiedExtPassInfo | null;
  config: SubscriptionAppConfig;
  onConfigUpdated: (next: SubscriptionAppConfig) => void;
  onRefreshStatus: () => void;
  onClearExtPass: () => void;
  onLog: (
    level: 'info' | 'success' | 'warn' | 'error' | 'payment',
    en: string,
    bn: string
  ) => void;
}

interface SubPermDraft {
  allowMultiBrowser: boolean;
  maxBrowsers: number;
  allowMultiTab: boolean;
  maxTabs: number;
}

interface DurationDraft {
  value: number;
  unit: TrialDurationUnit;
}

const TRIAL_QUICK_PRESETS: Array<{labelEn: string; labelBn: string; value: number; unit: TrialDurationUnit}> = [
  {labelEn: '30m', labelBn: '৩০ মি.', value: 30, unit: 'minutes'},
  {labelEn: '2h', labelBn: '২ ঘণ্টা', value: 2, unit: 'hours'},
  {labelEn: '12h', labelBn: '১২ ঘণ্টা', value: 12, unit: 'hours'},
  {labelEn: '24h', labelBn: '২৪ ঘণ্টা', value: 24, unit: 'hours'},
  {labelEn: '3d', labelBn: '৩ দিন', value: 3, unit: 'days'},
  {labelEn: '7d', labelBn: '৭ দিন', value: 7, unit: 'days'},
];

export function SubscriptionAdminPanel({
  lang,
  appVersion,
  isExtensionMode,
  user,
  isAdmin,
  subscription,
  extPassInfo,
  config,
  onConfigUpdated,
  onRefreshStatus,
  onClearExtPass: _onClearExtPass,
  onLog,
}: SubscriptionAdminPanelProps) {
  void _onClearExtPass;
  const currentVersion = resolveHighestVersion(BUILD_APP_VERSION, config.appVersion, appVersion);
  const nextAutoVersion = incrementPatchVersion(currentVersion);
  const [adminTab, setAdminTab] = useState<
    'overview' | 'requests' | 'subscribers' | 'keys' | 'config' | 'broadcast' | 'shortcuts'
  >('overview');
  const [requests, setRequests] = useState<SubscriptionRequestRecord[]>([]);
  const [subscribers, setSubscribers] = useState<UserSubscriptionRecord[]>([]);
  const [licenseKeys, setLicenseKeys] = useState<LicenseKeyRecord[]>([]);
  const [loadingAdmin, setLoadingAdmin] = useState(false);
  const [publishingVersion, setPublishingVersion] = useState(false);
  const [versionNoteEn, setVersionNoteEn] = useState('');
  const [versionNoteBn, setVersionNoteBn] = useState('');
  const [broadcastLevel, setBroadcastLevel] = useState<'info' | 'warning' | 'urgent'>(
    config.broadcastLevel || 'info'
  );
  const [broadcastTitleEn, setBroadcastTitleEn] = useState(config.broadcastTitleEn || '');
  const [broadcastTitleBn, setBroadcastTitleBn] = useState(config.broadcastTitleBn || '');
  const [broadcastMessageEn, setBroadcastMessageEn] = useState(config.broadcastMessageEn || '');
  const [broadcastMessageBn, setBroadcastMessageBn] = useState(config.broadcastMessageBn || '');
  const [publishingBroadcast, setPublishingBroadcast] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRecord[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [auditFilterAction, setAuditFilterAction] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [versionFilter, setVersionFilter] = useState<'all' | 'outdated' | 'latest' | 'unknown'>('all');
  const [expiryFilter, setExpiryFilter] = useState<'all' | 'expiring_7d' | 'expired'>('all');
  const [selectedSubUids, setSelectedSubUids] = useState<string[]>([]);
  const [bulkExtending, setBulkExtending] = useState(false);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());

  // Per-subscriber permission editor & custom duration extension drafts
  const [permDrafts, setPermDrafts] = useState<Record<string, SubPermDraft>>({});
  const [savingPermUid, setSavingPermUid] = useState<string | null>(null);
  const [expandedDevicesUid, setExpandedDevicesUid] = useState<string | null>(null);
  const [confirmForceLogoutUid, setConfirmForceLogoutUid] = useState<string | null>(null);
  const [forcingLogoutUid, setForcingLogoutUid] = useState<string | null>(null);
  const [reqTrialDrafts, setReqTrialDrafts] = useState<Record<string, DurationDraft>>({});
  const [subDurationDrafts, setSubDurationDrafts] = useState<Record<string, DurationDraft>>({});

  // Key generator form (supports custom packages + minutes/hours/days trial keys + Browser/Tab limits)
  const [newKeyPlan, setNewKeyPlan] = useState<string>(config.packages[0]?.id || 'monthly');
  const [newKeyDurationValue, setNewKeyDurationValue] = useState<number>(
    config.packages[0]?.durationDays || 30
  );
  const [newKeyDurationUnit, setNewKeyDurationUnit] = useState<TrialDurationUnit>('days');
  const [newKeyIsTrial, setNewKeyIsTrial] = useState<boolean>(false);
  const [newKeyMaxBrowsers, setNewKeyMaxBrowsers] = useState<number>(1);
  const [newKeyMaxTabs, setNewKeyMaxTabs] = useState<number>(1);
  const [newKeyEmail, setNewKeyEmail] = useState('');
  const [newKeyLabel, setNewKeyLabel] = useState('');
  const [newKeyQuantity, setNewKeyQuantity] = useState<number>(1);
  const [creatingKey, setCreatingKey] = useState(false);
  const [lastCreatedKey, setLastCreatedKey] = useState<string | null>(null);
  const [lastCreatedBatchKeys, setLastCreatedBatchKeys] = useState<string[]>([]);

  // Dynamic Package, Trial & Payment Config editor form
  const [draftConfig, setDraftConfig] = useState<SubscriptionAppConfig>(config);
  const [savingConfig, setSavingConfig] = useState(false);

  // Extension pass generator
  const [generatedExtPass, setGeneratedExtPass] = useState<string | null>(null);
  const [generatingPass, setGeneratingPass] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Subscriber key renewal
  const [renewKeyInput, setRenewKeyInput] = useState('');
  const [renewing, setRenewing] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
    mailtoUrl?: string;
    mailtoLabel?: string;
  } | null>(null);
  const [sendingEmailReqId, setSendingEmailReqId] = useState<string | null>(null);

  useEffect(() => {
    setDraftConfig(config);
  }, [config]);

  // Live countdown ticker so trial & expiry displays stay accurate
  useEffect(() => {
    const timer = window.setInterval(() => setNowTickMs(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const syncPermDraftsFromSubs = useCallback((subs: UserSubscriptionRecord[]) => {
    setPermDrafts((prev) => {
      const next: Record<string, SubPermDraft> = {...prev};
      for (const s of subs) {
        if (!next[s.uid]) {
          const allowMultiBrowser = Boolean(s.allowMultiBrowser) && (s.maxBrowsers || 1) > 1;
          const allowMultiTab = Boolean(s.allowMultiTab) && (s.maxTabs || 1) > 1;
          next[s.uid] = {
            allowMultiBrowser,
            maxBrowsers: allowMultiBrowser ? Math.max(2, s.maxBrowsers || 2) : 1,
            allowMultiTab,
            maxTabs: allowMultiTab ? Math.max(2, s.maxTabs || 2) : 1,
          };
        }
      }
      return next;
    });
  }, []);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin || !user || !user.emailVerified) return;
    setLoadingAdmin(true);
    try {
      const [reqs, subs, keys] = await Promise.all([
        fetchAllSubscriptionRequests(),
        fetchAllSubscriptions(),
        fetchAllLicenseKeys(),
      ]);
      setRequests(reqs);
      setSubscribers(subs);
      setLicenseKeys(keys);
      syncPermDraftsFromSubs(subs);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load subscription records.',
      });
    } finally {
      setLoadingAdmin(false);
    }
  }, [isAdmin, user, syncPermDraftsFromSubs]);

  // Real-time Firestore listeners so Admin receives new login, trial, and payment requests instantly
  useEffect(() => {
    if (!isAdmin || !user || !user.emailVerified) return;
    setLoadingAdmin(true);
    let settled = 0;
    const markSettled = () => {
      settled += 1;
      if (settled >= 3) setLoadingAdmin(false);
    };

    const handleListenerError = (label: string, err: unknown) => {
      console.error(`[SlotMasterPro Admin] ${label} listener error:`, err);
      markSettled();
      const msg = err instanceof Error ? err.message : String(err || 'Permission or network error');
      setFeedback({
        type: 'err',
        text:
          lang === 'en'
            ? `Live sync issue (${label}): ${msg}`
            : `ডাটা লোড করতে সমস্যা (${label}): ${msg}`,
      });
    };

    const unsubReqs = subscribeAllSubscriptionRequests(
      (list) => {
        setRequests(list);
        markSettled();
      },
      (err) => handleListenerError('requests', err)
    );
    const unsubSubs = subscribeAllSubscriptions(
      (list) => {
        setSubscribers(list);
        syncPermDraftsFromSubs(list);
        markSettled();
      },
      (err) => handleListenerError('subscriptions', err)
    );
    const unsubKeys = subscribeAllLicenseKeys(
      (list) => {
        setLicenseKeys(list);
        markSettled();
      },
      (err) => handleListenerError('licenseKeys', err)
    );

    const fallbackTimer = window.setTimeout(() => setLoadingAdmin(false), 3500);
    return () => {
      window.clearTimeout(fallbackTimer);
      unsubReqs();
      unsubSubs();
      unsubKeys();
    };
  }, [isAdmin, isExtensionMode, user, syncPermDraftsFromSubs]);

  const copyWithFeedback = async (value: string, id: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleGenerateExtPass = async () => {
    if (!user) return;
    setGeneratingPass(true);
    setFeedback(null);
    try {
      const nowMs = Date.now();
      const targetExpiry = isAdmin
        ? nowMs + 30 * 86_400_000
        : subscription?.expiresAtMs || nowMs + 7 * 86_400_000;
      const pass = await issueExtensionAccessPass(user, {
        role: isAdmin ? 'admin' : 'subscriber',
        planId: isAdmin ? 'lifetime' : subscription?.planId || 'monthly',
        expiresAtMs: targetExpiry,
      });
      setGeneratedExtPass(pass);
      await copyWithFeedback(pass, 'ext-pass');
      onLog(
        'success',
        'Generated and copied Chrome Extension Access Pass.',
        'Chrome Extension Access Pass তৈরি ও কপি করা হয়েছে।'
      );
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : lang === 'en'
            ? 'Could not generate extension pass.'
            : 'এক্সটেনশন পাস তৈরি করা যায়নি।',
      });
    } finally {
      setGeneratingPass(false);
    }
  };

  const getReqTrialDraft = (reqId: string): DurationDraft =>
    reqTrialDrafts[reqId] || {
      value: config.defaultAdminTrialValue || 24,
      unit: config.defaultAdminTrialUnit || 'hours',
    };

  const getSubDurationDraft = (uid: string): DurationDraft =>
    subDurationDrafts[uid] || {
      value: config.defaultAdminTrialValue || 24,
      unit: config.defaultAdminTrialUnit || 'hours',
    };

  const buildFallbackMailto = (toEmail: string, subject?: string, bodyText?: string): string => {
    const brandTitle = formatBrandTitle(currentVersion);
    const sub = encodeURIComponent(
      subject || `${brandTitle} — Payment Confirmed / পেমেন্ট কনফার্ম হয়েছে`
    );
    const body = encodeURIComponent(
      bodyText ||
        `Your payment has been received and your ${brandTitle} subscription is now active.`
    );
    return `mailto:${encodeURIComponent(toEmail)}?subject=${sub}&body=${body}`;
  };

  const logAudit = useCallback(
    async (
      action: AdminAuditAction,
      targetId: string,
      targetLabel: string,
      summary: string
    ) => {
      if (!user || !user.email) return;
      await recordAdminAuditLog({
        action,
        actorUid: user.uid,
        actorEmail: user.email,
        targetId,
        targetLabel,
        summary,
      });
    },
    [user]
  );

  const handlePublishNextVersion = async () => {
    if (!user || publishingVersion) return;
    setPublishingVersion(true);
    setFeedback(null);
    try {
      const res = await adminPublishVersionUpdate(draftConfig, user.uid, {
        releaseNoteEn: versionNoteEn,
        releaseNoteBn: versionNoteBn,
        syncApkVersion: true,
      });
      onConfigUpdated(res.config);
      setDraftConfig(res.config);
      setVersionNoteEn('');
      setVersionNoteBn('');
      setFeedback({
        type: 'ok',
        text:
          lang === 'en'
            ? `Published v${res.nextVersion} (was v${res.previousVersion}). All panels now display v${res.nextVersion} and received an update notification.`
            : `নতুন ভার্সন v${res.nextVersion} প্রকাশ হয়েছে (আগে ছিল v${res.previousVersion})। প্রতিটি প্যানেলে ভার্সন নাম্বার পরিবর্তন হয়ে নোটিফিকেশন পাঠানো হয়েছে।`,
      });
      onLog(
        'success',
        `Published version update v${res.previousVersion} → v${res.nextVersion}.`,
        `ভার্সন আপডেট প্রকাশ হয়েছে: v${res.previousVersion} → v${res.nextVersion}।`
      );
      void logAudit(
        'publish_version',
        res.nextVersion,
        `v${res.nextVersion}`,
        `Published v${res.nextVersion} (from v${res.previousVersion})`
      );
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Version publish failed.',
      });
    } finally {
      setPublishingVersion(false);
    }
  };

  const loadAuditLogs = useCallback(async () => {
    if (!isAdmin || !user || !user.emailVerified) return;
    setLoadingAudit(true);
    try {
      const list = await fetchAdminAuditLogs(60);
      setAuditLogs(list);
    } catch (err) {
      console.warn('[SlotMasterPro] Failed to load admin audit logs:', err);
    } finally {
      setLoadingAudit(false);
    }
  }, [isAdmin, user]);

  useEffect(() => {
    setBroadcastLevel(config.broadcastLevel || 'info');
    setBroadcastTitleEn(config.broadcastTitleEn || '');
    setBroadcastTitleBn(config.broadcastTitleBn || '');
    setBroadcastMessageEn(config.broadcastMessageEn || '');
    setBroadcastMessageBn(config.broadcastMessageBn || '');
  }, [
    config.broadcastLevel,
    config.broadcastMessageBn,
    config.broadcastMessageEn,
    config.broadcastTitleBn,
    config.broadcastTitleEn,
  ]);

  useEffect(() => {
    if (adminTab === 'broadcast' && isAdmin && user?.emailVerified) {
      void loadAuditLogs();
    }
  }, [adminTab, isAdmin, loadAuditLogs, user?.emailVerified]);

  const handlePublishBroadcast = async (active: boolean) => {
    if (!user || publishingBroadcast) return;
    if (active && !broadcastTitleEn.trim() && !broadcastTitleBn.trim() && !broadcastMessageEn.trim() && !broadcastMessageBn.trim()) {
      setFeedback({
        type: 'err',
        text:
          lang === 'en'
            ? 'Please enter a title or message before broadcasting.'
            : 'লাইভ নোটিশ পাঠাতে অন্তত শিরোনাম বা বার্তা লিখুন।',
      });
      return;
    }
    setPublishingBroadcast(true);
    setFeedback(null);
    try {
      const saved = await adminPublishBroadcastNotice(draftConfig, user.uid, {
        active,
        level: broadcastLevel,
        titleEn: broadcastTitleEn,
        titleBn: broadcastTitleBn,
        messageEn: broadcastMessageEn,
        messageBn: broadcastMessageBn,
      });
      onConfigUpdated(saved);
      setDraftConfig(saved);
      await logAudit(
        'publish_broadcast',
        'subscriptionSettings',
        active ? `[${broadcastLevel.toUpperCase()}] ${broadcastTitleEn || broadcastTitleBn || 'Notice'}` : 'Cleared',
        active
          ? `Broadcasted live ${broadcastLevel} notice to all users.`
          : 'Cleared active live broadcast notice.'
      );
      void loadAuditLogs();
      setFeedback({
        type: 'ok',
        text: active
          ? lang === 'en'
            ? 'Live notice broadcasted to all active users immediately.'
            : 'সব ইউজারের প্যানেলে লাইভ নোটিশ তাৎক্ষণিকভাবে পাঠানো হয়েছে।'
          : lang === 'en'
          ? 'Active broadcast notice cleared.'
          : 'চলমান লাইভ নোটিশ বন্ধ করা হয়েছে।',
      });
      onLog(
        'info',
        active ? 'Broadcasted live admin notice to all users.' : 'Cleared live admin broadcast notice.',
        active ? 'সব ইউজারের জন্য লাইভ অ্যাডমিন নোটিশ প্রকাশ করা হয়েছে।' : 'লাইভ অ্যাডমিন নোটিশ বন্ধ করা হয়েছে।'
      );
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Broadcast update failed.',
      });
    } finally {
      setPublishingBroadcast(false);
    }
  };

  const triggerApprovalEmailNotification = async (params: {
    reqItem: SubscriptionRequestRecord;
    durationLabel: string;
    expiresAtMs: number;
    maxBrowsers: number;
    maxTabs: number;
    isTrial: boolean;
  }) => {
    const {reqItem, durationLabel, expiresAtMs, maxBrowsers, maxTabs, isTrial} = params;
    if (!reqItem.email) return null;
    const methodLabel = getPaymentMethodLabel(
      reqItem.paymentMethod,
      config.paymentMethods,
      'en'
    );
    const res = await sendPaymentConfirmationEmail({
      toEmail: reqItem.email,
      displayName: reqItem.displayName || reqItem.email,
      planName: reqItem.planName || reqItem.planId,
      durationLabel,
      amountBdt: reqItem.amountBdt || 0,
      paymentMethod: methodLabel,
      transactionId: reqItem.transactionId || '',
      expiresAtMs,
      maxBrowsers,
      maxTabs,
      isTrial,
    });
    if (res.sent) {
      onLog(
        'success',
        `Payment confirmation email sent to ${reqItem.email}.`,
        `${reqItem.email}-এ পেমেন্ট কনফার্মেশন ইমেইল পাঠানো হয়েছে।`
      );
    } else if (!res.configured) {
      onLog(
        'info',
        `Approval saved for ${reqItem.email}. Configure SMTP_HOST/SMTP_USER/SMTP_PASS (or RESEND_API_KEY) in Secrets for automatic background email delivery.`,
        `${reqItem.email}-এর অনুমোদন সম্পন্ন। স্বয়ংক্রিয় ইমেইল পাঠাতে Secrets-এ SMTP_USER ও SMTP_PASS (বা RESEND_API_KEY) সেট করুন।`
      );
    }
    return res;
  };

  const handleManualResendApprovalEmail = async (reqItem: SubscriptionRequestRecord) => {
    if (!reqItem.email) return;
    setSendingEmailReqId(reqItem.id);
    try {
      const matchedSub = subscribers.find((s) => s.uid === reqItem.uid);
      const reqDays =
        reqItem.durationDays && reqItem.durationDays > 0
          ? reqItem.durationDays
          : PLAN_DURATION_DAYS[reqItem.planId] || 30;
      const isTrial = reqItem.planId === 'trial' || reqItem.requestType === 'trial_request';
      const emailRes = await triggerApprovalEmailNotification({
        reqItem,
        durationLabel: matchedSub?.durationLabel || `${reqDays} days`,
        expiresAtMs: matchedSub?.expiresAtMs || Date.now() + reqDays * 86_400_000,
        maxBrowsers: matchedSub?.maxBrowsers || reqItem.maxBrowsers || 1,
        maxTabs: matchedSub?.maxTabs || reqItem.maxTabs || 1,
        isTrial,
      });
      if (emailRes?.sent) {
        setFeedback({
          type: 'ok',
          text:
            lang === 'en'
              ? `Confirmation email delivered to ${reqItem.email}.`
              : `${reqItem.email}-এ কনফার্মেশন ইমেইল সফলভাবে পাঠানো হয়েছে।`,
        });
      } else if (emailRes && !emailRes.configured) {
        setFeedback({
          type: 'ok',
          text:
            lang === 'en'
              ? `Auto-email server is not configured yet (set SMTP_USER & SMTP_PASS in Secrets). You can send directly via your email app:`
              : `অটো-ইমেইল সার্ভার এখনো সেটআপ করা নেই (Secrets-এ SMTP_USER ও SMTP_PASS দিন)। চাইলে নিচের বাটনে ক্লিক করে সরাসরি ইমেইল পাঠাতে পারেন:`,
          mailtoUrl: buildFallbackMailto(reqItem.email, emailRes.subject, emailRes.plainText),
          mailtoLabel: lang === 'en' ? `Email ${reqItem.email}` : `${reqItem.email}-এ ইমেইল পাঠান`,
        });
      } else {
        setFeedback({
          type: 'err',
          text:
            emailRes?.error ||
            (lang === 'en' ? 'Could not send email notification.' : 'ইমেইল পাঠানো যায়নি।'),
        });
      }
    } finally {
      setSendingEmailReqId(null);
    }
  };

  const handleApproveRequest = async (reqItem: SubscriptionRequestRecord) => {
    if (!user) return;
    const matchedPkg = config.packages.find((p) => p.id === reqItem.planId);
    const days =
      reqItem.durationDays && reqItem.durationDays > 0
        ? reqItem.durationDays
        : matchedPkg?.durationDays || PLAN_DURATION_DAYS[reqItem.planId] || 30;
    const maxBrowsers = reqItem.maxBrowsers || matchedPkg?.maxBrowsers || 1;
    const maxTabs = reqItem.maxTabs || matchedPkg?.maxTabs || 1;
    try {
      const approvalRes = await adminApproveRequest(
        reqItem,
        user.uid,
        days,
        `Approved (${days}d · ${maxBrowsers}B/${maxTabs}T)`,
        {maxBrowsers, maxTabs}
      );
      onLog(
        'success',
        `Approved ${reqItem.email} (${days}d · ${maxBrowsers} browser, ${maxTabs} tab).`,
        `${reqItem.email}-এর ${days} দিনের সাবস্ক্রিপশন (${maxBrowsers} ব্রাউজার, ${maxTabs} ট্যাব) অনুমোদন করা হয়েছে।`
      );
      void logAudit(
        'approve_request',
        reqItem.id,
        reqItem.email,
        `Approved ${reqItem.planName || reqItem.planId} (${days}d · ${maxBrowsers}B/${maxTabs}T · BDT ${reqItem.amountBdt || 0})`
      );
      const emailRes = await triggerApprovalEmailNotification({
        reqItem,
        durationLabel: approvalRes.durationLabel,
        expiresAtMs: approvalRes.expiresAtMs,
        maxBrowsers,
        maxTabs,
        isTrial: reqItem.planId === 'trial' || reqItem.requestType === 'trial_request',
      });
      if (emailRes?.sent) {
        setFeedback({
          type: 'ok',
          text:
            lang === 'en'
              ? `Approved ${reqItem.email} (${days}d) and sent confirmation email notification.`
              : `${reqItem.email}-এর ${days} দিনের সাবস্ক্রিপশন চালু হয়েছে এবং ইমেইলে কনফার্মেশন নোটিফিকেশন পাঠানো হয়েছে।`,
        });
      } else if (emailRes && !emailRes.configured) {
        setFeedback({
          type: 'ok',
          text:
            lang === 'en'
              ? `Approved ${reqItem.email} (${days}d). Add SMTP_USER & SMTP_PASS in Secrets for automatic email delivery, or send now:`
              : `${reqItem.email}-এর ${days} দিনের সাবস্ক্রিপশন চালু হয়েছে। অটো ইমেইল পাঠাতে Secrets-এ SMTP_USER ও SMTP_PASS যোগ করুন, অথবা এখনই ইমেইল পাঠান:`,
          mailtoUrl: buildFallbackMailto(reqItem.email, emailRes.subject, emailRes.plainText),
          mailtoLabel: lang === 'en' ? 'Send Email Now' : 'এখনই ইমেইল পাঠান',
        });
      } else {
        setFeedback({
          type: 'ok',
          text:
            lang === 'en'
              ? `Approved ${reqItem.email} for ${days} days (${maxBrowsers} browser / ${maxTabs} tab).`
              : `${reqItem.email}-এর জন্য ${days} দিনের সাবস্ক্রিপশন চালু হয়েছে (${maxBrowsers} ব্রাউজার / ${maxTabs} ট্যাব)।`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Approval failed.',
      });
    }
  };

  const handleGrantTrialForRequest = async (
    reqItem: SubscriptionRequestRecord,
    value: number,
    unit: TrialDurationUnit
  ) => {
    if (!user) return;
    const labelEn = formatDurationLabel(value, unit, 'en');
    const labelBn = formatDurationLabel(value, unit, 'bn');
    try {
      const approvalRes = await adminApproveWithDuration(reqItem, user.uid, value, unit, {
        isTrial: true,
        adminNote: `Experimental Trial Granted (${labelEn})`,
        maxBrowsers: 1,
        maxTabs: 1,
      });
      onLog(
        'success',
        `Granted ${labelEn} experimental trial to ${reqItem.email}.`,
        `${reqItem.email}-কে ${labelBn}-এর পরীক্ষামূলক ট্রায়াল অ্যাক্সেস দেওয়া হয়েছে।`
      );
      void logAudit(
        'grant_trial',
        reqItem.uid,
        reqItem.email,
        `Granted ${labelEn} experimental trial.`
      );
      const emailRes = await triggerApprovalEmailNotification({
        reqItem,
        durationLabel: approvalRes.durationLabel,
        expiresAtMs: approvalRes.expiresAtMs,
        maxBrowsers: 1,
        maxTabs: 1,
        isTrial: true,
      });
      setFeedback({
        type: 'ok',
        text: emailRes?.sent
          ? lang === 'en'
            ? `Granted ${labelEn} trial to ${reqItem.email} and emailed confirmation.`
            : `${reqItem.email}-কে ${labelBn}-এর পরীক্ষামূলক অ্যাক্সেস দেওয়া হয়েছে এবং ইমেইল নোটিফিকেশন পাঠানো হয়েছে।`
          : lang === 'en'
          ? `Granted ${labelEn} experimental trial to ${reqItem.email}. Access will auto-lock when time ends.`
          : `${reqItem.email}-কে ${labelBn}-এর পরীক্ষামূলক অ্যাক্সেস দেওয়া হয়েছে। মেয়াদ শেষে স্বয়ংক্রিয়ভাবে লক হয়ে যাবে।`,
        ...(emailRes && !emailRes.configured
          ? {
              mailtoUrl: buildFallbackMailto(reqItem.email, emailRes.subject, emailRes.plainText),
              mailtoLabel: lang === 'en' ? 'Send Email Now' : 'ইমেইল পাঠান',
            }
          : {}),
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Trial grant failed.',
      });
    }
  };

  const handleRejectRequest = async (reqItem: SubscriptionRequestRecord) => {
    try {
      await adminRejectRequest(reqItem, 'Request declined by Admin');
      onLog(
        'warn',
        `Rejected request from ${reqItem.email}.`,
        `${reqItem.email}-এর রিকোয়েস্ট বাতিল করা হয়েছে।`
      );
      void logAudit(
        'reject_request',
        reqItem.id,
        reqItem.email,
        `Rejected ${reqItem.planName || reqItem.planId} request.`
      );
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Rejection failed.',
      });
    }
  };

  const handleExtendSubscriber = async (sub: UserSubscriptionRecord, days: number) => {
    if (!user) return;
    try {
      await adminExtendSubscription(sub, days, user.uid);
      onLog(
        'success',
        `Extended ${sub.email} by +${days} days.`,
        `${sub.email}-এর মেয়াদ +${days} দিন বাড়ানো হয়েছে।`
      );
    } catch (err) {
      setFeedback({type: 'err', text: err instanceof Error ? err.message : 'Extend failed.'});
    }
  };

  const handleBulkExtendSubscribers = async (days: number) => {
    if (!user || selectedSubUids.length === 0 || bulkExtending) return;
    const targets = subscribers.filter((s) => selectedSubUids.includes(s.uid));
    if (targets.length === 0) return;
    setBulkExtending(true);
    let okCount = 0;
    try {
      for (const sub of targets) {
        try {
          await adminExtendSubscription(sub, days, user.uid);
          okCount += 1;
        } catch {
          // continue remaining selected subscribers
        }
      }
      setSelectedSubUids([]);
      onLog(
        okCount > 0 ? 'success' : 'error',
        `Bulk extended ${okCount}/${targets.length} subscriber(s) by +${days} days.`,
        `${okCount}/${targets.length} জন সাবস্ক্রাইবারের মেয়াদ +${days} দিন বাড়ানো হয়েছে।`
      );
      setFeedback({
        type: okCount > 0 ? 'ok' : 'err',
        text:
          lang === 'en'
            ? `Bulk renewed ${okCount}/${targets.length} user(s) by +${days} days.`
            : `${okCount}/${targets.length} জন ইউজারের মেয়াদ +${days} দিন বাড়ানো হয়েছে।`,
      });
    } finally {
      setBulkExtending(false);
    }
  };

  const handleGrantCustomDurationToSub = async (
    sub: UserSubscriptionRecord,
    value: number,
    unit: TrialDurationUnit,
    isTrial: boolean,
    replaceFromNow = false
  ) => {
    if (!user) return;
    const labelEn = formatDurationLabel(value, unit, 'en');
    const labelBn = formatDurationLabel(value, unit, 'bn');
    try {
      await adminExtendSubscriptionByDuration(sub, value, unit, user.uid, {
        replaceFromNow,
        isTrial,
      });
      setFeedback({
        type: 'ok',
        text:
          lang === 'en'
            ? `${isTrial ? 'Experimental trial set' : 'Time added'} for ${sub.email}: ${labelEn}.`
            : `${sub.email}-এর জন্য ${labelBn} ${isTrial ? 'পরীক্ষামূলক ট্রায়াল চালু' : 'সময় যোগ'} হয়েছে।`,
      });
      onLog(
        'success',
        `Updated ${sub.email} duration (${labelEn}${isTrial ? ' Trial' : ''}).`,
        `${sub.email}-এর মেয়াদ আপডেট হয়েছে (${labelBn}${isTrial ? ' ট্রায়াল' : ''})।`
      );
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Duration update failed.',
      });
    }
  };

  const handleSaveSubscriberPermissions = async (
    sub: UserSubscriptionRecord,
    resetDeviceBinding = false
  ) => {
    if (!user) return;
    const draft = permDrafts[sub.uid] || {
      allowMultiBrowser: false,
      maxBrowsers: 1,
      allowMultiTab: false,
      maxTabs: 1,
    };
    setSavingPermUid(sub.uid);
    setFeedback(null);
    try {
      await adminUpdateSubscriberPermissions(
        sub,
        {
          allowMultiBrowser: draft.allowMultiBrowser,
          maxBrowsers: draft.allowMultiBrowser ? draft.maxBrowsers : 1,
          allowMultiTab: draft.allowMultiTab,
          maxTabs: draft.allowMultiTab ? draft.maxTabs : 1,
          resetDeviceBinding,
        },
        user.uid
      );
      setFeedback({
        type: 'ok',
        text: resetDeviceBinding
          ? lang === 'en'
            ? `Device binding reset for ${sub.email}. They can now sign in on a new PC/browser.`
            : `${sub.email}-এর পিসি/ব্রাউজার লক রিসেট করা হয়েছে। এখন নতুন ব্রাউজারে লগইন করতে পারবে।`
          : lang === 'en'
          ? `Permissions saved for ${sub.email} (${
              draft.allowMultiBrowser ? `${draft.maxBrowsers} browsers` : '1 browser'
            }, ${draft.allowMultiTab ? `${draft.maxTabs} tabs` : '1 tab'}).`
          : `${sub.email}-এর পারমিশন সেভ হয়েছে (${
              draft.allowMultiBrowser ? `${draft.maxBrowsers} ব্রাউজার` : '১ ব্রাউজার'
            }, ${draft.allowMultiTab ? `${draft.maxTabs} ট্যাব` : '১ ট্যাব'})।`,
      });
      onLog(
        'success',
        resetDeviceBinding
          ? `Reset bound PC/browser for ${sub.email}.`
          : `Updated browser/tab permissions for ${sub.email}.`,
        resetDeviceBinding
          ? `${sub.email}-এর পিসি/ব্রাউজার বাইন্ডিং রিসেট হয়েছে।`
          : `${sub.email}-এর ব্রাউজার ও ট্যাব পারমিশন আপডেট হয়েছে।`
      );
      void logAudit(
        resetDeviceBinding ? 'reset_device' : 'activate_subscription',
        sub.uid,
        sub.email,
        resetDeviceBinding
          ? `Reset bound PC/browser lock for ${sub.email}.`
          : `Updated quotas to ${draft.allowMultiBrowser ? draft.maxBrowsers : 1}B / ${draft.allowMultiTab ? draft.maxTabs : 1}T.`
      );
      await loadAdminData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Permission update failed.',
      });
    } finally {
      setSavingPermUid(null);
    }
  };

  const handleToggleSuspend = async (sub: UserSubscriptionRecord) => {
    if (!user) return;
    const nextStatus = sub.status === 'suspended' ? 'active' : 'suspended';
    try {
      await adminSetSubscriptionStatus(sub.uid, nextStatus, user.uid);
      onLog(
        nextStatus === 'suspended' ? 'warn' : 'success',
        nextStatus === 'suspended'
          ? `Suspended access for ${sub.email}.`
          : `Reactivated access for ${sub.email}.`,
        nextStatus === 'suspended'
          ? `${sub.email}-এর অ্যাক্সেস স্থগিত করা হয়েছে।`
          : `${sub.email}-এর অ্যাক্সেস পুনরায় চালু করা হয়েছে।`
      );
      void logAudit(
        nextStatus === 'suspended' ? 'suspend_user' : 'reactivate_user',
        sub.uid,
        sub.email,
        nextStatus === 'suspended' ? `Suspended ${sub.email}.` : `Reactivated ${sub.email}.`
      );
      await loadAdminData();
    } catch (err) {
      setFeedback({type: 'err', text: err instanceof Error ? err.message : 'Status update failed.'});
    }
  };

  const handleDeleteSubscriber = async (sub: UserSubscriptionRecord) => {
    try {
      await adminDeleteSubscription(sub.uid);
      onLog(
        'warn',
        `Removed subscription record for ${sub.email}.`,
        `${sub.email}-এর সাবস্ক্রিপশন মুছে ফেলা হয়েছে।`
      );
      await loadAdminData();
    } catch (err) {
      setFeedback({type: 'err', text: err instanceof Error ? err.message : 'Delete failed.'});
    }
  };

  const handleForceRemoteLogout = async (sub: UserSubscriptionRecord) => {
    if (!user) return;
    setForcingLogoutUid(sub.uid);
    setFeedback(null);
    try {
      await adminForceRemoteLogout(sub, user.uid);
      setConfirmForceLogoutUid(null);
      setFeedback({
        type: 'ok',
        text:
          lang === 'en'
            ? `Remotely logged out all active sessions for ${sub.email}.`
            : `${sub.email}-এর সব সক্রিয় ওয়েব ও এক্সটেনশন সেশন রিমোটলি লগআউট করা হয়েছে।`,
      });
      onLog(
        'warn',
        `Triggered remote logout for ${sub.email}.`,
        `${sub.email}-এর সব সেশন রিমোট লগআউট করা হয়েছে।`
      );
      void logAudit(
        'force_logout',
        sub.uid,
        sub.email,
        `Remotely logged out all web & Chrome extension sessions for ${sub.email}.`
      );
      await loadAdminData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Remote logout failed.',
      });
    } finally {
      setForcingLogoutUid(null);
    }
  };

  const escapeCsvCell = (raw: unknown): string => {
    const str = String(raw ?? '').replace(/\r?\n/g, ' ').trim();
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const triggerCsvDownload = (filename: string, headers: string[], rows: Array<Array<unknown>>) => {
    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((row) => row.map(escapeCsvCell).join(',')),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleExportSubscribersCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const rows = subscribers.map((s) => {
      const remDays = Math.max(0, Math.ceil((s.expiresAtMs - nowTickMs) / 86_400_000));
      const verState = !s.lastExtVersion
        ? 'Not Reported'
        : isValidSemver(s.lastExtVersion) && compareSemver(s.lastExtVersion, currentVersion) < 0
        ? 'Outdated'
        : 'Latest';
      return [
        s.displayName || '',
        s.email,
        s.planName || s.planId,
        s.isTrial ? 'Trial' : 'Paid',
        s.status,
        s.maxBrowsers || 1,
        s.maxTabs || 1,
        formatShortDate(s.expiresAtMs, 'en'),
        remDays,
        s.boundDeviceLabel || '',
        s.lastExtVersion ? `v${s.lastExtVersion}` : '',
        s.lastClientMode || '',
        verState,
      ];
    });
    triggerCsvDownload(
      `slot-master-subscribers-${stamp}.csv`,
      [
        'Name',
        'Email',
        'Package',
        'Type',
        'Status',
        'Max Browsers',
        'Max Tabs',
        'Expires Date',
        'Remaining Days',
        'Bound PC',
        'Ext Version',
        'Client Mode',
        'Version Status',
      ],
      rows
    );
    onLog(
      'success',
      `Exported ${subscribers.length} subscriber records to CSV.`,
      `${subscribers.length} জন সাবস্ক্রাইবারের রিপোর্ট CSV ফাইলে ডাউনলোড হয়েছে।`
    );
  };

  const handleExportRevenueCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const paymentReqs = requests.filter(
      (r) => r.requestType !== 'login_approval' && r.requestType !== 'trial_request'
    );
    const rows = paymentReqs.map((r) => [
      r.createdAt?.toDate ? r.createdAt.toDate().toISOString().slice(0, 10) : '',
      r.displayName || '',
      r.email,
      r.phone || '',
      r.planName || r.planId,
      r.amountBdt || 0,
      getPaymentMethodLabel(r.paymentMethod, config.paymentMethods, 'en'),
      r.transactionId || '',
      r.status,
    ]);
    triggerCsvDownload(
      `slot-master-payments-${stamp}.csv`,
      [
        'Date',
        'Name',
        'Email',
        'Phone',
        'Package',
        'Amount (BDT)',
        'Payment Method',
        'Transaction ID',
        'Status',
      ],
      rows
    );
    onLog(
      'success',
      `Exported ${paymentReqs.length} payment/revenue records to CSV.`,
      `${paymentReqs.length}টি পেমেন্ট ও আয়ের রিপোর্ট CSV ফাইলে ডাউনলোড হয়েছে।`
    );
  };

  const getSubscriberPhone = (sub: UserSubscriptionRecord): string => {
    const match = requests.find(
      (r) =>
        (r.uid === sub.uid || r.email.toLowerCase() === sub.email.toLowerCase()) &&
        Boolean(r.phone?.trim())
    );
    return match?.phone?.trim() || '';
  };

  const buildExpiryReminderWhatsAppUrl = (sub: UserSubscriptionRecord): string => {
    const expDate = formatShortDate(sub.expiresAtMs, lang);
    const isAlreadyExpired = sub.expiresAtMs <= nowTickMs;
    const brand = formatBrandTitle(currentVersion);
    const text =
      lang === 'en'
        ? `Hello ${sub.displayName || sub.email},\nYour ${brand} (${sub.planName || sub.planId}) subscription ${isAlreadyExpired ? 'expired on' : 'will expire on'} ${expDate}.\nTo continue uninterrupted IVAC slot booking, please renew with Admin (${config.whatsappNumber}).`
        : `আসসালামু আলাইকুম ${sub.displayName || sub.email},\nআপনার ${brand} (${sub.planName || sub.planId}) সাবস্ক্রিপশনের মেয়াদ ${expDate} তারিখে ${isAlreadyExpired ? 'শেষ হয়েছে' : 'শেষ হবে'}।\nনিরবচ্ছিন্নভাবে IVAC স্লট বুকিং চালু রাখতে অনুগ্রহ করে রিনিউ করুন (অ্যাডমিন হোয়াটসঅ্যাপ: ${config.whatsappNumber})।`;
    const rawPhone = getSubscriberPhone(sub).replace(/[^\d]/g, '');
    if (rawPhone.length >= 10) {
      const intl = rawPhone.startsWith('88') ? rawPhone : `88${rawPhone}`;
      return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
    }
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  const buildExpiryReminderMailtoUrl = (sub: UserSubscriptionRecord): string => {
    const expDate = formatShortDate(sub.expiresAtMs, lang);
    const isAlreadyExpired = sub.expiresAtMs <= nowTickMs;
    const brand = formatBrandTitle(currentVersion);
    const subject =
      lang === 'en'
        ? `${brand} — Subscription Renewal Reminder`
        : `${brand} — সাবস্ক্রিপশন মেয়াদ রিমাইন্ডার`;
    const body =
      lang === 'en'
        ? `Hello ${sub.displayName || sub.email},\n\nYour ${brand} subscription (${sub.planName || sub.planId}) ${isAlreadyExpired ? 'expired on' : 'is expiring on'} ${expDate}.\n\nPlease renew to keep uninterrupted access.\nSupport WhatsApp: ${config.whatsappNumber}\n\nThank you,\nমোঃ মনিরুজ্জামান রাসেল`
        : `আসসালামু আলাইকুম ${sub.displayName || sub.email},\n\nআপনার ${brand} (${sub.planName || sub.planId}) সাবস্ক্রিপশনের মেয়াদ ${expDate} তারিখে ${isAlreadyExpired ? 'শেষ হয়ে গেছে' : 'শেষ হতে যাচ্ছে'}।\n\nনিরবচ্ছিন্ন ব্যবহার চালু রাখতে অনুগ্রহ করে রিনিউ করুন।\nসাপোর্ট হোয়াটসঅ্যাপ: ${config.whatsappNumber}\n\nধন্যবাদান্তে,\nমোঃ মনিরুজ্জামান রাসেল`;
    return `mailto:${encodeURIComponent(sub.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const handleCreateLicenseKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setCreatingKey(true);
    setFeedback(null);
    const matchedPkg = config.packages.find((p) => p.id === newKeyPlan);
    const durationMinutes =
      newKeyDurationUnit === 'minutes'
        ? newKeyDurationValue
        : newKeyDurationUnit === 'hours'
        ? newKeyDurationValue * 60
        : undefined;
    const durationDays =
      newKeyDurationUnit === 'days'
        ? newKeyDurationValue
        : Math.max(0, Math.round((durationMinutes || 60) / 1440));
    const durLabelEn = formatDurationLabel(newKeyDurationValue, newKeyDurationUnit, 'en');
    const durLabelBn = formatDurationLabel(newKeyDurationValue, newKeyDurationUnit, 'bn');
    const isTrialKey = Boolean(newKeyIsTrial || newKeyPlan === 'trial');
    const qty = Math.max(1, Math.min(50, newKeyQuantity || 1));
    try {
      const commonOpts = {
        planId: isTrialKey ? 'trial' : newKeyPlan,
        planName: isTrialKey
          ? `Experimental Trial (${durLabelEn})`
          : matchedPkg?.nameEn || newKeyPlan,
        durationDays,
        durationMinutes,
        isTrial: isTrialKey,
        maxBrowsers: newKeyMaxBrowsers,
        maxTabs: newKeyMaxTabs,
        assignedEmail: qty === 1 ? newKeyEmail : '',
        label: newKeyLabel,
      };

      if (qty > 1) {
        const createdList = await adminCreateBulkLicenseKeys(user.uid, commonOpts, qty);
        const codes = createdList.map((k) => k.keyCode);
        setLastCreatedBatchKeys(codes);
        setLastCreatedKey(codes[0] || null);
        setNewKeyEmail('');
        setNewKeyLabel('');
        await copyWithFeedback(codes.join('\n'), 'bulk-keys');
        setFeedback({
          type: 'ok',
          text:
            lang === 'en'
              ? `Generated ${codes.length} license keys at once and copied all to clipboard!`
              : `একসাথে ${codes.length}টি লাইসেন্স কী তৈরি হয়েছে এবং সবগুলো কপি করা হয়েছে!`,
        });
        onLog(
          'success',
          `Bulk-generated ${codes.length} ${isTrialKey ? 'trial ' : ''}license keys (${durLabelEn} · ${newKeyMaxBrowsers}B/${newKeyMaxTabs}T).`,
          `একসাথে ${codes.length}টি নতুন ${isTrialKey ? 'ট্রায়াল ' : ''}লাইসেন্স কী তৈরি হয়েছে (${durLabelBn} · ${newKeyMaxBrowsers} ব্রাউজার / ${newKeyMaxTabs} ট্যাব)।`
        );
        void logAudit(
          'bulk_license_keys',
          codes[0] || '',
          `${codes.length} keys`,
          `Bulk-generated ${codes.length} ${isTrialKey ? 'trial ' : ''}keys (${durLabelEn} · ${newKeyMaxBrowsers}B/${newKeyMaxTabs}T).`
        );
      } else {
        const created = await adminCreateLicenseKey(user.uid, commonOpts);
        setLastCreatedBatchKeys([]);
        setLastCreatedKey(created.keyCode);
        setNewKeyEmail('');
        setNewKeyLabel('');
        await copyWithFeedback(created.keyCode, 'new-key');
        onLog(
          'success',
          `Generated ${isTrialKey ? 'trial ' : ''}license key ${created.keyCode} (${durLabelEn} · ${created.maxBrowsers}B/${created.maxTabs}T).`,
          `নতুন ${isTrialKey ? 'ট্রায়াল ' : ''}লাইসেন্স কী তৈরি হয়েছে: ${created.keyCode} (${durLabelBn} · ${created.maxBrowsers} ব্রাউজার / ${created.maxTabs} ট্যাব)।`
        );
        void logAudit(
          'create_license_key',
          created.keyCode,
          created.keyCode,
          `Created ${isTrialKey ? 'trial ' : ''}key (${durLabelEn} · ${created.maxBrowsers}B/${created.maxTabs}T).`
        );
      }
    } catch (err) {
      setFeedback({type: 'err', text: err instanceof Error ? err.message : 'Key creation failed.'});
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRevokeKey = async (keyCode: string) => {
    try {
      await adminRevokeLicenseKey(keyCode);
      onLog('warn', `Revoked license key ${keyCode}.`, `লাইসেন্স কী বাতিল করা হয়েছে: ${keyCode}`);
      void logAudit('revoke_license_key', keyCode, keyCode, `Revoked license key ${keyCode}.`);
      await loadAdminData();
    } catch (err) {
      setFeedback({type: 'err', text: err instanceof Error ? err.message : 'Revoke failed.'});
    }
  };

  // ---- Dynamic Package Builder Handlers ----
  const handleUpdatePackageField = <K extends keyof SubscriptionPackage>(
    idx: number,
    field: K,
    value: SubscriptionPackage[K]
  ) => {
    setDraftConfig((prev) => ({
      ...prev,
      packages: prev.packages.map((p, i) => (i === idx ? {...p, [field]: value} : p)),
    }));
  };

  const handleAddPackage = () => {
    if (draftConfig.packages.length >= 12) return;
    const num = draftConfig.packages.length + 1;
    const newPkg: SubscriptionPackage = {
      id: sanitizePlanId(`pkg_${Date.now().toString(36)}`),
      nameEn: `Custom Package ${num}`,
      nameBn: `কাস্টম প্যাকেজ ${num}`,
      durationDays: 30,
      priceBdt: 2500,
      maxBrowsers: 1,
      maxTabs: 1,
      badgeEn: '',
      badgeBn: '',
      featuresEn: 'Custom duration & browser/tab access',
      featuresBn: 'কাস্টম মেয়াদ ও ব্রাউজার/ট্যাব সুবিধা',
      enabled: true,
    };
    setDraftConfig((prev) => ({
      ...prev,
      packages: [...prev.packages, newPkg],
    }));
  };

  const handleDeletePackage = (idx: number) => {
    if (draftConfig.packages.length <= 1) return;
    setDraftConfig((prev) => ({
      ...prev,
      packages: prev.packages.filter((_, i) => i !== idx),
    }));
  };

  const handleResetDefaultPackages = () => {
    setDraftConfig((prev) => ({
      ...prev,
      packages: DEFAULT_SUBSCRIPTION_PACKAGES.map((p) => ({...p})),
    }));
  };

  const handleUpdatePaymentMethod = (
    idx: number,
    patch: Partial<PaymentMethodConfig>
  ) => {
    setDraftConfig((prev) => ({
      ...prev,
      paymentMethods: (prev.paymentMethods || []).map((pm, i) =>
        i === idx ? {...pm, ...patch} : pm
      ),
    }));
  };

  const handleAddPaymentMethod = (
    preset?: Partial<PaymentMethodConfig>
  ) => {
    const current = draftConfig.paymentMethods || [];
    if (current.length >= 24) return;
    const isBank = preset?.kind === 'bank';
    const bankIndex =
      current.filter((m) => isBankPaymentMethod(m)).length + 1;
    const baseNameEn =
      preset?.nameEn ||
      (isBank ? `Bank Account ${bankIndex}` : `Custom Method ${current.length + 1}`);
    const baseNameBn =
      preset?.nameBn ||
      (isBank ? `ব্যাংক একাউন্ট ${bankIndex}` : `কাস্টম মাধ্যম ${current.length + 1}`);
    const baseId = sanitizePaymentMethodId(
      preset?.id ||
        (isBank
          ? `bank_${bankIndex}_${Date.now().toString(36).slice(-3)}`
          : `${baseNameEn}_${Date.now().toString(36).slice(-3)}`)
    );
    const uniqueId = current.some((m) => m.id === baseId)
      ? `${baseId}_${current.length + 1}`
      : baseId;
    const nextMethod: PaymentMethodConfig = {
      id: uniqueId,
      kind: isBank ? 'bank' : 'mfs',
      nameEn: baseNameEn,
      nameBn: baseNameBn,
      accountNumber: preset?.accountNumber || '',
      accountType: preset?.accountType || (isBank ? 'Savings' : 'Personal (Send Money)'),
      ...(isBank
        ? {
            bankName: preset?.bankName || '',
            branchName: preset?.branchName || '',
            accountName: preset?.accountName || '',
            routingNumber: preset?.routingNumber || '',
          }
        : {}),
      note: preset?.note || '',
      enabled: true,
    };
    setDraftConfig((prev) => ({
      ...prev,
      paymentMethods: [...(prev.paymentMethods || []), nextMethod],
    }));
  };

  const handleDeletePaymentMethod = (idx: number) => {
    const current = draftConfig.paymentMethods || [];
    if (current.length <= 1) return;
    setDraftConfig((prev) => ({
      ...prev,
      paymentMethods: (prev.paymentMethods || []).filter((_, i) => i !== idx),
    }));
  };

  const handleResetDefaultPaymentMethods = () => {
    setDraftConfig((prev) => ({
      ...prev,
      paymentMethods: DEFAULT_PAYMENT_METHODS.map((pm) => ({...pm})),
    }));
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingConfig(true);
    setFeedback(null);
    try {
      const saved = await saveSubscriptionConfig(draftConfig, user.uid);
      onConfigUpdated(saved);
      setFeedback({
        type: 'ok',
        text:
          lang === 'en'
            ? `Saved ${saved.packages.length} package(s) and payment settings live.`
            : `${saved.packages.length}টি প্যাকেজ ও পেমেন্ট সেটিংস সফলভাবে সেভ হয়েছে।`,
      });
      onLog(
        'success',
        `Updated subscription package system (${saved.packages.length} packages).`,
        `সাবস্ক্রিপশন প্যাকেজ সিস্টেম আপডেট করা হয়েছে (${saved.packages.length}টি প্যাকেজ)।`
      );
      void logAudit(
        'update_config',
        'subscriptionSettings',
        `${saved.packages.length} packages`,
        `Saved packages (${saved.packages.length}), payment methods (${saved.paymentMethods.length}), and config.`
      );
    } catch (err) {
      setFeedback({type: 'err', text: err instanceof Error ? err.message : 'Save failed.'});
    } finally {
      setSavingConfig(false);
    }
  };

  const handleRedeemRenewalKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setRenewing(true);
    setFeedback(null);
    try {
      const res = await redeemLicenseKey(user, renewKeyInput, subscription);
      setRenewKeyInput('');
      setFeedback({
        type: 'ok',
        text:
          lang === 'en'
            ? `Subscription renewed for ${res.durationDays} days!`
            : `সাবস্ক্রিপশন ${res.durationDays} দিনের জন্য রিনিউ হয়েছে!`,
      });
      onRefreshStatus();
    } catch {
      setFeedback({
        type: 'err',
        text:
          lang === 'en'
            ? 'Could not redeem key. Check that it is valid and unused.'
            : 'লাইসেন্স কী ব্যবহার করা যায়নি। সঠিক ও অব্যবহৃত কী দিন।',
      });
    } finally {
      setRenewing(false);
    }
  };

  const nowMs = nowTickMs;
  const pendingRequests = requests.filter((r) => r.status === 'pending');
  const pendingCount = pendingRequests.length;
  const activeSubscribers = subscribers.filter(
    (s) => s.status === 'active' && s.expiresAtMs > nowMs
  );
  const activeSubCount = activeSubscribers.length;
  const activeTrialCount = activeSubscribers.filter((s) => Boolean(s.isTrial)).length;
  const expiringSoonSubs = activeSubscribers
    .filter((s) => s.expiresAtMs - nowMs <= 7 * 86_400_000)
    .sort((a, b) => a.expiresAtMs - b.expiresAtMs);
  const multiDeviceSubCount = activeSubscribers.filter(
    (s) => (Boolean(s.allowMultiBrowser) && (s.maxBrowsers || 1) > 1) || (Boolean(s.allowMultiTab) && (s.maxTabs || 1) > 1)
  ).length;
  const suspendedSubCount = subscribers.filter((s) => s.status === 'suspended').length;
  const activeKeyCount = licenseKeys.filter((k) => k.status === 'active').length;
  const redeemedKeyCount = licenseKeys.filter((k) => k.status === 'redeemed').length;
  const approvedRevenueBdt = requests
    .filter((r) => r.status === 'approved')
    .reduce((sum, r) => sum + (Number(r.amountBdt) || 0), 0);
  const enabledPackagesCount = config.packages.filter((p) => p.enabled !== false).length;

  // Real 6-month subscription revenue & subscriber health analytics (derived strictly from live Firestore docs)
  const monthlySubAnalytics = (() => {
    const now = new Date(nowMs);
    const months: Array<{key: string; label: string; revenue: number; count: number}> = [];
    const byKey = new Map<string, {key: string; label: string; revenue: number; count: number}>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      let label = key;
      try {
        label = d.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
          month: 'short',
          year: '2-digit',
        });
      } catch {
        label = key;
      }
      const entry = {key, label, revenue: 0, count: 0};
      months.push(entry);
      byKey.set(key, entry);
    }

    for (const r of requests) {
      if (r.status !== 'approved') continue;
      if (r.requestType === 'login_approval' || r.requestType === 'trial_request') continue;
      const amt = Math.max(0, Number(r.amountBdt) || 0);
      if (amt <= 0) continue;
      const dt = r.updatedAt?.toDate?.() || r.createdAt?.toDate?.() || null;
      if (!dt) continue;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const bucket = byKey.get(key);
      if (bucket) {
        bucket.revenue += amt;
        bucket.count += 1;
      }
    }

    const maxRevenue = Math.max(1, ...months.map((m) => m.revenue));
    const total6mRevenue = months.reduce((s, m) => s + m.revenue, 0);
    const currentMonthRevenue = months[months.length - 1]?.revenue || 0;
    const activePaidCount = Math.max(0, activeSubCount - activeTrialCount);
    const expiring72hCount = activeSubscribers.filter(
      (s) => s.expiresAtMs - nowMs <= 72 * 3600_000
    ).length;
    const expiredSubCount = subscribers.filter(
      (s) => s.status !== 'suspended' && s.expiresAtMs <= nowMs
    ).length;

    return {
      months,
      maxRevenue,
      total6mRevenue,
      currentMonthRevenue,
      activePaidCount,
      expiring72hCount,
      expiredSubCount,
    };
  })();

  const getSubscriberVersionStatus = (
    s: UserSubscriptionRecord
  ): 'outdated' | 'latest' | 'unknown' => {
    if (!s.lastExtVersion) return 'unknown';
    if (isValidSemver(s.lastExtVersion) && compareSemver(s.lastExtVersion, currentVersion) < 0) {
      return 'outdated';
    }
    return 'latest';
  };

  const outdatedExtSubs = subscribers.filter((s) => getSubscriberVersionStatus(s) === 'outdated');
  const latestExtSubCount = subscribers.filter((s) => getSubscriberVersionStatus(s) === 'latest').length;
  const unknownExtSubCount = subscribers.filter((s) => getSubscriberVersionStatus(s) === 'unknown').length;

  const copyOutdatedUpdateNotice = async (targetSub?: UserSubscriptionRecord) => {
    const brand = formatBrandTitle(currentVersion);
    const msg =
      lang === 'en'
        ? targetSub
          ? `Hello ${targetSub.displayName || targetSub.email}, you are using an older extension version (${targetSub.lastExtVersion ? `v${targetSub.lastExtVersion}` : 'old'}). Please download & reload ${brand} from the Extension tab for faster live IVAC automation.`
          : `Update Notice: Please update your Chrome extension to ${brand} from the Extension tab and reload it in chrome://extensions for live IVAC fixes and captcha alerts.`
        : targetSub
        ? `আসসালামু আলাইকুম ${targetSub.displayName || targetSub.email}, আপনি পুরোনো এক্সটেনশন (${targetSub.lastExtVersion ? `v${targetSub.lastExtVersion}` : 'পুরোনো ভার্সন'}) চালাচ্ছেন। দ্রুত লাইভ IVAC অটোমেশনের জন্য অনুগ্রহ করে Extension ট্যাব থেকে নতুন ${brand} ডাউনলোড করে রিলোড করুন।`
        : `আপডেট নোটিশ: অনুগ্রহ করে Extension ট্যাব থেকে নতুন ${brand} ডাউনলোড করে chrome://extensions থেকে রিলোড করে নিন — লাইভ IVAC অটোমেশন ও ক্যাপচা অ্যালার্ট আপডেট করা হয়েছে।`;
    try {
      await navigator.clipboard.writeText(msg);
      const cid = targetSub ? `upd-${targetSub.uid}` : 'upd-bulk';
      setCopiedId(cid);
      window.setTimeout(() => setCopiedId((prev) => (prev === cid ? null : prev)), 2000);
      onLog(
        'info',
        targetSub
          ? `Copied extension update reminder for ${targetSub.email}.`
          : `Copied bulk extension update notice for ${outdatedExtSubs.length} outdated subscriber(s).`,
        targetSub
          ? `${targetSub.email}-এর জন্য এক্সটেনশন আপডেট মেসেজ কপি হয়েছে।`
          : `${outdatedExtSubs.length} জন পুরোনো ভার্সনের সাবস্ক্রাইবারের জন্য আপডেট মেসেজ কপি হয়েছে।`
      );
    } catch {
      // Ignore clipboard denial
    }
  };

  const expiredSubsCount = subscribers.filter(
    (s) => s.expiresAtMs > 0 && s.expiresAtMs <= nowMs
  ).length;

  const filteredSubs = subscribers.filter((s) => {
    if (expiryFilter === 'expiring_7d') {
      const isExpiring =
        s.status === 'active' &&
        s.expiresAtMs > nowMs &&
        s.expiresAtMs - nowMs <= 7 * 24 * 60 * 60 * 1000;
      if (!isExpiring) return false;
    } else if (expiryFilter === 'expired') {
      if (!(s.expiresAtMs > 0 && s.expiresAtMs <= nowMs)) return false;
    }
    if (versionFilter !== 'all' && getSubscriberVersionStatus(s) !== versionFilter) {
      return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.email.toLowerCase().includes(q) ||
      s.displayName.toLowerCase().includes(q) ||
      s.planId.toLowerCase().includes(q) ||
      (s.planName || '').toLowerCase().includes(q) ||
      (s.lastExtVersion || '').toLowerCase().includes(q)
    );
  });

  const activeEmail = user?.email || extPassInfo?.email || '';
  const activeExpiresMs = isAdmin
    ? extPassInfo?.expiresAtMs || 0
    : subscription?.expiresAtMs || extPassInfo?.expiresAtMs || 0;
  const userHasActiveAccess =
    isAdmin ||
    isSubscriptionCurrentlyActive(subscription, nowMs) ||
    Boolean(extPassInfo && extPassInfo.expiresAtMs > nowMs);
  const isUserTrial = !isAdmin && Boolean(subscription?.isTrial && userHasActiveAccess);
  const myQuotas = getEffectiveQuotas(subscription, isAdmin, extPassInfo);

  const renderRequestTypeBadge = (reqItem: SubscriptionRequestRecord) => {
    const reqType = reqItem.requestType || 'payment';
    if (reqType === 'login_approval') {
      return (
        <span className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase bg-sky-500/15 text-sky-700 dark:text-sky-300">
          {lang === 'en' ? 'New Login' : 'নতুন লগইন'}
        </span>
      );
    }
    if (reqType === 'trial_request') {
      return (
        <span className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
          {lang === 'en' ? 'Trial Request' : 'ট্রায়াল রিকোয়েস্ট'}
        </span>
      );
    }
    return (
      <span className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
        {lang === 'en' ? 'Payment' : 'পেমেন্ট'}
      </span>
    );
  };

  const formatKeyDuration = (k: LicenseKeyRecord) => {
    if (typeof k.durationMinutes === 'number' && k.durationMinutes > 0) {
      if (k.durationMinutes % 1440 === 0) {
        return formatDurationLabel(k.durationMinutes / 1440, 'days', lang);
      }
      if (k.durationMinutes % 60 === 0) {
        return formatDurationLabel(k.durationMinutes / 60, 'hours', lang);
      }
      return formatDurationLabel(k.durationMinutes, 'minutes', lang);
    }
    return formatDurationLabel(k.durationDays || 30, 'days', lang);
  };

  return (
    <div className="space-y-6">
      {/* Top Account & Subscription Status Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {isAdmin ? (
              <AdminBrandLogo
                size="lg"
                alt={lang === 'en' ? 'Slot Master Pro Admin Command Logo' : 'স্লট মাস্টার প্রো অ্যাডমিন লোগো'}
              />
            ) : (
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                  isUserTrial
                    ? 'bg-indigo-500/15 text-indigo-500'
                    : userHasActiveAccess
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : 'bg-rose-500/15 text-rose-500'
                }`}
              >
                {isUserTrial ? (
                  <FlaskConical className="h-6 w-6" />
                ) : userHasActiveAccess ? (
                  <ShieldCheck className="h-6 w-6" />
                ) : (
                  <Lock className="h-6 w-6" />
                )}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                  {isAdmin
                    ? lang === 'en'
                      ? 'Admin Dashboard'
                      : 'অ্যাডমিন ড্যাশবোর্ড'
                    : lang === 'en'
                    ? 'User Subscription Dashboard'
                    : 'ইউজার সাবস্ক্রিপশন ড্যাশবোর্ড'}
                </h2>
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${
                    isAdmin
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : isUserTrial
                      ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                      : userHasActiveAccess
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {isAdmin
                    ? lang === 'en'
                      ? 'Admin'
                      : 'অ্যাডমিন'
                    : !userHasActiveAccess
                    ? lang === 'en'
                      ? 'Pending Approval'
                      : 'অনুমোদনের অপেক্ষায়'
                    : isUserTrial
                    ? lang === 'en'
                      ? `Experimental Trial (${subscription?.durationLabel || 'Active'})`
                      : `পরীক্ষামূলক ট্রায়াল`
                    : subscription?.planName || subscription?.planId || extPassInfo?.planId || (lang === 'en' ? 'Approved' : 'অনুমোদিত')}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                {activeEmail && <span className="font-mono font-semibold">{activeEmail}</span>}
                {!isAdmin && userHasActiveAccess && activeExpiresMs > 0 && (
                  <span>
                    {' · '}
                    <strong className={isUserTrial ? 'text-indigo-600 dark:text-indigo-300' : 'text-emerald-600 dark:text-emerald-400'}>
                      {formatRemainingTime(activeExpiresMs, lang, nowMs)}
                    </strong>
                    {' · '}
                    {lang === 'en'
                      ? `expires ${formatShortDate(activeExpiresMs, 'en')}`
                      : `মেয়াদ: ${formatShortDate(activeExpiresMs, 'bn')}`}
                  </span>
                )}
                {isAdmin && (
                  <span>
                    {' · '}
                    {lang === 'en'
                      ? `Unlimited Admin Access · ${activeTrialCount} active trial(s) · Real-Time Approval Queue`
                      : `আনলিমিটেড অ্যাডমিন অ্যাক্সেস · ${activeTrialCount}টি চলমান ট্রায়াল · লাইভ রিকোয়েস্ট কিউ`}
                  </span>
                )}
              </p>

              {/* Show subscriber's active browser/tab allowance */}
              {!isAdmin && userHasActiveAccess && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-slate-700 dark:text-slate-200">
                    <Laptop className="h-3 w-3 text-sky-500" />
                    {lang === 'en'
                      ? `Browsers Allowed: ${myQuotas.maxBrowsers}`
                      : `অনুমোদিত ব্রাউজার: ${myQuotas.maxBrowsers}টি`}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-slate-700 dark:text-slate-200">
                    <Layers className="h-3 w-3 text-emerald-500" />
                    {lang === 'en'
                      ? `Tabs Allowed: ${myQuotas.maxTabs}`
                      : `অনুমোদিত ট্যাব: ${myQuotas.maxTabs}টি`}
                  </span>
                  {subscription?.boundDeviceLabel && !myQuotas.allowMultiBrowser && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300 px-2 py-0.5">
                      {lang === 'en' ? 'Bound PC:' : 'বাইন্ড পিসি:'} {subscription.boundDeviceLabel}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && !isExtensionMode && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                <Lock className="h-3.5 w-3.5" />
                <span>
                  {lang === 'en' ? 'Strict Approval: Active' : 'কঠোর অ্যাডমিন অনুমোদন: চালু'}
                </span>
              </span>
            )}

            {normalizeDirectApkUrl(config.androidApkUrl) && (
              <a
                href={normalizeDirectApkUrl(config.androidApkUrl)}
                download
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {lang === 'en'
                    ? `Download Android App (.apk)`
                    : `এন্ড্রোয়েড অ্যাপ ডাউনলোড (.apk)`}
                </span>
              </a>
            )}

            {!isExtensionMode && user && userHasActiveAccess && (
              <button
                type="button"
                onClick={handleGenerateExtPass}
                disabled={generatingPass}
                title={
                  lang === 'en'
                    ? 'Generates a signed pass token to unlock the Chrome Extension popup with your active plan'
                    : 'আপনার অ্যাক্টিভ অ্যাকাউন্ট দিয়ে Chrome এক্সটেনশন আনলক করার নিরাপদ পাস কোড তৈরি করে'
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                <Puzzle className="h-3.5 w-3.5" />
                <span>
                  {generatingPass
                    ? lang === 'en'
                      ? 'Generating...'
                      : 'তৈরি হচ্ছে...'
                    : lang === 'en'
                    ? 'Copy Extension Pass'
                    : 'এক্সটেনশন পাস কপি করুন'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Generated Chrome Extension Access Pass Display */}
        {generatedExtPass && (
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/[0.07] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-sky-700 dark:text-sky-300">
                {lang === 'en'
                  ? 'Your Chrome Extension Access Pass (paste inside Extension popup to unlock)'
                  : 'আপনার Chrome Extension Access Pass (এক্সটেনশন পপআপে বসিয়ে আনলক করুন)'}
              </span>
              <button
                type="button"
                onClick={() => void copyWithFeedback(generatedExtPass, 'ext-pass')}
                className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
              >
                {copiedId === 'ext-pass' ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>
                  {copiedId === 'ext-pass'
                    ? lang === 'en'
                      ? 'Copied'
                      : 'কপি হয়েছে'
                    : lang === 'en'
                    ? 'Copy Pass'
                    : 'কপি'}
                </span>
              </button>
            </div>
            <div className="rounded-lg bg-slate-950/90 text-sky-300 p-2 text-[11px] font-mono break-all select-all">
              {generatedExtPass}
            </div>
          </div>
        )}

        {/* Regular Subscriber Key Renewal Box */}
        {!isAdmin && user && user.emailVerified && (
          <form
            onSubmit={handleRedeemRenewalKey}
            className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
          >
            <input
              type="text"
              value={renewKeyInput}
              onChange={(e) => setRenewKeyInput(normalizeLicenseKeyInput(e.target.value))}
              placeholder={
                lang === 'en'
                  ? 'Have a new License Key? SMP-XXXX-XXXX-XXXX'
                  : 'নতুন লাইসেন্স কী থাকলে লিখুন (SMP-XXXX-XXXX-XXXX)'
              }
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#08101C] px-3 py-2 text-xs font-mono uppercase"
            />
            <button
              type="submit"
              disabled={renewing || renewKeyInput.length < 8}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Redeem Key' : 'কী অ্যাক্টিভেট'}</span>
            </button>
          </form>
        )}

        {feedback && (
          <div
            className={`rounded-lg px-3.5 py-2.5 text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
              feedback.type === 'ok'
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/30'
            }`}
          >
            <span>{feedback.text}</span>
            {feedback.mailtoUrl && (
              <a
                href={feedback.mailtoUrl}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 px-3 py-1 text-[11px] font-bold text-white whitespace-nowrap shrink-0"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>{feedback.mailtoLabel || (lang === 'en' ? 'Send Email' : 'ইমেইল পাঠান')}</span>
              </a>
            )}
          </div>
        )}
      </section>

      {/* Admin Extension Mode Shortcut Card (only when unlocked via Extension Pass without Firebase Auth) */}
      {isAdmin && isExtensionMode && !user && (
        <section className="rounded-2xl border border-amber-500/35 bg-amber-500/[0.07] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <LayoutDashboard className="h-4 w-4" />
              <span>
                {lang === 'en'
                  ? 'Full Admin Dashboard Runs on the Web Console (or Sign In with Email)'
                  : 'সম্পূর্ণ অ্যাডমিন ড্যাশবোর্ড ওয়েব অ্যাপে (অথবা ইমেইল লগইনে) পরিচালিত হয়'}
              </span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {lang === 'en'
                ? 'To approve requests, generate license keys, edit packages, or grant Multi-Browser / Multi-Tab permissions, open the Web Admin Dashboard or sign into the extension with your verified Admin email.'
                : 'পেমেন্ট রিকোয়েস্ট অ্যাপ্রুভ, লাইসেন্স কী তৈরি, প্যাকেজ পরিবর্তন এবং মাল্টি-ব্রাউজার/মাল্টি-ট্যাব পারমিশন দিতে ওয়েব অ্যাডমিন ড্যাশবোর্ড খুলুন অথবা আপনার ভেরিফাইড অ্যাডমিন ইমেইল দিয়ে লগইন করুন।'}
            </p>
          </div>
          <a
            href="https://ais-pre-2dbncrn7wj7ufgxnr5pyhz-984495279464.asia-southeast1.run.app"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 whitespace-nowrap shrink-0"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>{lang === 'en' ? 'Open Web Admin Dashboard' : 'ওয়েব অ্যাডমিন ড্যাশবোর্ড খুলুন'}</span>
          </a>
        </section>
      )}

      {/* Admin Full Management Workspace */}
      {isAdmin && user && user.emailVerified && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1320] overflow-hidden shadow-xs">
          {/* Modern Executive Workspace Header & Segmented Navigation */}
          <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#09101C] px-5 pt-5 pb-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-50">
                    {lang === 'en' ? 'Admin Control Center' : 'অ্যাডমিন কন্ট্রোল সেন্টার'}
                  </h3>
                  <span className="inline-flex items-center rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    v{currentVersion}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>
                    {lang === 'en'
                      ? `${activeSubCount} active subscribers`
                      : `${activeSubCount} সক্রিয় সাবস্ক্রাইবার`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={pendingCount > 0 ? 'font-semibold text-rose-600 dark:text-rose-400' : ''}>
                    {lang === 'en'
                      ? `${pendingCount} pending requests`
                      : `${pendingCount} পেন্ডিং রিকোয়েস্ট`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {lang === 'en'
                      ? `${activeKeyCount} unused keys`
                      : `${activeKeyCount} অব্যবহৃত কী`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {lang === 'en'
                      ? `৳${approvedRevenueBdt.toLocaleString()} approved`
                      : `৳${approvedRevenueBdt.toLocaleString()} অনুমোদিত আয়`}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void loadAdminData()}
                disabled={loadingAdmin}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1828] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingAdmin ? 'animate-spin' : ''}`} />
                <span>{lang === 'en' ? 'Refresh' : 'রিফ্রেশ'}</span>
              </button>
            </div>

            {/* Standard Modern 7-Tab Bordered Navigation Cards */}
            <div
              role="tablist"
              aria-label={lang === 'en' ? 'Admin sections' : 'অ্যাডমিন মেনু'}
              className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5"
            >
              {(
                [
                  {
                    id: 'overview' as const,
                    label: lang === 'en' ? 'Dashboard Overview' : 'ড্যাশবোর্ড ওভারভিউ',
                    sub: lang === 'en' ? 'Live metrics' : 'সারাংশ ও স্ট্যাটাস',
                    icon: LayoutDashboard,
                    accentBar: 'bg-amber-500',
                    activeBorder: 'border-amber-500/75 dark:border-amber-400/70',
                    iconColor: 'text-amber-600 dark:text-amber-400',
                    count: null as number | null,
                    alert: false,
                  },
                  {
                    id: 'requests' as const,
                    label: lang === 'en' ? 'Requests' : 'রিকোয়েস্ট',
                    sub: lang === 'en' ? 'Payments & trials' : 'পেমেন্ট ও ট্রায়াল',
                    icon: Clock,
                    accentBar: 'bg-emerald-500',
                    activeBorder: 'border-emerald-500/75 dark:border-emerald-400/70',
                    iconColor: 'text-emerald-600 dark:text-emerald-400',
                    count: pendingCount,
                    alert: pendingCount > 0,
                  },
                  {
                    id: 'subscribers' as const,
                    label: lang === 'en' ? 'Subscribers & Permissions' : 'সাবস্ক্রাইবার ও পারমিশন',
                    sub: lang === 'en' ? 'Devices & limits' : 'ইউজার ও ব্রাউজার সীমা',
                    icon: Users,
                    accentBar: 'bg-sky-500',
                    activeBorder: 'border-sky-500/75 dark:border-sky-400/70',
                    iconColor: 'text-sky-600 dark:text-sky-400',
                    count: activeSubCount,
                    alert: false,
                  },
                  {
                    id: 'keys' as const,
                    label: lang === 'en' ? 'License Keys' : 'লাইসেন্স কী',
                    sub: lang === 'en' ? 'Generate & revoke' : 'কী তৈরি ও নিয়ন্ত্রণ',
                    icon: KeyRound,
                    accentBar: 'bg-indigo-500',
                    activeBorder: 'border-indigo-500/75 dark:border-indigo-400/70',
                    iconColor: 'text-indigo-600 dark:text-indigo-400',
                    count: activeKeyCount,
                    alert: false,
                  },
                  {
                    id: 'config' as const,
                    label: lang === 'en' ? 'Packages & Payment' : 'প্যাকেজ ও পেমেন্ট',
                    sub: lang === 'en' ? 'Plans, banks & APK' : 'প্ল্যান, ব্যাংক ও APK',
                    icon: Sliders,
                    accentBar: 'bg-teal-500',
                    activeBorder: 'border-teal-500/75 dark:border-teal-400/70',
                    iconColor: 'text-teal-600 dark:text-teal-400',
                    count: enabledPackagesCount,
                    alert: false,
                  },
                  {
                    id: 'broadcast' as const,
                    label: lang === 'en' ? 'Notice & Audit' : 'নোটিশ ও অডিট লগ',
                    sub: lang === 'en' ? 'Broadcast & logs' : 'লাইভ বার্তা ও রেকর্ড',
                    icon: Megaphone,
                    accentBar: 'bg-rose-500',
                    activeBorder: 'border-rose-500/75 dark:border-rose-400/70',
                    iconColor: 'text-rose-600 dark:text-rose-400',
                    count: config.broadcastActive ? 1 : null,
                    alert: Boolean(config.broadcastActive),
                  },
                  {
                    id: 'shortcuts' as const,
                    label: lang === 'en' ? 'Shortcut Keys' : 'শর্টকাট কী',
                    sub: lang === 'en' ? 'All hotkeys list' : 'সকল শর্টকাট তালিকা',
                    icon: Keyboard,
                    accentBar: 'bg-violet-500',
                    activeBorder: 'border-violet-500/75 dark:border-violet-400/70',
                    iconColor: 'text-violet-600 dark:text-violet-400',
                    count: 10,
                    alert: false,
                  },
                ] as const
              ).map((tab) => {
                const active = adminTab === tab.id;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setAdminTab(tab.id)}
                    className={`relative flex flex-col justify-between gap-2 rounded-xl border px-3.5 py-3 text-left transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      active
                        ? `${tab.activeBorder} bg-white dark:bg-[#121F34] text-slate-900 dark:text-white shadow-sm`
                        : 'border-slate-300/90 dark:border-slate-700/80 bg-white/80 dark:bg-[#0C1626] text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-500 hover:bg-white dark:hover:bg-[#111D30] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border shrink-0 ${
                          active
                            ? 'border-slate-300/90 dark:border-slate-600 bg-slate-50 dark:bg-[#0A1320]'
                            : 'border-slate-200 dark:border-slate-700/80 bg-slate-100/80 dark:bg-slate-800/70'
                        }`}
                      >
                        <Icon className={`h-3.5 w-3.5 ${tab.iconColor}`} />
                      </span>
                      {tab.count !== null && (
                        <span
                          className={`text-xs font-bold tabular-nums px-1.5 py-0.5 rounded-md ${
                            tab.alert
                              ? 'bg-rose-600 text-white'
                              : active
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                              : 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {tab.count}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug truncate">
                        {tab.label}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                        {tab.sub}
                      </div>
                    </div>
                    {active && (
                      <span
                        className={`absolute inset-x-3 bottom-0 h-[2.5px] rounded-full ${tab.accentBar}`}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-5 space-y-5">
          {/* Tab 0: Admin Dashboard Overview */}
          {adminTab === 'overview' && (
            <div className="space-y-5">
              {/* Executive 4-Column Bordered KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setAdminTab('subscribers')}
                  className="rounded-xl border border-slate-300/85 dark:border-slate-700/80 bg-slate-50/60 dark:bg-[#08101C] p-4 text-left hover:border-emerald-500/60 hover:bg-white dark:hover:bg-[#0E192B] transition-colors cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {lang === 'en' ? 'Active Subscribers' : 'সক্রিয় সাবস্ক্রাইবার'}
                    </span>
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1828] text-emerald-600 dark:text-emerald-400">
                      <Users className="h-4 w-4" />
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">
                      {activeSubCount}
                    </span>
                    <span className="text-xs font-medium text-slate-500 tabular-nums">
                      / {subscribers.length} {lang === 'en' ? 'total' : 'মোট'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {suspendedSubCount > 0
                      ? lang === 'en'
                        ? `${suspendedSubCount} suspended · ${multiDeviceSubCount} multi-device`
                        : `${suspendedSubCount} সাসপেন্ড · ${multiDeviceSubCount} মাল্টি-ডিভাইস`
                      : lang === 'en'
                      ? `${multiDeviceSubCount} multi-browser · ${activeTrialCount} trial`
                      : `${multiDeviceSubCount} মাল্টি-ডিভাইস · ${activeTrialCount} ট্রায়াল`}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setAdminTab('requests')}
                  className="rounded-xl border border-slate-300/85 dark:border-slate-700/80 bg-slate-50/60 dark:bg-[#08101C] p-4 text-left hover:border-amber-500/60 hover:bg-white dark:hover:bg-[#0E192B] transition-colors cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {lang === 'en' ? 'Pending Requests' : 'পেন্ডিং রিকোয়েস্ট'}
                    </span>
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1828] text-amber-600 dark:text-amber-400">
                      <Clock className="h-4 w-4" />
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span
                      className={`text-2xl font-bold tracking-tight tabular-nums ${
                        pendingCount > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-900 dark:text-slate-50'
                      }`}
                    >
                      {pendingCount}
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      {lang === 'en' ? 'awaiting review' : 'যাচাইয়ের অপেক্ষায়'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 tabular-nums truncate">
                    <TrendingUp className="h-3 w-3 text-emerald-500 shrink-0" />
                    <span>
                      {lang === 'en'
                        ? `Approved: ৳${approvedRevenueBdt.toLocaleString()}`
                        : `অনুমোদিত আয়: ৳${approvedRevenueBdt.toLocaleString()}`}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setAdminTab('keys')}
                  className="rounded-xl border border-slate-300/85 dark:border-slate-700/80 bg-slate-50/60 dark:bg-[#08101C] p-4 text-left hover:border-indigo-500/60 hover:bg-white dark:hover:bg-[#0E192B] transition-colors cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {lang === 'en' ? 'License Keys' : 'লাইসেন্স কী'}
                    </span>
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1828] text-indigo-600 dark:text-indigo-400">
                      <KeyRound className="h-4 w-4" />
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">
                      {activeKeyCount}
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      {lang === 'en' ? 'available' : 'অব্যবহৃত'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                    {lang === 'en'
                      ? `${redeemedKeyCount} redeemed · ${licenseKeys.length} generated`
                      : `${redeemedKeyCount} ব্যবহৃত · মোট ${licenseKeys.length}টি তৈরি`}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setAdminTab('config')}
                  className="rounded-xl border border-slate-300/85 dark:border-slate-700/80 bg-slate-50/60 dark:bg-[#08101C] p-4 text-left hover:border-sky-500/60 hover:bg-white dark:hover:bg-[#0E192B] transition-colors cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {lang === 'en' ? 'Live Packages' : 'চালু প্যাকেজ'}
                    </span>
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1828] text-sky-600 dark:text-sky-400">
                      <Package className="h-4 w-4" />
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">
                      {enabledPackagesCount}
                    </span>
                    <span className="text-xs font-medium text-slate-500 tabular-nums">
                      / {config.packages.length} {lang === 'en' ? 'plans' : 'প্ল্যান'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {expiringSoonSubs.length > 0
                      ? lang === 'en'
                        ? `${expiringSoonSubs.length} expiring within 7d`
                        : `${expiringSoonSubs.length} জনের মেয়াদ ৭ দিনে শেষ`
                      : lang === 'en'
                      ? 'Default: 1 PC · 1 Browser · 1 Tab'
                      : 'ডিফল্ট: ১ পিসি · ১ ব্রাউজার · ১ ট্যাব'}
                  </div>
                </button>
              </div>

              {/* Monthly Subscription Revenue & Active User Analytics Chart */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#08101C] overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-emerald-500 shrink-0" />
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {lang === 'en'
                          ? 'Monthly Subscription Revenue & Active Users (Last 6 Months)'
                          : 'মাসিক সাবস্ক্রিপশন আয় ও সক্রিয় ইউজার চার্ট (গত ৬ মাস)'}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {lang === 'en'
                          ? 'Computed live from approved payment requests and subscriber status'
                          : 'অনুমোদিত পেমেন্ট রিকোয়েস্ট ও সাবস্ক্রাইবার স্ট্যাটাস থেকে লাইভ হিসাব'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                    <span className="text-slate-600 dark:text-slate-300">
                      {lang === 'en' ? 'This Month:' : 'এই মাস:'}{' '}
                      <strong className="text-emerald-600 dark:text-emerald-400">
                        ৳{monthlySubAnalytics.currentMonthRevenue.toLocaleString()}
                      </strong>
                    </span>
                    <span className="text-slate-600 dark:text-slate-300">
                      {lang === 'en' ? '6M Total:' : '৬ মাস মোট:'}{' '}
                      <strong className="text-slate-900 dark:text-slate-100">
                        ৳{monthlySubAnalytics.total6mRevenue.toLocaleString()}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
                  {/* 6-Month Approved Payment Revenue Bars */}
                  <div className="lg:col-span-7 p-4">
                    {monthlySubAnalytics.total6mRevenue === 0 ? (
                      <div className="h-36 flex items-center justify-center text-xs text-slate-400 dark:text-slate-500 text-center px-4">
                        {lang === 'en'
                          ? 'Approved payment revenue bars will populate automatically as requests are approved.'
                          : 'পেমেন্ট রিকোয়েস্ট অনুমোদন হলে গত ৬ মাসের আয়ের চার্ট এখানে স্বয়ংক্রিয়ভাবে দেখা যাবে।'}
                      </div>
                    ) : (
                      <div className="h-36 flex items-end justify-between gap-2 pt-3">
                        {monthlySubAnalytics.months.map((m) => {
                          const pct = Math.round(
                            (m.revenue / monthlySubAnalytics.maxRevenue) * 100
                          );
                          return (
                            <div
                              key={m.key}
                              title={`${m.label}: ৳${m.revenue.toLocaleString()} (${m.count} ${lang === 'en' ? 'approved' : 'অনুমোদিত'})`}
                              className="flex-1 flex flex-col items-center gap-1"
                            >
                              <span className="text-[10px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                                {m.revenue > 0
                                  ? m.revenue >= 1000
                                    ? `৳${(m.revenue / 1000).toFixed(1)}k`
                                    : `৳${m.revenue}`
                                  : '৳0'}
                              </span>
                              <div className="w-full h-20 flex items-end justify-center">
                                <div
                                  className="w-6 max-w-full rounded-t-sm bg-emerald-500 dark:bg-emerald-400 transition-all"
                                  style={{height: `${m.revenue > 0 ? Math.max(8, pct) : 3}%`}}
                                />
                              </div>
                              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-full">
                                {m.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Subscriber Status Breakdown */}
                  <div className="lg:col-span-5 p-4 space-y-2.5 flex flex-col justify-center">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {lang === 'en' ? 'Subscriber Health Breakdown' : 'সাবস্ক্রাইবার স্ট্যাটাস বিভাজন'}
                    </div>
                    {[
                      {
                        label: lang === 'en' ? 'Active Paid' : 'সক্রিয় পেইড',
                        count: monthlySubAnalytics.activePaidCount,
                        bar: 'bg-emerald-500',
                        text: 'text-emerald-600 dark:text-emerald-400',
                      },
                      {
                        label: lang === 'en' ? 'Active Trial' : 'সক্রিয় ট্রায়াল',
                        count: activeTrialCount,
                        bar: 'bg-indigo-500',
                        text: 'text-indigo-600 dark:text-indigo-400',
                      },
                      {
                        label: lang === 'en' ? 'Expiring ≤ 72h' : '৩ দিনে মেয়াদ শেষ',
                        count: monthlySubAnalytics.expiring72hCount,
                        bar: 'bg-amber-500',
                        text: 'text-amber-600 dark:text-amber-400',
                      },
                      {
                        label: lang === 'en' ? 'Expired' : 'মেয়াদোত্তীর্ণ',
                        count: monthlySubAnalytics.expiredSubCount,
                        bar: 'bg-slate-400',
                        text: 'text-slate-600 dark:text-slate-400',
                      },
                      {
                        label: lang === 'en' ? 'Suspended' : 'স্থগিত',
                        count: suspendedSubCount,
                        bar: 'bg-rose-500',
                        text: 'text-rose-600 dark:text-rose-400',
                      },
                    ].map((row) => {
                      const total = Math.max(1, subscribers.length);
                      const widthPct = Math.round((row.count / total) * 100);
                      return (
                        <div key={row.label} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-600 dark:text-slate-300 font-medium">
                              {row.label}
                            </span>
                            <span className={`font-mono font-bold tabular-nums ${row.text}`}>
                              {row.count}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${row.bar}`}
                              style={{width: `${row.count > 0 ? Math.max(4, widthPct) : 0}%`}}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Outdated Extension Version Alert Card (Overview) */}
              {outdatedExtSubs.length > 0 && (
                <div className="rounded-xl border border-amber-500/50 bg-amber-500/10 dark:bg-amber-950/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300 shrink-0">
                      <AlertTriangle className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                        {lang === 'en'
                          ? `${outdatedExtSubs.length} subscriber(s) still running an older extension version (< v${currentVersion})`
                          : `${outdatedExtSubs.length} জন সাবস্ক্রাইবার এখনো পুরোনো ভার্সনের এক্সটেনশন (< v${currentVersion}) চালাচ্ছেন`}
                      </div>
                      <p className="text-[11px] text-amber-800/85 dark:text-amber-300/85 truncate">
                        {outdatedExtSubs
                          .slice(0, 4)
                          .map((s) => `${s.displayName || s.email} (v${s.lastExtVersion})`)
                          .join(', ')}
                        {outdatedExtSubs.length > 4 ? ` +${outdatedExtSubs.length - 4}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void copyOutdatedUpdateNotice()}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/50 bg-white/80 dark:bg-[#0D1624] px-2.5 py-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-500/15 cursor-pointer"
                    >
                      {copiedId === 'upd-bulk' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{lang === 'en' ? 'Copy Notice' : 'আপডেট মেসেজ কপি'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVersionFilter('outdated');
                        setAdminTab('subscribers');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-slate-950 cursor-pointer"
                    >
                      <span>{lang === 'en' ? 'View List' : 'তালিকা দেখুন'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Clean Quick Command Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {[
                  {
                    tab: 'keys' as const,
                    icon: KeyRound,
                    iconTint: 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10',
                    title: lang === 'en' ? 'Generate License Key' : 'নতুন লাইসেন্স কী বানান',
                    sub: lang === 'en' ? 'Custom days, browsers & tabs' : 'মেয়াদ, ব্রাউজার ও ট্যাব সেট করুন',
                  },
                  {
                    tab: 'requests' as const,
                    icon: CheckCircle2,
                    iconTint: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
                    title: lang === 'en' ? 'Review Requests' : 'রিকোয়েস্ট যাচাই করুন',
                    sub:
                      lang === 'en'
                        ? `${pendingCount} waiting for approval`
                        : `${pendingCount}টি অনুমোদনের অপেক্ষায়`,
                  },
                  {
                    tab: 'subscribers' as const,
                    icon: Laptop,
                    iconTint: 'text-sky-600 dark:text-sky-400 bg-sky-500/10',
                    title: lang === 'en' ? 'Browser & Tab Limits' : 'ব্রাউজার ও ট্যাব পারমিশন',
                    sub: lang === 'en' ? 'Grant multi-tab or reset PC' : 'মাল্টি-ট্যাব দিন বা পিসি রিসেট',
                  },
                  {
                    tab: 'config' as const,
                    icon: Sliders,
                    iconTint: 'text-teal-600 dark:text-teal-400 bg-teal-500/10',
                    title: lang === 'en' ? 'Packages & Payment' : 'প্যাকেজ ও পেমেন্ট মাধ্যম',
                    sub: lang === 'en' ? 'Edit plans, banks & APK link' : 'প্ল্যান, ব্যাংক ও APK পরিবর্তন',
                  },
                ].map((action) => {
                  const Icon = action.icon;
                  return (
                    <button
                      key={action.tab}
                      type="button"
                      onClick={() => setAdminTab(action.tab)}
                      className="group flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1726] hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/80 dark:hover:bg-[#121F33] px-3.5 py-3 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg shrink-0 ${action.iconTint}`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {action.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {action.sub}
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 group-hover:translate-x-0.5 transition-transform duration-150 shrink-0" />
                    </button>
                  );
                })}
              </div>

              {/* 2-Column Live Operations Overview */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Left: Pending Approval, Trial & Payment Requests */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#08101C] overflow-hidden flex flex-col">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1422] px-4 py-3">
                    <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                      <Clock className="h-3.5 w-3.5 text-amber-500" />
                      <span>
                        {lang === 'en'
                          ? 'Pending Approvals, Trials & Payments'
                          : 'পেন্ডিং অনুমোদন, ট্রায়াল ও পেমেন্ট'}
                      </span>
                    </h4>
                    <button
                      type="button"
                      onClick={() => setAdminTab('requests')}
                      className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      {lang === 'en' ? 'View All' : 'সব দেখুন'}
                    </button>
                  </div>

                  {pendingRequests.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'en'
                        ? 'All caught up — new user logins & requests appear here live.'
                        : 'বর্তমানে কোনো পেন্ডিং রিকোয়েস্ট নেই। নতুন ইউজার লগইন করলে সাথে সাথে এখানে দেখাবে।'}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
                      {pendingRequests.slice(0, 10).map((reqItem) => {
                        const defTrialVal = config.defaultAdminTrialValue || 24;
                        const defTrialUnit = config.defaultAdminTrialUnit || 'hours';
                        return (
                          <div
                            key={reqItem.id}
                            className="px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 hover:bg-slate-50/60 dark:hover:bg-white/[0.02] transition-colors"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                {renderRequestTypeBadge(reqItem)}
                                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                  {reqItem.displayName || reqItem.email}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono truncate tabular-nums">
                                {reqItem.email}
                                {reqItem.requestType !== 'login_approval' &&
                                  reqItem.requestType !== 'trial_request' && (
                                    <>
                                      {' · '}৳{reqItem.amountBdt} · TrxID:{' '}
                                      <span className="text-slate-800 dark:text-slate-200 font-semibold">
                                        {reqItem.transactionId}
                                      </span>
                                    </>
                                  )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleGrantTrialForRequest(reqItem, defTrialVal, defTrialUnit)
                                }
                                title={
                                  lang === 'en'
                                    ? `Grant ${formatDurationLabel(defTrialVal, defTrialUnit, 'en')} Trial`
                                    : `${formatDurationLabel(defTrialVal, defTrialUnit, 'bn')} ট্রায়াল দিন`
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                              >
                                <Timer className="h-3 w-3" />
                                <span>
                                  {formatDurationLabel(defTrialVal, defTrialUnit, lang)}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleApproveRequest(reqItem)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                <span>{lang === 'en' ? 'Approve' : 'অনুমোদন'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRejectRequest(reqItem)}
                                aria-label={lang === 'en' ? 'Reject request' : 'বাতিল'}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-2 py-1.5 text-[11px] font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
                              >
                                <XCircle className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Right: Expiring Soon Alerts + Live Packages Snapshot */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#08101C] overflow-hidden flex flex-col">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1422] px-4 py-3">
                    <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                      <span>
                        {lang === 'en'
                          ? 'Expiring Within 7 Days'
                          : '৭ দিনের মধ্যে মেয়াদ শেষ হবে'}
                      </span>
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        setExpiryFilter(expiringSoonSubs.length > 0 ? 'expiring_7d' : 'all');
                        setAdminTab('subscribers');
                      }}
                      className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      {lang === 'en' ? 'Manage Users' : 'সব ইউজার'}
                    </button>
                  </div>

                  {expiringSoonSubs.length === 0 ? (
                    <div className="px-4 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'en'
                        ? 'No active subscribers expiring in the next 7 days.'
                        : 'আগামী ৭ দিনে কারো সাবস্ক্রিপশন শেষ হচ্ছে না।'}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
                      {expiringSoonSubs.slice(0, 3).map((sub) => (
                        <div
                          key={sub.uid}
                          className="px-4 py-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                {sub.displayName || sub.email}
                              </span>
                              {sub.isTrial && (
                                <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                                  · TRIAL
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold tabular-nums">
                              {formatRemainingTime(sub.expiresAtMs, lang, nowMs)} ·{' '}
                              {formatShortDate(sub.expiresAtMs, lang)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <a
                              href={buildExpiryReminderWhatsAppUrl(sub)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={lang === 'en' ? 'Send WhatsApp renewal reminder' : 'হোয়াটসঅ্যাপ রিমাইন্ডার পাঠান'}
                              className="inline-flex items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 p-1.5 text-emerald-700 dark:text-emerald-300"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                            <a
                              href={buildExpiryReminderMailtoUrl(sub)}
                              title={lang === 'en' ? 'Send Email renewal reminder' : 'ইমেইল রিমাইন্ডার পাঠান'}
                              className="inline-flex items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 p-1.5 text-sky-700 dark:text-sky-300"
                            >
                              <Mail className="h-3.5 w-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => void handleExtendSubscriber(sub, 7)}
                              className="rounded-lg border border-emerald-500/45 bg-emerald-500/12 hover:bg-emerald-500/20 px-2 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 shrink-0 cursor-pointer"
                            >
                              +7d
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleExtendSubscriber(sub, 30)}
                              className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-white shrink-0 cursor-pointer"
                            >
                              +30d
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Quick CSV / Excel Business Reports Strip */}
                  <div className="border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-slate-50/50 dark:bg-[#09121F]">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      {lang === 'en' ? 'Excel / CSV Reports:' : 'এক্সেল / CSV রিপোর্ট:'}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleExportSubscribersCsv}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:border-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <Download className="h-3 w-3 text-emerald-500" />
                        <span>{lang === 'en' ? 'Subscribers CSV' : 'সাবস্ক্রাইবার CSV'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportRevenueCsv}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:border-sky-500 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <Download className="h-3 w-3 text-sky-500" />
                        <span>{lang === 'en' ? 'Revenue CSV' : 'আয় / পেমেন্ট CSV'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Active Packages Snapshot */}
                  <div className="border-t border-slate-200 dark:border-slate-800 mt-auto">
                    <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50/70 dark:bg-[#0B1422] border-b border-slate-200/70 dark:border-slate-800/80">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        {lang === 'en' ? 'Active Packages Snapshot' : 'চালু প্যাকেজসমূহ'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setAdminTab('config')}
                        className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                      >
                        {lang === 'en' ? 'Customize' : 'পরিবর্তন করুন'}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/70 dark:divide-slate-800/80">
                      {config.packages
                        .filter((p) => p.enabled !== false)
                        .slice(0, 4)
                        .map((pkg) => (
                          <div
                            key={pkg.id}
                            className="px-4 py-2.5 flex items-center justify-between gap-2 border-b border-slate-200/50 dark:border-slate-800/60"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                {lang === 'en' ? pkg.nameEn : pkg.nameBn}
                              </div>
                              <div className="text-[10.5px] text-slate-500 tabular-nums">
                                {pkg.durationDays}d · {pkg.maxBrowsers}B / {pkg.maxTabs}T
                              </div>
                            </div>
                            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                              ৳{pkg.priceBdt.toLocaleString()}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Admin Complete Operations Guide Card */}
              <div className="rounded-xl border border-slate-300/85 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#08101C] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {lang === 'en'
                        ? 'Admin Complete Operations Guide (5-Step Control)'
                        : 'অ্যাডমিন সম্পূর্ণ পরিচালনা গাইড (৫ ধাপে নিয়ন্ত্রণ)'}
                    </h4>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {lang === 'en'
                      ? 'Applies live to Web & Chrome Extension users'
                      : 'ওয়েব ও ক্রোম এক্সটেনশন — উভয় ইউজারের জন্য লাইভ কাজ করে'}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2.5 text-[11px]">
                  {[
                    {
                      step: '১',
                      tab: 'requests' as const,
                      title: lang === 'en' ? 'Approve Requests' : 'রিকোয়েস্ট অনুমোদন',
                      desc:
                        lang === 'en'
                          ? 'New web/extension signups, trials & payments arrive live. Approve in 1 click (sends email) or set custom minutes/hours/days trial.'
                          : 'ওয়েব বা এক্সটেনশন থেকে নতুন লগইন, ট্রায়াল ও পেমেন্ট রিকোয়েস্ট লাইভ আসে। ১ ক্লিকে অনুমোদন (ইমেইলসহ) বা মিনিট/ঘণ্টা/দিনের ট্রায়াল দিন।',
                    },
                    {
                      step: '২',
                      tab: 'subscribers' as const,
                      title: lang === 'en' ? 'Users & Limits' : 'ইউজার ও সীমা',
                      desc:
                        lang === 'en'
                          ? 'Extend days, allow Multi-Browser / Multi-Tab quotas, reset PC binding, suspend, or delete any user.'
                          : 'মেয়াদ বাড়ান, মাল্টি-ব্রাউজার ও মাল্টি-ট্যাব পারমিশন দিন, পিসি লক রিসেট করুন, স্থগিত বা ডিলিট করুন।',
                    },
                    {
                      step: '৩',
                      tab: 'keys' as const,
                      title: lang === 'en' ? 'License Keys' : 'লাইসেন্স কী',
                      desc:
                        lang === 'en'
                          ? 'Generate custom keys (paid or trial, optional email lock, browser/tab limits) and revoke unused keys anytime.'
                          : 'কাস্টম মেয়াদ, ট্রায়াল বা ব্রাউজার/ট্যাব লিমিটসহ কী বানিয়ে কপি করে দিন অথবা বাতিল করুন।',
                    },
                    {
                      step: '৪',
                      tab: 'config' as const,
                      title: lang === 'en' ? 'Packages & Banks' : 'প্যাকেজ ও ব্যাংক',
                      desc:
                        lang === 'en'
                          ? 'Add/edit packages, update bKash/Nagad & multiple Bank accounts, and set WhatsApp & Android APK link.'
                          : 'প্যাকেজ তৈরি/পরিবর্তন, বিকাশ/নগদ ও একাধিক ব্যাংক অ্যাকাউন্ট এড/ডিলিট এবং APK লিংক সেট করুন।',
                    },
                    {
                      step: '৫',
                      tab: 'config' as const,
                      title: lang === 'en' ? 'Version Updates' : 'ভার্সন আপডেট',
                      desc:
                        lang === 'en'
                          ? 'Publish +1 sequential version updates (0→1→2→3) to notify every panel and update version labels automatically.'
                          : 'এক ক্লিকে পরবর্তী ভার্সন (+১) প্রকাশ করুন — প্রতিটি প্যানেলে নোটিফিকেশন যাবে ও ভার্সন বদলে যাবে।',
                    },
                  ].map((item) => (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => setAdminTab(item.tab)}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] hover:border-emerald-500/50 p-3 text-left transition-colors cursor-pointer space-y-1"
                    >
                      <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-slate-100">
                        <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-extrabold">
                          {item.step}
                        </span>
                        <span className="truncate">{item.title}</span>
                      </div>
                      <p className="text-[10.5px] leading-relaxed text-slate-600 dark:text-slate-400">
                        {item.desc}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Tab 1: Live Login Approvals, Trial Requests & Payment Requests */}
          {adminTab === 'requests' && (
            <div className="space-y-3">
              {requests.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
                  {lang === 'en'
                    ? 'No requests yet. Whenever any new user logs in or requests a trial/package, it will appear here in real time.'
                    : 'এখনো কোনো রিকোয়েস্ট আসেনি। যেকোনো নতুন ইউজার লগইন করলে বা ট্রায়াল/প্যাকেজ চাইলে সাথে সাথে এখানে দেখাবে।'}
                </div>
              ) : (
                requests.map((reqItem) => {
                  const reqDays =
                    reqItem.durationDays && reqItem.durationDays > 0
                      ? reqItem.durationDays
                      : PLAN_DURATION_DAYS[reqItem.planId] || 30;
                  const reqBrowsers = reqItem.maxBrowsers || 1;
                  const reqTabs = reqItem.maxTabs || 1;
                  const isPaymentReq =
                    reqItem.requestType !== 'login_approval' &&
                    reqItem.requestType !== 'trial_request';
                  const trialDraft = getReqTrialDraft(reqItem.id);

                  return (
                    <div
                      key={reqItem.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#08101C] p-4 space-y-3"
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {renderRequestTypeBadge(reqItem)}
                            <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                              {reqItem.displayName || reqItem.email}
                            </span>
                            <span className="font-mono text-xs text-slate-500">{reqItem.email}</span>
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                                reqItem.status === 'approved'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : reqItem.status === 'rejected'
                                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {reqItem.status}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                            {isPaymentReq ? (
                              <>
                                <span>
                                  Package: <strong>{reqItem.planName || reqItem.planId}</strong> (
                                  {reqDays}d · ৳{reqItem.amountBdt.toLocaleString()})
                                </span>
                                <span>
                                  {reqBrowsers}B / {reqTabs}T
                                </span>
                                <span>
                                  {getPaymentMethodLabel(
                                    reqItem.paymentMethod,
                                    config.paymentMethods,
                                    lang
                                  )}{' '}
                                  · TrxID:{' '}
                                  <strong className="font-mono">{reqItem.transactionId}</strong>
                                </span>
                              </>
                            ) : (
                              <span>
                                <strong>{reqItem.planName || reqItem.planId}</strong>
                              </span>
                            )}
                            {reqItem.phone && (
                              <span>
                                Phone: <strong className="font-mono">{reqItem.phone}</strong>
                              </span>
                            )}
                          </div>
                          {reqItem.note && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Note: {reqItem.note}
                            </p>
                          )}
                          {reqItem.adminNote && reqItem.status !== 'pending' && (
                            <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                              Admin: {reqItem.adminNote}
                            </p>
                          )}
                        </div>

                        {reqItem.status === 'pending' && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleApproveRequest(reqItem)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>
                                {lang === 'en'
                                  ? `Approve (${reqDays}d)`
                                  : `পূর্ণ অনুমোদন (${reqDays} দিন)`}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRejectRequest(reqItem)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-2 text-xs font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>{lang === 'en' ? 'Reject' : 'বাতিল'}</span>
                            </button>
                          </div>
                        )}
                        {reqItem.status === 'approved' && reqItem.email && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={sendingEmailReqId === reqItem.id}
                              onClick={() => void handleManualResendApprovalEmail(reqItem)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 hover:bg-sky-500/20 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Mail className="h-3.5 w-3.5" />
                              <span>
                                {sendingEmailReqId === reqItem.id
                                  ? lang === 'en'
                                    ? 'Sending...'
                                    : 'পাঠানো হচ্ছে...'
                                  : lang === 'en'
                                  ? 'Send Email Receipt'
                                  : 'ইমেইল রিসিট পাঠান'}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Inline Experimental Timed Trial Approval Bar (Minutes / Hours / Days) */}
                      {reqItem.status === 'pending' && (
                        <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
                          <span className="inline-flex items-center gap-1 font-bold text-indigo-700 dark:text-indigo-300">
                            <FlaskConical className="h-3.5 w-3.5" />
                            <span>
                              {lang === 'en' ? 'Grant Experimental Trial:' : 'পরীক্ষামূলক অ্যাক্সেস:'}
                            </span>
                          </span>

                          <div className="flex flex-wrap items-center gap-1">
                            {TRIAL_QUICK_PRESETS.map((preset) => {
                              const selected =
                                trialDraft.value === preset.value &&
                                trialDraft.unit === preset.unit;
                              return (
                                <button
                                  key={`${preset.value}-${preset.unit}`}
                                  type="button"
                                  onClick={() =>
                                    setReqTrialDrafts((prev) => ({
                                      ...prev,
                                      [reqItem.id]: {value: preset.value, unit: preset.unit},
                                    }))
                                  }
                                  className={`rounded-md px-2 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                                    selected
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-white dark:bg-[#0D1624] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                                  }`}
                                >
                                  {lang === 'en' ? preset.labelEn : preset.labelBn}
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex items-center gap-1.5 ml-auto">
                            <input
                              type="number"
                              min={1}
                              max={365}
                              value={trialDraft.value}
                              onChange={(e) =>
                                setReqTrialDrafts((prev) => ({
                                  ...prev,
                                  [reqItem.id]: {
                                    ...trialDraft,
                                    value: Math.max(1, Math.min(365, Number(e.target.value) || 1)),
                                  },
                                }))
                              }
                              aria-label="Trial duration value"
                              className="w-16 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-1 text-xs font-mono text-center"
                            />
                            <select
                              value={trialDraft.unit}
                              onChange={(e) =>
                                setReqTrialDrafts((prev) => ({
                                  ...prev,
                                  [reqItem.id]: {
                                    ...trialDraft,
                                    unit: e.target.value as TrialDurationUnit,
                                  },
                                }))
                              }
                              aria-label="Trial duration unit"
                              className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-1 text-xs font-semibold"
                            >
                              <option value="minutes">{lang === 'en' ? 'Minutes' : 'মিনিট'}</option>
                              <option value="hours">{lang === 'en' ? 'Hours' : 'ঘণ্টা'}</option>
                              <option value="days">{lang === 'en' ? 'Days' : 'দিন'}</option>
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                void handleGrantTrialForRequest(
                                  reqItem,
                                  trialDraft.value,
                                  trialDraft.unit
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer whitespace-nowrap"
                            >
                              <Timer className="h-3.5 w-3.5" />
                              <span>
                                {lang === 'en'
                                  ? `Grant ${formatDurationLabel(trialDraft.value, trialDraft.unit, 'en')} Trial`
                                  : `${formatDurationLabel(trialDraft.value, trialDraft.unit, 'bn')} ট্রায়াল দিন`}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Tab 2: Subscribers & Multi-Browser / Multi-Tab Permission Controls */}
          {adminTab === 'subscribers' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    lang === 'en'
                      ? 'Search subscriber by email, name, or package...'
                      : 'ইমেইল, নাম বা প্যাকেজ দিয়ে খুঁজুন...'
                  }
                  className="w-full sm:max-w-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#08101C] px-3 py-2 text-xs"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportSubscribersCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{lang === 'en' ? 'Export Subscribers CSV' : 'সাবস্ক্রাইবার CSV ডাউনলোড'}</span>
                  </button>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'en'
                      ? 'Default: 1 PC · 1 Browser · 1 Tab.'
                      : 'ডিফল্ট: ১ পিসি · ১ ব্রাউজার · ১ ট্যাব।'}
                  </span>
                </div>
              </div>

              {/* Extension Version Compliance Filter Bar */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#08101C] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 mr-1">
                    <Puzzle className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                    <span>
                      {lang === 'en'
                        ? `Extension Version (Latest v${currentVersion}):`
                        : `এক্সটেনশন ভার্সন (সর্বশেষ v${currentVersion}):`}
                    </span>
                  </span>
                  {(
                    [
                      {
                        id: 'all' as const,
                        label: lang === 'en' ? `All (${subscribers.length})` : `সব (${subscribers.length})`,
                        activeCls: 'border-slate-500 bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white',
                      },
                      {
                        id: 'outdated' as const,
                        label:
                          lang === 'en'
                            ? `Outdated (${outdatedExtSubs.length})`
                            : `পুরোনো ভার্সন (${outdatedExtSubs.length})`,
                        activeCls: 'border-rose-500 bg-rose-500/20 text-rose-700 dark:text-rose-200',
                      },
                      {
                        id: 'latest' as const,
                        label:
                          lang === 'en'
                            ? `Up-to-date (${latestExtSubCount})`
                            : `আপডেটেড (${latestExtSubCount})`,
                        activeCls: 'border-emerald-500 bg-emerald-500/20 text-emerald-700 dark:text-emerald-200',
                      },
                      {
                        id: 'unknown' as const,
                        label:
                          lang === 'en'
                            ? `Not Reported (${unknownExtSubCount})`
                            : `তথ্য নেই (${unknownExtSubCount})`,
                        activeCls: 'border-slate-400 bg-slate-500/15 text-slate-700 dark:text-slate-200',
                      },
                    ] as const
                  ).map((chip) => {
                    const active = versionFilter === chip.id;
                    const highlightOutdated = chip.id === 'outdated' && outdatedExtSubs.length > 0 && !active;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setVersionFilter(chip.id)}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                          active
                            ? chip.activeCls
                            : highlightOutdated
                            ? 'border-rose-500/50 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/15'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-slate-600 dark:text-slate-300 hover:border-slate-400'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
                {outdatedExtSubs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void copyOutdatedUpdateNotice()}
                    className="inline-flex items-center gap-1 rounded-md border border-amber-500/45 bg-amber-500/12 hover:bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:text-amber-200 cursor-pointer"
                  >
                    {copiedId === 'upd-bulk' ? (
                      <Check className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>
                      {lang === 'en' ? 'Copy Update Notice' : 'আপডেট রিমাইন্ডার কপি'}
                    </span>
                  </button>
                )}
              </div>

              {/* Expiry Status Quick Filter Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
                  {lang === 'en' ? 'Renewal:' : 'মেয়াদ:'}
                </span>
                {(
                  [
                    {
                      id: 'all' as const,
                      label:
                        lang === 'en'
                          ? `All (${subscribers.length})`
                          : `সব (${subscribers.length})`,
                      activeCls: 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-200',
                    },
                    {
                      id: 'expiring_7d' as const,
                      label:
                        lang === 'en'
                          ? `Expiring 7d (${expiringSoonSubs.length})`
                          : `৭ দিনে শেষ (${expiringSoonSubs.length})`,
                      activeCls: 'border-amber-500 bg-amber-500/20 text-amber-800 dark:text-amber-200',
                    },
                    {
                      id: 'expired' as const,
                      label:
                        lang === 'en'
                          ? `Expired (${expiredSubsCount})`
                          : `মেয়াদোত্তীর্ণ (${expiredSubsCount})`,
                      activeCls: 'border-rose-500 bg-rose-500/20 text-rose-700 dark:text-rose-200',
                    },
                  ] as const
                ).map((chip) => {
                  const active = expiryFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setExpiryFilter(chip.id)}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                        active
                          ? chip.activeCls
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-slate-600 dark:text-slate-300 hover:border-slate-400'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              {filteredSubs.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#08101C] px-3 py-2 text-xs">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const filteredIds = filteredSubs.map((s) => s.uid);
                        const allSelected =
                          filteredIds.length > 0 &&
                          filteredIds.every((id) => selectedSubUids.includes(id));
                        setSelectedSubUids(allSelected ? [] : filteredIds);
                      }}
                      className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-sky-500/50 cursor-pointer"
                    >
                      {filteredSubs.every((s) => selectedSubUids.includes(s.uid))
                        ? lang === 'en'
                          ? 'Clear Selection'
                          : 'সিলেকশন মুছুন'
                        : lang === 'en'
                        ? `Select Filtered (${filteredSubs.length})`
                        : `সব নির্বাচন (${filteredSubs.length})`}
                    </button>
                    {selectedSubUids.length > 0 && (
                      <span className="font-mono tabular-nums text-[11px] font-bold text-sky-700 dark:text-sky-300">
                        {lang === 'en'
                          ? `${selectedSubUids.length} selected`
                          : `${selectedSubUids.length} জন নির্বাচিত`}
                      </span>
                    )}
                  </div>
                  {selectedSubUids.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={bulkExtending}
                        onClick={() => void handleBulkExtendSubscribers(7)}
                        className="rounded-md border border-emerald-500/50 bg-emerald-500/12 hover:bg-emerald-500/20 disabled:opacity-60 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer whitespace-nowrap"
                      >
                        {bulkExtending
                          ? lang === 'en'
                            ? 'Extending...'
                            : 'আপডেট হচ্ছে...'
                          : lang === 'en'
                          ? 'Bulk +7d'
                          : 'বাল্ক +৭ দিন'}
                      </button>
                      <button
                        type="button"
                        disabled={bulkExtending}
                        onClick={() => void handleBulkExtendSubscribers(30)}
                        className="rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer whitespace-nowrap"
                      >
                        {lang === 'en' ? 'Bulk +30d' : 'বাল্ক +৩০ দিন'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {filteredSubs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
                  {lang === 'en' ? 'No subscribers found.' : 'কোনো সাবস্ক্রাইবার পাওয়া যায়নি।'}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredSubs.map((sub) => {
                    const isActive = sub.status === 'active' && sub.expiresAtMs > nowMs;
                    const draft = permDrafts[sub.uid] || {
                      allowMultiBrowser: Boolean(sub.allowMultiBrowser),
                      maxBrowsers: sub.maxBrowsers || 1,
                      allowMultiTab: Boolean(sub.allowMultiTab),
                      maxTabs: sub.maxTabs || 1,
                    };
                    const durDraft = getSubDurationDraft(sub.uid);
                    const isSaving = savingPermUid === sub.uid;
                    const isSelected = selectedSubUids.includes(sub.uid);

                    return (
                      <div
                        key={sub.uid}
                        className={`rounded-xl border bg-slate-50/70 dark:bg-[#08101C] p-4 space-y-3 ${
                          isSelected
                            ? 'border-sky-500/70'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                aria-label={`Select ${sub.email}`}
                                onChange={() =>
                                  setSelectedSubUids((prev) =>
                                    prev.includes(sub.uid)
                                      ? prev.filter((id) => id !== sub.uid)
                                      : [...prev, sub.uid]
                                  )
                                }
                                className="h-3.5 w-3.5 accent-sky-600 rounded cursor-pointer"
                              />
                              <span className="font-bold text-sm">
                                {sub.displayName || sub.email}
                              </span>
                              <span className="font-mono text-xs text-slate-500">{sub.email}</span>
                              {sub.isTrial && (
                                <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-300">
                                  {lang === 'en' ? 'TRIAL' : 'ট্রায়াল'}
                                </span>
                              )}
                              <span
                                className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  sub.status === 'suspended'
                                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                    : isActive
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {sub.status === 'suspended'
                                  ? lang === 'en'
                                    ? 'Suspended'
                                    : 'স্থগিত'
                                  : isActive
                                  ? formatRemainingTime(sub.expiresAtMs, lang, nowMs)
                                  : lang === 'en'
                                  ? 'Expired'
                                  : 'মেয়াদ শেষ'}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                              <span>
                                Package: <strong>{sub.planName || sub.planId}</strong>
                              </span>
                              <span>
                                Expires: <strong>{formatShortDate(sub.expiresAtMs, lang)}</strong>
                              </span>
                              <span>
                                Bound PC:{' '}
                                <strong className="text-slate-800 dark:text-slate-200">
                                  {sub.boundDeviceLabel || (lang === 'en' ? 'Not bound yet' : 'এখনো বাইন্ড হয়নি')}
                                </strong>
                              </span>
                              {(() => {
                                const vStat = getSubscriberVersionStatus(sub);
                                const modeTag =
                                  sub.lastClientMode === 'extension'
                                    ? 'Ext'
                                    : sub.lastClientMode === 'web'
                                    ? 'Web'
                                    : 'App';
                                if (vStat === 'outdated') {
                                  return (
                                    <span className="inline-flex items-center gap-1.5">
                                      <span className="inline-flex items-center gap-1 rounded border border-rose-500/50 bg-rose-500/12 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-700 dark:text-rose-300">
                                        <AlertTriangle className="h-3 w-3 shrink-0" />
                                        <span>
                                          {modeTag} v{sub.lastExtVersion}{' '}
                                          {lang === 'en' ? '· Outdated' : '· পুরোনো'}
                                        </span>
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => void copyOutdatedUpdateNotice(sub)}
                                        className="inline-flex items-center gap-1 rounded border border-amber-500/45 bg-amber-500/10 hover:bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-200 cursor-pointer"
                                      >
                                        {copiedId === `upd-${sub.uid}` ? (
                                          <Check className="h-2.5 w-2.5 text-emerald-500" />
                                        ) : (
                                          <Copy className="h-2.5 w-2.5" />
                                        )}
                                        <span>{lang === 'en' ? 'Update Msg' : 'আপডেট মেসেজ'}</span>
                                      </button>
                                    </span>
                                  );
                                }
                                if (vStat === 'latest') {
                                  return (
                                    <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                                      <span>
                                        {modeTag} v{sub.lastExtVersion}{' '}
                                        {lang === 'en' ? '· Latest' : '· আপডেটেড'}
                                      </span>
                                    </span>
                                  );
                                }
                                return (
                                  <span className="inline-flex items-center rounded border border-slate-300/70 dark:border-slate-700 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                    {lang === 'en' ? 'Ext: Not reported yet' : 'এক্সটেনশন: এখনো লগইন করেনি'}
                                  </span>
                                );
                              })()}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                void handleGrantCustomDurationToSub(sub, 2, 'hours', true, true)
                              }
                              className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-2 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                            >
                              +2h
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleGrantCustomDurationToSub(sub, 24, 'hours', true, true)
                              }
                              className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-2 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                            >
                              +24h
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleExtendSubscriber(sub, 30)}
                              className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                            >
                              +30d
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleExtendSubscriber(sub, 90)}
                              className="rounded-lg bg-sky-600 hover:bg-sky-500 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                            >
                              +90d
                            </button>
                            <a
                              href={buildExpiryReminderWhatsAppUrl(sub)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={lang === 'en' ? 'Send WhatsApp renewal reminder' : 'হোয়াটসঅ্যাপে রিমাইন্ডার পাঠান'}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-2 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300"
                            >
                              <MessageCircle className="h-3 w-3" />
                              <span>{lang === 'en' ? 'Remind' : 'WA'}</span>
                            </a>
                            <a
                              href={buildExpiryReminderMailtoUrl(sub)}
                              title={lang === 'en' ? 'Send Email renewal reminder' : 'ইমেইলে রিমাইন্ডার পাঠান'}
                              className="inline-flex items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 p-1.5 text-sky-700 dark:text-sky-300"
                            >
                              <Mail className="h-3.5 w-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => void handleToggleSuspend(sub)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold cursor-pointer ${
                                sub.status === 'suspended'
                                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                  : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              <Ban className="h-3 w-3" />
                              <span>
                                {sub.status === 'suspended'
                                  ? lang === 'en'
                                    ? 'Restore'
                                    : 'চালু'
                                  : lang === 'en'
                                  ? 'Suspend'
                                  : 'স্থগিত'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteSubscriber(sub)}
                              title={lang === 'en' ? 'Remove subscriber' : 'মুছে ফেলুন'}
                              className="inline-flex items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 p-1.5 text-rose-600 dark:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Custom Timed Duration / Trial Control Row */}
                        <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80 flex flex-wrap items-center gap-2 text-xs">
                          <span className="inline-flex items-center gap-1 font-semibold text-indigo-700 dark:text-indigo-300">
                            <Timer className="h-3.5 w-3.5" />
                            <span>
                              {lang === 'en'
                                ? 'Set Custom Time / Trial:'
                                : 'কাস্টম সময় / ট্রায়াল সেট করুন:'}
                            </span>
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={3650}
                            value={durDraft.value}
                            onChange={(e) =>
                              setSubDurationDrafts((prev) => ({
                                ...prev,
                                [sub.uid]: {
                                  ...durDraft,
                                  value: Math.max(1, Math.min(3650, Number(e.target.value) || 1)),
                                },
                              }))
                            }
                            aria-label="Custom duration value"
                            className="w-16 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-1 text-xs font-mono text-center"
                          />
                          <select
                            value={durDraft.unit}
                            onChange={(e) =>
                              setSubDurationDrafts((prev) => ({
                                ...prev,
                                [sub.uid]: {
                                  ...durDraft,
                                  unit: e.target.value as TrialDurationUnit,
                                },
                              }))
                            }
                            aria-label="Custom duration unit"
                            className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-1 text-xs font-semibold"
                          >
                            <option value="minutes">{lang === 'en' ? 'Minutes' : 'মিনিট'}</option>
                            <option value="hours">{lang === 'en' ? 'Hours' : 'ঘণ্টা'}</option>
                            <option value="days">{lang === 'en' ? 'Days' : 'দিন'}</option>
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              void handleGrantCustomDurationToSub(
                                sub,
                                durDraft.value,
                                durDraft.unit,
                                true,
                                true
                              )
                            }
                            className="rounded-md bg-indigo-600 hover:bg-indigo-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                          >
                            {lang === 'en' ? 'Set as Trial (Now)' : 'ট্রায়াল সেট করুন'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleGrantCustomDurationToSub(
                                sub,
                                durDraft.value,
                                durDraft.unit,
                                false,
                                false
                              )
                            }
                            className="rounded-md bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                          >
                            {lang === 'en' ? 'Add Full Time' : 'সময় যোগ করুন'}
                          </button>
                        </div>

                        {/* Multi-Browser & Multi-Tab Permission Row */}
                        <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-3 text-xs">
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={draft.allowMultiBrowser}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setPermDrafts((prev) => ({
                                  ...prev,
                                  [sub.uid]: {
                                    ...draft,
                                    allowMultiBrowser: checked,
                                    maxBrowsers: checked ? Math.max(2, draft.maxBrowsers) : 1,
                                  },
                                }));
                              }}
                              className="accent-sky-500 h-3.5 w-3.5"
                            />
                            <Laptop className="h-3.5 w-3.5 text-sky-500" />
                            <span className="font-semibold">
                              {lang === 'en' ? 'Multi-Browser' : 'একাধিক ব্রাউজার'}
                            </span>
                          </label>

                          {draft.allowMultiBrowser && (
                            <input
                              type="number"
                              min={2}
                              max={20}
                              value={draft.maxBrowsers}
                              onChange={(e) =>
                                setPermDrafts((prev) => ({
                                  ...prev,
                                  [sub.uid]: {
                                    ...draft,
                                    maxBrowsers: Math.max(2, Math.min(20, Number(e.target.value) || 2)),
                                  },
                                }))
                              }
                              aria-label="Max browsers"
                              className="w-16 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-1 text-xs font-mono text-center"
                            />
                          )}

                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={draft.allowMultiTab}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setPermDrafts((prev) => ({
                                  ...prev,
                                  [sub.uid]: {
                                    ...draft,
                                    allowMultiTab: checked,
                                    maxTabs: checked ? Math.max(2, draft.maxTabs) : 1,
                                  },
                                }));
                              }}
                              className="accent-emerald-500 h-3.5 w-3.5"
                            />
                            <Layers className="h-3.5 w-3.5 text-emerald-500" />
                            <span className="font-semibold">
                              {lang === 'en' ? 'Multi-Tab' : 'একাধিক ট্যাব'}
                            </span>
                          </label>

                          {draft.allowMultiTab && (
                            <input
                              type="number"
                              min={2}
                              max={20}
                              value={draft.maxTabs}
                              onChange={(e) =>
                                setPermDrafts((prev) => ({
                                  ...prev,
                                  [sub.uid]: {
                                    ...draft,
                                    maxTabs: Math.max(2, Math.min(20, Number(e.target.value) || 2)),
                                  },
                                }))
                              }
                              aria-label="Max tabs"
                              className="w-16 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-1 text-xs font-mono text-center"
                            />
                          )}

                          <div className="flex items-center gap-1.5 ml-auto">
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => void handleSaveSubscriberPermissions(sub, false)}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                            >
                              <Save className="h-3 w-3" />
                              <span>
                                {lang === 'en' ? 'Save Permission' : 'পারমিশন সেভ'}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => void handleSaveSubscriberPermissions(sub, true)}
                              title={
                                lang === 'en'
                                  ? 'Clear bound PC/browser so user can switch PC'
                                  : 'বাইন্ড পিসি/ব্রাউজার রিসেট করুন'
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>{lang === 'en' ? 'Reset PC' : 'পিসি রিসেট'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedDevicesUid((prev) =>
                                  prev === sub.uid ? null : sub.uid
                                )
                              }
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                                expandedDevicesUid === sub.uid
                                  ? 'border-sky-500 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                                  : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                              }`}
                            >
                              <Monitor className="h-3 w-3" />
                              <span>
                                {lang === 'en' ? 'Devices' : 'ডিভাইস'} (
                                {sub.recentDevices?.length || 0})
                              </span>
                            </button>
                            {confirmForceLogoutUid === sub.uid ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={forcingLogoutUid === sub.uid}
                                  onClick={() => void handleForceRemoteLogout(sub)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                                >
                                  <LogOut className="h-3 w-3" />
                                  <span>
                                    {forcingLogoutUid === sub.uid
                                      ? lang === 'en'
                                        ? 'Logging out...'
                                        : 'লগআউট হচ্ছে...'
                                      : lang === 'en'
                                      ? 'Confirm Logout'
                                      : 'নিশ্চিত লগআউট'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmForceLogoutUid(null)}
                                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                                >
                                  {lang === 'en' ? 'Cancel' : 'বাতিল'}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmForceLogoutUid(sub.uid)}
                                title={
                                  lang === 'en'
                                    ? 'Immediately log out all active Web & Chrome Extension sessions for this subscriber'
                                    : 'এই সাবস্ক্রাইবারের সব সক্রিয় ওয়েব ও এক্সটেনশন সেশন সাথে সাথে লগআউট করুন'
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/45 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
                              >
                                <LogOut className="h-3 w-3" />
                                <span>
                                  {lang === 'en' ? 'Remote Logout' : 'রিমোট লগআউট'}
                                </span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Expandable Subscriber Login Device History */}
                        {expandedDevicesUid === sub.uid && (
                          <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span className="font-bold text-slate-700 dark:text-slate-200">
                                {lang === 'en'
                                  ? 'Recent Login Device History (Max 8)'
                                  : 'সাম্প্রতিক লগইন ডিভাইস হিস্ট্রি (সর্বোচ্চ ৮টি)'}
                              </span>
                              {sub.forceLogoutAtMs ? (
                                <span className="font-mono text-[10px] text-rose-600 dark:text-rose-400">
                                  {lang === 'en' ? 'Last remote logout:' : 'শেষ রিমোট লগআউট:'}{' '}
                                  {new Date(sub.forceLogoutAtMs).toLocaleString(
                                    lang === 'bn' ? 'bn-BD' : 'en-GB'
                                  )}
                                </span>
                              ) : null}
                            </div>
                            {!sub.recentDevices || sub.recentDevices.length === 0 ? (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {lang === 'en'
                                  ? 'No device sign-in history recorded yet. Devices appear here automatically when the user opens the web app or Chrome extension.'
                                  : 'এখনো কোনো ডিভাইস হিস্ট্রি রেকর্ড হয়নি। ইউজার ওয়েব বা এক্সটেনশনে লগইন করলেই ডিভাইসগুলো এখানে দেখা যাবে।'}
                              </p>
                            ) : (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                                {sub.recentDevices.map((dev) => (
                                  <div
                                    key={`${dev.deviceId}-${dev.clientMode}`}
                                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                                  >
                                    <div className="min-w-0">
                                      <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                        {dev.deviceLabel || dev.deviceId}
                                      </div>
                                      <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                        {dev.clientMode === 'extension' ? 'Chrome Ext' : 'Web'} ·{' '}
                                        {dev.deviceId.slice(0, 14)}
                                      </div>
                                    </div>
                                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                                      {new Date(dev.seenAtMs).toLocaleString(
                                        lang === 'bn' ? 'bn-BD' : 'en-GB'
                                      )}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Tab 3: License Keys Generator & List */}
          {adminTab === 'keys' && (
            <div className="space-y-5">
              <form
                onSubmit={handleCreateLicenseKey}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#08101C] p-4 space-y-3"
              >
                <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {lang === 'en'
                    ? 'Generate Single-Use License Key (With Browser & Tab Quotas)'
                    : 'নতুন লাইসেন্স কী তৈরি করুন (ব্রাউজার ও ট্যাব লিমিটসহ)'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-semibold mb-1">
                      {lang === 'en' ? 'Package / Trial Type' : 'প্যাকেজ / ট্রায়াল'}
                    </label>
                    <select
                      value={newKeyPlan}
                      onChange={(e) => {
                        const id = e.target.value;
                        setNewKeyPlan(id);
                        if (id === 'trial') {
                          setNewKeyIsTrial(true);
                          setNewKeyDurationValue(config.defaultAdminTrialValue || 24);
                          setNewKeyDurationUnit(config.defaultAdminTrialUnit || 'hours');
                          setNewKeyMaxBrowsers(1);
                          setNewKeyMaxTabs(1);
                          return;
                        }
                        setNewKeyIsTrial(false);
                        setNewKeyDurationUnit('days');
                        const found = config.packages.find((p) => p.id === id);
                        if (found) {
                          setNewKeyDurationValue(found.durationDays);
                          setNewKeyMaxBrowsers(found.maxBrowsers);
                          setNewKeyMaxTabs(found.maxTabs);
                        } else if (PLAN_DURATION_DAYS[id]) {
                          setNewKeyDurationValue(PLAN_DURATION_DAYS[id]);
                        }
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-2 text-xs font-semibold"
                    >
                      {config.packages.map((p) => (
                        <option key={p.id} value={p.id}>
                          {lang === 'en' ? p.nameEn : p.nameBn} ({p.durationDays}d · {p.maxBrowsers}B/{p.maxTabs}T)
                        </option>
                      ))}
                      <option value="trial">
                        {lang === 'en'
                          ? 'Experimental Trial Key (Min / Hr / Day)'
                          : 'পরীক্ষামূলক ট্রায়াল কী (মিনিট / ঘণ্টা / দিন)'}
                      </option>
                      <option value="lifetime">Lifetime (3650d)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">
                      {lang === 'en' ? 'Duration' : 'সময়কাল'}
                    </label>
                    <div className="flex gap-1">
                      <input
                        type="number"
                        min={1}
                        max={3650}
                        value={newKeyDurationValue}
                        onChange={(e) =>
                          setNewKeyDurationValue(Math.max(1, Number(e.target.value) || 1))
                        }
                        className="w-1/2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-2 text-xs font-mono"
                      />
                      <select
                        value={newKeyDurationUnit}
                        onChange={(e) =>
                          setNewKeyDurationUnit(e.target.value as TrialDurationUnit)
                        }
                        aria-label="Duration unit"
                        className="w-1/2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-1.5 py-2 text-xs font-semibold"
                      >
                        <option value="minutes">{lang === 'en' ? 'Min' : 'মি.'}</option>
                        <option value="hours">{lang === 'en' ? 'Hr' : 'ঘণ্টা'}</option>
                        <option value="days">{lang === 'en' ? 'Days' : 'দিন'}</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">
                      {lang === 'en' ? 'Max Browsers' : 'ব্রাউজার'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={newKeyMaxBrowsers}
                      onChange={(e) =>
                        setNewKeyMaxBrowsers(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">
                      {lang === 'en' ? 'Max Tabs' : 'ট্যাব'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={newKeyMaxTabs}
                      onChange={(e) =>
                        setNewKeyMaxTabs(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">
                      {lang === 'en' ? 'Lock Email (Opt.)' : 'ইমেইল (ঐচ্ছিক)'}
                    </label>
                    <input
                      type="email"
                      value={newKeyEmail}
                      onChange={(e) => setNewKeyEmail(e.target.value)}
                      placeholder="user@gmail.com"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-2 text-xs"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs">
                    <span className="font-bold text-slate-600 dark:text-slate-300">
                      {lang === 'en' ? 'Bulk Qty:' : 'সংখ্যা:'}
                    </span>
                    <select
                      value={newKeyQuantity}
                      onChange={(e) => setNewKeyQuantity(Number(e.target.value) || 1)}
                      aria-label="Bulk license key quantity"
                      className="bg-transparent font-mono font-bold text-indigo-600 dark:text-indigo-400 focus:outline-none cursor-pointer"
                    >
                      <option value={1}>1</option>
                      <option value={5}>5</option>
                      <option value={10}>10</option>
                      <option value={20}>20</option>
                      <option value={50}>50</option>
                    </select>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newKeyIsTrial}
                      onChange={(e) => setNewKeyIsTrial(e.target.checked)}
                      className="accent-indigo-500 h-3.5 w-3.5"
                    />
                    <span>{lang === 'en' ? 'Mark as Experimental Trial' : 'পরীক্ষামূলক ট্রায়াল কী'}</span>
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={newKeyLabel}
                    onChange={(e) => setNewKeyLabel(e.target.value)}
                    placeholder={
                      newKeyQuantity > 1
                        ? lang === 'en'
                          ? 'Batch / Reseller label (optional)'
                          : 'ব্যাচ / রিসেলারের নাম (ঐচ্ছিক)'
                        : lang === 'en'
                        ? 'Client note / phone (optional)'
                        : 'গ্রাহকের নাম / ফোন (ঐচ্ছিক)'
                    }
                    className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={creatingKey}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>
                      {creatingKey
                        ? lang === 'en'
                          ? 'Generating...'
                          : 'তৈরি হচ্ছে...'
                        : newKeyQuantity > 1
                        ? lang === 'en'
                          ? `Generate ${newKeyQuantity} Keys`
                          : `একসাথে ${newKeyQuantity}টি কী তৈরি`
                        : lang === 'en'
                        ? 'Generate License Key'
                        : 'লাইসেন্স কী তৈরি করুন'}
                    </span>
                  </button>
                  {lastCreatedKey && lastCreatedBatchKeys.length === 0 && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-3 py-1.5 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-300">
                      <span>{lastCreatedKey}</span>
                      <button
                        type="button"
                        onClick={() => void copyWithFeedback(lastCreatedKey, 'new-key')}
                        className="cursor-pointer hover:opacity-80"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  )}
                </div>

                {/* Bulk Generated License Keys Output Box */}
                {lastCreatedBatchKeys.length > 0 && (
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/[0.06] p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                        {lang === 'en'
                          ? `Generated Batch (${lastCreatedBatchKeys.length} keys ready)`
                          : `বাল্ক ব্যাচ তৈরি হয়েছে (${lastCreatedBatchKeys.length}টি কী প্রস্তুত)`}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void copyWithFeedback(lastCreatedBatchKeys.join('\n'), 'bulk-keys')
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
                        >
                          {copiedId === 'bulk-keys' ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>
                            {copiedId === 'bulk-keys'
                              ? lang === 'en'
                                ? 'Copied All'
                                : 'সব কপি হয়েছে'
                              : lang === 'en'
                              ? 'Copy All Keys'
                              : 'সবগুলো কপি করুন'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            triggerCsvDownload(
                              `slot-master-license-keys-${new Date().toISOString().slice(0, 10)}.csv`,
                              ['#', 'License Key', 'Plan', 'Browsers', 'Tabs'],
                              lastCreatedBatchKeys.map((code, i) => [
                                i + 1,
                                code,
                                newKeyPlan,
                                newKeyMaxBrowsers,
                                newKeyMaxTabs,
                              ])
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-white dark:bg-[#0D1624] px-3 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                        >
                          <Download className="h-3 w-3" />
                          <span>{lang === 'en' ? 'Download CSV' : 'CSV ডাউনলোড'}</span>
                        </button>
                      </div>
                    </div>
                    <div className="max-h-36 overflow-y-auto rounded-lg bg-slate-950/90 text-emerald-300 p-2.5 text-[11px] font-mono leading-relaxed select-all">
                      {lastCreatedBatchKeys.join('\n')}
                    </div>
                  </div>
                )}
              </form>

              <div className="space-y-2">
                {licenseKeys.map((k) => (
                  <div
                    key={k.keyCode}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#08101C] px-4 py-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100">
                          {k.keyCode}
                        </span>
                        {k.isTrial && (
                          <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-300">
                            {lang === 'en' ? 'TRIAL' : 'ট্রায়াল'}
                          </span>
                        )}
                        <span className="rounded bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold uppercase">
                          {k.planName || k.planId} · {formatKeyDuration(k)} · {k.maxBrowsers || 1}B/
                          {k.maxTabs || 1}T
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            k.status === 'active'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : k.status === 'redeemed'
                              ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {k.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {k.label && <span className="mr-2">Note: {k.label}</span>}
                        {k.assignedEmail && <span className="mr-2">Locked: {k.assignedEmail}</span>}
                        {k.redeemedByEmail && <span>Used by: {k.redeemedByEmail}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void copyWithFeedback(k.keyCode, k.keyCode)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {copiedId === k.keyCode ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedId === k.keyCode ? 'Copied' : 'Copy'}</span>
                      </button>
                      {k.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => void handleRevokeKey(k.keyCode)}
                          className="rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
                        >
                          {lang === 'en' ? 'Revoke' : 'বাতিল'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab 4: Dynamic Package Builder & Payment Settings */}
          {adminTab === 'config' && (
            <form onSubmit={handleSaveConfig} className="space-y-6">
              {/* Dynamic Packages Editor */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {lang === 'en'
                        ? `Dynamic Package Manager (${draftConfig.packages.length}/12)`
                        : `ডাইনামিক প্যাকেজ ম্যানেজার (${draftConfig.packages.length}/১২)`}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'en'
                        ? 'Add, edit, hide, or remove packages — customize price, duration, browser & tab allowance, badges, and features.'
                        : 'যেকোনো প্যাকেজ যোগ, পরিবর্তন, লুকানো বা মুছতে পারবেন — মূল্য, মেয়াদ, ব্রাউজার/ট্যাব সংখ্যা, ব্যাজ ও ফিচার ইচ্ছামতো ঠিক করুন।'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleResetDefaultPackages}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{lang === 'en' ? 'Defaults' : 'ডিফল্ট'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={draftConfig.packages.length >= 12}
                      onClick={handleAddPackage}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{lang === 'en' ? 'Add Package' : 'নতুন প্যাকেজ'}</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {draftConfig.packages.map((pkg, idx) => (
                    <div
                      key={`${pkg.id}-${idx}`}
                      className={`rounded-xl border p-4 space-y-3 ${
                        pkg.enabled
                          ? 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#08101C]'
                          : 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-100/50 dark:bg-[#08101C]/40 opacity-75'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                          #{idx + 1} · {pkg.nameEn} ({pkg.durationDays}d · ৳{pkg.priceBdt} ·{' '}
                          {pkg.maxBrowsers}B/{pkg.maxTabs}T)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleUpdatePackageField(idx, 'enabled', !pkg.enabled)}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold cursor-pointer ${
                              pkg.enabled
                                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'border-slate-400/40 bg-slate-500/10 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {pkg.enabled ? (
                              <Eye className="h-3 w-3" />
                            ) : (
                              <EyeOff className="h-3 w-3" />
                            )}
                            <span>
                              {pkg.enabled
                                ? lang === 'en'
                                  ? 'Visible'
                                  : 'দৃশ্যমান'
                                : lang === 'en'
                                ? 'Hidden'
                                : 'লুকানো'}
                            </span>
                          </button>
                          {draftConfig.packages.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeletePackage(idx)}
                              className="inline-flex items-center justify-center rounded-md border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 p-1 text-rose-600 dark:text-rose-400 cursor-pointer"
                              title={lang === 'en' ? 'Delete package' : 'প্যাকেজ মুছুন'}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-semibold mb-1">Name (EN)</label>
                          <input
                            type="text"
                            maxLength={80}
                            value={pkg.nameEn}
                            onChange={(e) => handleUpdatePackageField(idx, 'nameEn', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold mb-1">নাম (বাংলা)</label>
                          <input
                            type="text"
                            maxLength={80}
                            value={pkg.nameBn}
                            onChange={(e) => handleUpdatePackageField(idx, 'nameBn', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold mb-1">Price (BDT)</label>
                          <input
                            type="number"
                            min={0}
                            max={1000000}
                            value={pkg.priceBdt}
                            onChange={(e) =>
                              handleUpdatePackageField(idx, 'priceBdt', Number(e.target.value) || 0)
                            }
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold mb-1">Days</label>
                          <input
                            type="number"
                            min={1}
                            max={3650}
                            value={pkg.durationDays}
                            onChange={(e) =>
                              handleUpdatePackageField(
                                idx,
                                'durationDays',
                                Math.max(1, Number(e.target.value) || 1)
                              )
                            }
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold mb-1">Max Browsers</label>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={pkg.maxBrowsers}
                            onChange={(e) =>
                              handleUpdatePackageField(
                                idx,
                                'maxBrowsers',
                                Math.max(1, Math.min(20, Number(e.target.value) || 1))
                              )
                            }
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold mb-1">Max Tabs</label>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={pkg.maxTabs}
                            onChange={(e) =>
                              handleUpdatePackageField(
                                idx,
                                'maxTabs',
                                Math.max(1, Math.min(20, Number(e.target.value) || 1))
                              )
                            }
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-semibold mb-1">
                            Badge (EN, opt.)
                          </label>
                          <input
                            type="text"
                            maxLength={30}
                            value={pkg.badgeEn}
                            onChange={(e) => handleUpdatePackageField(idx, 'badgeEn', e.target.value)}
                            placeholder="Popular / Agency"
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold mb-1">
                            ব্যাজ (বাংলা, ঐচ্ছিক)
                          </label>
                          <input
                            type="text"
                            maxLength={30}
                            value={pkg.badgeBn}
                            onChange={(e) => handleUpdatePackageField(idx, 'badgeBn', e.target.value)}
                            placeholder="জনপ্রিয় / এজেন্সি"
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold mb-1">
                            Features (EN)
                          </label>
                          <input
                            type="text"
                            maxLength={240}
                            value={pkg.featuresEn}
                            onChange={(e) =>
                              handleUpdatePackageField(idx, 'featuresEn', e.target.value)
                            }
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold mb-1">
                            ফিচার (বাংলা)
                          </label>
                          <input
                            type="text"
                            maxLength={240}
                            value={pkg.featuresBn}
                            onChange={(e) =>
                              handleUpdatePackageField(idx, 'featuresBn', e.target.value)
                            }
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Experimental Trial Policy Settings */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <FlaskConical className="h-4 w-4 text-indigo-500" />
                      <span>
                        {lang === 'en'
                          ? 'Experimental Trial Access Policy (Minutes / Hours / Days)'
                          : 'পরীক্ষামূলক ট্রায়াল অ্যাক্সেস সেটিংস (মিনিট / ঘণ্টা / দিন)'}
                      </span>
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {lang === 'en'
                        ? 'Control default Admin trial duration, and optionally allow new users to self-claim a 1-time timed trial (OFF by default — Admin approves every user manually).'
                        : 'অ্যাডমিনের ডিফল্ট ট্রায়াল সময় নির্ধারণ করুন, এবং চাইলে নতুন ইউজারদের একবারের জন্য ফ্রি ট্রায়াল চালু/বন্ধ রাখুন (ডিফল্ট বন্ধ — অ্যাডমিন ম্যানুয়ালি অনুমোদন দেবেন)।'}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-3 py-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(draftConfig.trialEnabled)}
                      onChange={(e) =>
                        setDraftConfig({...draftConfig, trialEnabled: e.target.checked})
                      }
                      className="accent-indigo-600 h-4 w-4"
                    />
                    <span>
                      {lang === 'en'
                        ? 'Allow 1-Time Self-Claim Free Trial'
                        : 'নতুন ইউজার ১ বার ফ্রি ট্রায়াল নিতে পারবে'}
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#08101C] p-3.5 space-y-2">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {lang === 'en'
                        ? 'Admin Quick-Grant Trial Default'
                        : 'অ্যাডমিন কুইক ট্রায়াল ডিফল্ট সময়'}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={draftConfig.defaultAdminTrialValue || 24}
                        onChange={(e) =>
                          setDraftConfig({
                            ...draftConfig,
                            defaultAdminTrialValue: Math.max(
                              1,
                              Math.min(365, Number(e.target.value) || 1)
                            ),
                          })
                        }
                        className="w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-1.5 text-xs font-mono"
                      />
                      <select
                        value={draftConfig.defaultAdminTrialUnit || 'hours'}
                        onChange={(e) =>
                          setDraftConfig({
                            ...draftConfig,
                            defaultAdminTrialUnit: e.target.value as TrialDurationUnit,
                          })
                        }
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-1.5 text-xs font-semibold"
                      >
                        <option value="minutes">{lang === 'en' ? 'Minutes' : 'মিনিট'}</option>
                        <option value="hours">{lang === 'en' ? 'Hours' : 'ঘণ্টা'}</option>
                        <option value="days">{lang === 'en' ? 'Days' : 'দিন'}</option>
                      </select>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#08101C] p-3.5 space-y-2">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {lang === 'en'
                        ? 'Self-Claim Free Trial Duration (When Enabled)'
                        : 'সেল্ফ-ক্লেইম ফ্রি ট্রায়াল মেয়াদ (চালু থাকলে)'}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={draftConfig.trialDurationValue || 24}
                        onChange={(e) =>
                          setDraftConfig({
                            ...draftConfig,
                            trialDurationValue: Math.max(
                              1,
                              Math.min(365, Number(e.target.value) || 1)
                            ),
                          })
                        }
                        className="w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-1.5 text-xs font-mono"
                      />
                      <select
                        value={draftConfig.trialDurationUnit || 'hours'}
                        onChange={(e) =>
                          setDraftConfig({
                            ...draftConfig,
                            trialDurationUnit: e.target.value as TrialDurationUnit,
                          })
                        }
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-1.5 text-xs font-semibold"
                      >
                        <option value="minutes">{lang === 'en' ? 'Minutes' : 'মিনিট'}</option>
                        <option value="hours">{lang === 'en' ? 'Hours' : 'ঘণ্টা'}</option>
                        <option value="days">{lang === 'en' ? 'Days' : 'দিন'}</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* Dynamic Payment Methods Manager & Support Instructions */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <CreditCard className="h-4 w-4 text-emerald-500" />
                      <span>
                        {lang === 'en'
                          ? 'Payment Methods Manager (bKash, Nagad, Rocket, Upay, Bank, Custom)'
                          : 'পেমেন্ট মাধ্যম ম্যানেজার (বিকাশ, নগদ, রকেট, উপায়, ব্যাংক বা কাস্টম)'}
                      </span>
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {lang === 'en'
                        ? 'Add, rename, edit numbers/types, hide, or remove any payment channel. Active methods immediately appear on the customer subscription gate.'
                        : 'যেকোনো পেমেন্ট মাধ্যম যোগ, নাম ও নম্বর পরিবর্তন, চালু/বন্ধ বা ডিলিট করুন। চালু থাকা মাধ্যমগুলো সাথে সাথে ইউজার প্যানেলে দেখাবে।'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleAddPaymentMethod({
                          kind: 'bank',
                          nameEn: 'Bank Transfer',
                          nameBn: 'ব্যাংক ট্রান্সফার',
                          accountType: 'Savings',
                        })
                      }
                      disabled={(draftConfig.paymentMethods || []).length >= 24}
                      className="inline-flex items-center gap-1 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                    >
                      <Landmark className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'en' ? '+ Add Bank Account' : '+ ব্যাংক একাউন্ট যোগ করুন'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleAddPaymentMethod({
                          id: 'upay',
                          kind: 'mfs',
                          nameEn: 'Upay',
                          nameBn: 'উপায়',
                          accountType: 'Personal (Send Money)',
                        })
                      }
                      disabled={(draftConfig.paymentMethods || []).length >= 24}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#08101C] hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      <span>{lang === 'en' ? 'Upay' : 'উপায়'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddPaymentMethod({kind: 'mfs'})}
                      disabled={(draftConfig.paymentMethods || []).length >= 24}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{lang === 'en' ? 'Add MFS / Custom' : 'নতুন মাধ্যম যোগ করুন'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResetDefaultPaymentMethods}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{lang === 'en' ? 'Reset' : 'ডিফল্ট'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(draftConfig.paymentMethods || []).map((pm, idx) => {
                    const isBankCard = isBankPaymentMethod(pm);
                    const cardTitle = isBankCard
                      ? pm.bankName?.trim()
                        ? `${lang === 'bn' ? 'ব্যাংক ট্রান্সফার' : 'Bank Transfer'} · ${pm.bankName.trim()}`
                        : lang === 'bn'
                        ? 'ব্যাংক ট্রান্সফার'
                        : 'Bank Transfer'
                      : lang === 'bn'
                      ? pm.nameBn || pm.nameEn
                      : pm.nameEn;

                    return (
                      <div
                        key={`${pm.id}_${idx}`}
                        className={`rounded-xl border p-3.5 space-y-2.5 transition-opacity ${
                          pm.enabled
                            ? isBankCard
                              ? 'border-sky-500/35 bg-sky-500/[0.04] dark:bg-[#08101C]'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#08101C]'
                            : 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-100/50 dark:bg-[#08101C]/40 opacity-75'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {isBankCard && (
                              <Landmark className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                            )}
                            <span
                              className={`text-[11px] font-bold truncate ${
                                isBankCard
                                  ? 'text-sky-700 dark:text-sky-300'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              #{idx + 1} · {cardTitle}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdatePaymentMethod(idx, {enabled: !pm.enabled})
                              }
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10.5px] font-bold cursor-pointer ${
                                pm.enabled
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {pm.enabled ? (
                                <Eye className="h-3 w-3" />
                              ) : (
                                <EyeOff className="h-3 w-3" />
                              )}
                              <span>
                                {pm.enabled
                                  ? lang === 'en'
                                    ? 'Active'
                                    : 'চালু'
                                  : lang === 'en'
                                  ? 'Hidden'
                                  : 'লুকানো'}
                              </span>
                            </button>
                            {(draftConfig.paymentMethods || []).length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleDeletePaymentMethod(idx)}
                                title={
                                  isBankCard
                                    ? lang === 'en'
                                      ? 'Delete bank account'
                                      : 'ব্যাংক একাউন্ট ডিলিট করুন'
                                    : lang === 'en'
                                    ? 'Remove method'
                                    : 'মাধ্যম মুছুন'
                                }
                                className="inline-flex items-center justify-center rounded-md border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 p-1 text-rose-600 dark:text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        {isBankCard ? (
                          <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] font-semibold mb-1 text-slate-600 dark:text-slate-400">
                                  {lang === 'en' ? 'Bank Name' : 'ব্যাংক নেম'}
                                </label>
                                <input
                                  type="text"
                                  maxLength={80}
                                  value={pm.bankName || ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    handleUpdatePaymentMethod(idx, {
                                      bankName: val,
                                      nameEn: val.trim()
                                        ? `Bank Transfer (${val.trim()})`
                                        : 'Bank Transfer',
                                      nameBn: val.trim()
                                        ? `ব্যাংক ট্রান্সফার (${val.trim()})`
                                        : 'ব্যাংক ট্রান্সফার',
                                    });
                                  }}
                                  placeholder={
                                    lang === 'en'
                                      ? 'e.g. Dutch-Bangla Bank / Islami Bank'
                                      : 'যেমন: ডাচ-বাংলা ব্যাংক / ইসলামী ব্যাংক'
                                  }
                                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs font-semibold"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-semibold mb-1 text-slate-600 dark:text-slate-400">
                                  {lang === 'en' ? 'Branch Name' : 'ব্রাঞ্চ নেম'}
                                </label>
                                <input
                                  type="text"
                                  maxLength={80}
                                  value={pm.branchName || ''}
                                  onChange={(e) =>
                                    handleUpdatePaymentMethod(idx, {branchName: e.target.value})
                                  }
                                  placeholder={
                                    lang === 'en'
                                      ? 'e.g. Motijheel / Gulshan Branch'
                                      : 'যেমন: মতিঝিল / গুলশান শাখা'
                                  }
                                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] font-semibold mb-1 text-slate-600 dark:text-slate-400">
                                  {lang === 'en' ? 'Account Number' : 'একাউন্ট নাম্বার'}
                                </label>
                                <input
                                  type="text"
                                  maxLength={80}
                                  value={pm.accountNumber}
                                  onChange={(e) =>
                                    handleUpdatePaymentMethod(idx, {
                                      accountNumber: e.target.value,
                                    })
                                  }
                                  placeholder="e.g. 2050123456789"
                                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs font-mono"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-semibold mb-1 text-slate-600 dark:text-slate-400">
                                  {lang === 'en' ? 'Account Name' : 'একাউন্ট নেম'}
                                </label>
                                <input
                                  type="text"
                                  maxLength={80}
                                  value={pm.accountName || ''}
                                  onChange={(e) =>
                                    handleUpdatePaymentMethod(idx, {
                                      accountName: e.target.value,
                                    })
                                  }
                                  placeholder={
                                    lang === 'en'
                                      ? 'Account Holder Name'
                                      : 'একাউন্ট হোল্ডারের নাম'
                                  }
                                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs font-semibold"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] font-semibold mb-1 text-slate-600 dark:text-slate-400">
                                  {lang === 'en' ? 'Routing Number' : 'রাউটিং নাম্বার'}
                                </label>
                                <input
                                  type="text"
                                  maxLength={40}
                                  value={pm.routingNumber || ''}
                                  onChange={(e) =>
                                    handleUpdatePaymentMethod(idx, {
                                      routingNumber: e.target.value,
                                    })
                                  }
                                  placeholder="e.g. 090270019"
                                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs font-mono"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-semibold mb-1 text-slate-600 dark:text-slate-400">
                                  {lang === 'en' ? 'Account Type' : 'অ্যাকাউন্টের ধরন'}
                                </label>
                                <input
                                  type="text"
                                  maxLength={60}
                                  value={pm.accountType}
                                  onChange={(e) =>
                                    handleUpdatePaymentMethod(idx, {
                                      accountType: e.target.value,
                                    })
                                  }
                                  placeholder={
                                    lang === 'en'
                                      ? 'Savings / Current / Business'
                                      : 'সেভিংস / কারেন্ট / বিজনেস'
                                  }
                                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold mb-1 text-slate-600 dark:text-slate-400">
                                {lang === 'en'
                                  ? 'Extra Note (Optional)'
                                  : 'অতিরিক্ত নির্দেশনা (ঐচ্ছিক)'}
                              </label>
                              <input
                                type="text"
                                maxLength={180}
                                value={pm.note}
                                onChange={(e) =>
                                  handleUpdatePaymentMethod(idx, {note: e.target.value})
                                }
                                placeholder={
                                  lang === 'en'
                                    ? 'e.g. NPSB / BEFTN supported · Reference: Your Name'
                                    : 'যেমন: NPSB / BEFTN সাপোর্টেড · রেফারেন্স: আপনার নাম'
                                }
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs"
                              />
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] font-semibold mb-1 text-slate-600 dark:text-slate-400">
                                  {lang === 'en' ? 'Method Name (EN)' : 'মাধ্যমের নাম (ইংরেজি)'}
                                </label>
                                <input
                                  type="text"
                                  maxLength={60}
                                  value={pm.nameEn}
                                  onChange={(e) =>
                                    handleUpdatePaymentMethod(idx, {nameEn: e.target.value})
                                  }
                                  placeholder="e.g. bKash, Nagad, Rocket"
                                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs font-semibold"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-semibold mb-1 text-slate-600 dark:text-slate-400">
                                  {lang === 'en' ? 'Method Name (BN)' : 'মাধ্যমের নাম (বাংলা)'}
                                </label>
                                <input
                                  type="text"
                                  maxLength={60}
                                  value={pm.nameBn}
                                  onChange={(e) =>
                                    handleUpdatePaymentMethod(idx, {nameBn: e.target.value})
                                  }
                                  placeholder="যেমন: বিকাশ, নগদ, রকেট"
                                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs font-semibold"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] font-semibold mb-1 text-slate-600 dark:text-slate-400">
                                  {lang === 'en' ? 'Account / Number' : 'অ্যাকাউন্ট / মোবাইল নম্বর'}
                                </label>
                                <input
                                  type="text"
                                  maxLength={80}
                                  value={pm.accountNumber}
                                  onChange={(e) =>
                                    handleUpdatePaymentMethod(idx, {
                                      accountNumber: e.target.value,
                                    })
                                  }
                                  placeholder="017XXXXXXXX"
                                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs font-mono"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-semibold mb-1 text-slate-600 dark:text-slate-400">
                                  {lang === 'en' ? 'Account Type' : 'অ্যাকাউন্টের ধরন'}
                                </label>
                                <input
                                  type="text"
                                  maxLength={60}
                                  value={pm.accountType}
                                  onChange={(e) =>
                                    handleUpdatePaymentMethod(idx, {accountType: e.target.value})
                                  }
                                  placeholder="Personal / Merchant / Agent"
                                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold mb-1 text-slate-600 dark:text-slate-400">
                                {lang === 'en'
                                  ? 'Extra Info (Optional)'
                                  : 'অতিরিক্ত নির্দেশনা (ঐচ্ছিক)'}
                              </label>
                              <input
                                type="text"
                                maxLength={180}
                                value={pm.note}
                                onChange={(e) =>
                                  handleUpdatePaymentMethod(idx, {note: e.target.value})
                                }
                                placeholder={
                                  lang === 'en'
                                    ? 'e.g. Send Money only · Reference: Your Name'
                                    : 'যেমন: শুধুমাত্র সেন্ড মানি করুন · রেফারেন্স: আপনার নাম'
                                }
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs"
                              />
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* WhatsApp Support & Notices */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {lang === 'en' ? 'WhatsApp Support Number' : 'হোয়াটসঅ্যাপ সাপোর্ট নম্বর'}
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={draftConfig.whatsappNumber}
                      onChange={(e) =>
                        setDraftConfig({...draftConfig, whatsappNumber: e.target.value})
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#08101C] px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Payment Notice (English)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={400}
                      value={draftConfig.supportNoticeEn}
                      onChange={(e) =>
                        setDraftConfig({...draftConfig, supportNoticeEn: e.target.value})
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#08101C] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      পেমেন্ট নির্দেশনা (বাংলা)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={400}
                      value={draftConfig.supportNoticeBn}
                      onChange={(e) =>
                        setDraftConfig({...draftConfig, supportNoticeBn: e.target.value})
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#08101C] px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Android Direct APK Download Settings (Customer-Safe Distribution) */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Smartphone className="h-4 w-4 text-emerald-500" />
                      <span>
                        {lang === 'en'
                          ? 'Android App Direct Download (.APK) — Customer Panel'
                          : 'এন্ড্রোয়েড অ্যাপ সরাসরি ডাউনলোড (.APK) — কাস্টমার প্যানেল'}
                      </span>
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {lang === 'en'
                        ? 'Customers never see the Android source code. Paste your compiled .APK HTTPS link (Google Drive share link or direct APK URL) so customers can download & install directly.'
                        : 'কাস্টমাররা কখনোই সোর্স কোড দেখবে না। আপনার তৈরি করা .APK ফাইলের HTTPS লিংক (Google Drive শেয়ার লিংক বা ডিরেক্ট লিংক) এখানে দিলে কাস্টমার সরাসরি অ্যাপ ডাউনলোড করতে পারবে।'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const {exportAndroidKotlinZip} = await import('../utils/bundleExporter');
                      await exportAndroidKotlinZip('SMP-APK');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-300 cursor-pointer shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'en'
                        ? 'Admin Source ZIP (To Build APK)'
                        : 'অ্যাডমিন সোর্স ZIP (APK বিল্ড করতে)'}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="md:col-span-3">
                    <label className="block text-xs font-semibold mb-1">
                      {lang === 'en'
                        ? 'Direct Android APK Download URL (https://...)'
                        : 'সরাসরি Android APK ডাউনলোড লিংক (https://...)'}
                    </label>
                    <input
                      type="url"
                      maxLength={600}
                      value={draftConfig.androidApkUrl || ''}
                      onChange={(e) =>
                        setDraftConfig({...draftConfig, androidApkUrl: e.target.value})
                      }
                      placeholder="https://drive.google.com/file/d/.../view  or  https://.../SlotMasterOTP.apk"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#08101C] px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {lang === 'en' ? 'APK Version' : 'APK ভার্সন'}
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={draftConfig.androidApkVersion || currentVersion}
                      onChange={(e) =>
                        setDraftConfig({...draftConfig, androidApkVersion: e.target.value})
                      }
                      placeholder={currentVersion}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#08101C] px-3 py-2 text-xs font-mono"
                    />
                  </div>
                </div>

                {draftConfig.androidApkUrl && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#08101C] px-3 py-2 text-[11px]">
                    {normalizeDirectApkUrl(draftConfig.androidApkUrl) ? (
                      <>
                        <span className="text-emerald-700 dark:text-emerald-300 font-semibold truncate">
                          {lang === 'en' ? 'Direct download ready:' : 'ডিরেক্ট ডাউনলোড লিংক প্রস্তুত:'}{' '}
                          <span className="font-mono">
                            {normalizeDirectApkUrl(draftConfig.androidApkUrl)}
                          </span>
                        </span>
                        <a
                          href={normalizeDirectApkUrl(draftConfig.androidApkUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-sky-600 dark:text-sky-400 hover:underline shrink-0"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>{lang === 'en' ? 'Test Link' : 'লিংক টেস্ট'}</span>
                        </a>
                      </>
                    ) : (
                      <span className="text-rose-600 dark:text-rose-400 font-semibold">
                        {lang === 'en'
                          ? 'Please enter a valid https:// URL for the APK download.'
                          : 'দয়া করে সঠিক https:// লিংক দিন।'}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Sequential App Version Release & Live Panel Notification Broadcast */}
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/[0.06] dark:bg-[#0B1524] p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <BellRing className="h-4 w-4 text-amber-500" />
                      <span>
                        {lang === 'en'
                          ? 'Version Update & Live Notification Broadcast (0 → 1 → 2 → 3)'
                          : 'ভার্সন আপডেট ও লাইভ নোটিফিকেশন সিস্টেম (০ → ১ → ২ → ৩)'}
                      </span>
                    </h4>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                      {lang === 'en'
                        ? `Current live version: v${currentVersion}. Clicking publish increments sequentially to v${nextAutoVersion}, updates the version number across all panels, and notifies every user.`
                        : `বর্তমান লাইভ ভার্সন: v${currentVersion}। নিচের বাটনে ক্লিক করলে ভার্সন ধারাবাহিকভাবে v${nextAutoVersion}-এ বাড়বে, প্রতিটি প্যানেলের ভার্সন নাম্বার পরিবর্তন হবে এবং সবার কাছে আপডেট নোটিফিকেশন যাবে।`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs font-mono font-bold tabular-nums shrink-0">
                    <span className="text-slate-500">v{currentVersion}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-amber-500" />
                    <span className="text-emerald-600 dark:text-emerald-400">
                      v{nextAutoVersion}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      {lang === 'en'
                        ? 'Update Note (Bengali — optional)'
                        : 'আপডেট নোটিফিকেশন বার্তা (বাংলা — ঐচ্ছিক)'}
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={versionNoteBn}
                      onChange={(e) => setVersionNoteBn(e.target.value)}
                      placeholder={`নতুন ভার্সন v${nextAutoVersion} আপডেট হয়েছে — পারফরম্যান্স ও নতুন ফিচার যুক্ত হয়েছে।`}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#08101C] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      {lang === 'en'
                        ? 'Update Note (English — optional)'
                        : 'আপডেট নোটিফিকেশন বার্তা (ইংরেজি — ঐচ্ছিক)'}
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={versionNoteEn}
                      onChange={(e) => setVersionNoteEn(e.target.value)}
                      placeholder={`Version v${nextAutoVersion} is live with speed & reliability improvements.`}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#08101C] px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'en'
                      ? 'Automatically updates Header, Footer, Login Gate, Android Bridge & Extension version numbers.'
                      : 'হেডার, ফুটার, লগইন পেজ, এন্ড্রোয়েড ও এক্সটেনশনসহ প্রতিটি প্যানেলের ভার্সন অটো আপডেট হবে।'}
                  </span>
                  <button
                    type="button"
                    disabled={publishingVersion}
                    onClick={() => void handlePublishNextVersion()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 px-4 py-2 text-xs font-bold text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ArrowUpCircle className="h-3.5 w-3.5" />
                    <span>
                      {publishingVersion
                        ? lang === 'en'
                          ? 'Publishing...'
                          : 'প্রকাশ হচ্ছে...'
                        : lang === 'en'
                        ? `Publish v${nextAutoVersion} (+1) & Notify All`
                        : `v${nextAutoVersion} (+1) প্রকাশ ও নোটিফিকেশন পাঠান`}
                    </span>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={savingConfig}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>
                  {savingConfig
                    ? lang === 'en'
                      ? 'Saving...'
                      : 'সেভ হচ্ছে...'
                    : lang === 'en'
                    ? 'Save All Packages, APK & Payment Settings'
                    : 'সব প্যাকেজ, APK ও পেমেন্ট সেটিংস সেভ করুন'}
                </span>
              </button>
            </form>
          )}

          {/* Tab 6: Live Broadcast Notice & Admin Activity Audit Log */}
          {adminTab === 'broadcast' && (
            <div className="space-y-6">
              {/* Live Broadcast Composer */}
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/[0.04] dark:bg-[#0A1320] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Megaphone className="h-4 w-4 text-rose-500" />
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {lang === 'en'
                        ? 'Live Broadcast Notice (All Active Users)'
                        : 'লাইভ নোটিশ ব্রডকাস্ট (সব ইউজারের প্যানেলে)'}
                    </h4>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                      config.broadcastActive
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {config.broadcastActive
                      ? lang === 'en'
                        ? 'LIVE NOW'
                        : 'এখন চালু আছে'
                      : lang === 'en'
                      ? 'OFF'
                      : 'বন্ধ আছে'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      {id: 'info' as const, en: 'Info (Blue)', bn: 'সাধারণ (নীল)'},
                      {id: 'warning' as const, en: 'Important (Amber)', bn: 'গুরুত্বপূর্ণ (কমলা)'},
                      {id: 'urgent' as const, en: 'Urgent (Red)', bn: 'জরুরি (লাল)'},
                    ] as const
                  ).map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => setBroadcastLevel(lvl.id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                        broadcastLevel === lvl.id
                          ? lvl.id === 'urgent'
                            ? 'border-rose-500 bg-rose-600 text-white'
                            : lvl.id === 'warning'
                            ? 'border-amber-500 bg-amber-500 text-slate-950'
                            : 'border-sky-500 bg-sky-600 text-white'
                          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#08101C] text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {lang === 'en' ? lvl.en : lvl.bn}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {lang === 'en' ? 'Headline (Bengali)' : 'শিরোনাম (বাংলা)'}
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={broadcastTitleBn}
                      onChange={(e) => setBroadcastTitleBn(e.target.value)}
                      placeholder="যেমন: আজ রাত ৮টায় IVAC স্লট ওপেন হতে পারে"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#08101C] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {lang === 'en' ? 'Headline (English)' : 'শিরোনাম (ইংরেজি)'}
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={broadcastTitleEn}
                      onChange={(e) => setBroadcastTitleEn(e.target.value)}
                      placeholder="e.g., IVAC Slot Drop Alert Tonight at 8:00 PM"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#08101C] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {lang === 'en' ? 'Message (Bengali)' : 'বিস্তারিত বার্তা (বাংলা)'}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={400}
                      value={broadcastMessageBn}
                      onChange={(e) => setBroadcastMessageBn(e.target.value)}
                      placeholder="সব ইউজারদের উদ্দেশ্যে জরুরি নির্দেশনা লিখুন..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#08101C] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {lang === 'en' ? 'Message (English)' : 'বিস্তারিত বার্তা (ইংরেজি)'}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={400}
                      value={broadcastMessageEn}
                      onChange={(e) => setBroadcastMessageEn(e.target.value)}
                      placeholder="Write an announcement that appears immediately on all user screens..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#08101C] px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {config.broadcastActive && (
                    <button
                      type="button"
                      disabled={publishingBroadcast}
                      onClick={() => void handlePublishBroadcast(false)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:bg-slate-100 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5 text-rose-500" />
                      <span>{lang === 'en' ? 'Clear Active Notice' : 'নোটিশ বন্ধ করুন'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={publishingBroadcast}
                    onClick={() => void handlePublishBroadcast(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                  >
                    <Megaphone className="h-3.5 w-3.5" />
                    <span>
                      {publishingBroadcast
                        ? lang === 'en'
                          ? 'Broadcasting...'
                          : 'পাঠানো হচ্ছে...'
                        : lang === 'en'
                        ? 'Broadcast Live Notice to All Users'
                        : 'সব ইউজারকে লাইভ নোটিশ পাঠান'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Immutable Admin Activity Audit Log */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0A1320] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-sky-500" />
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {lang === 'en'
                        ? `Admin Activity Audit Log (${auditLogs.length})`
                        : `অ্যাডমিন অ্যাক্টিভিটি অডিট লগ (${auditLogs.length})`}
                    </h4>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={auditFilterAction}
                      onChange={(e) => setAuditFilterAction(e.target.value)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#08101C] px-2.5 py-1.5 text-xs"
                    >
                      <option value="all">{lang === 'en' ? 'All Actions' : 'সব অ্যাকশন'}</option>
                      <option value="approve_request">Approve Request</option>
                      <option value="grant_trial">Grant Trial</option>
                      <option value="reject_request">Reject Request</option>
                      <option value="suspend_user">Suspend User</option>
                      <option value="reactivate_user">Reactivate User</option>
                      <option value="reset_device">Reset Device</option>
                      <option value="force_logout">Remote Logout</option>
                      <option value="create_license_key">Create Key</option>
                      <option value="bulk_license_keys">Bulk Keys</option>
                      <option value="revoke_license_key">Revoke Key</option>
                      <option value="publish_version">Publish Version</option>
                      <option value="publish_broadcast">Publish Broadcast</option>
                      <option value="update_config">Update Config</option>
                    </select>
                    <button
                      type="button"
                      disabled={loadingAudit}
                      onClick={() => void loadAuditLogs()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loadingAudit ? 'animate-spin' : ''}`} />
                      <span>{lang === 'en' ? 'Refresh' : 'রিফ্রেশ'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={auditLogs.length === 0}
                      onClick={() => {
                        const stamp = new Date().toISOString().slice(0, 10);
                        triggerCsvDownload(
                          `Slot-Master-Pro-Audit-Log-${stamp}.csv`,
                          ['Time', 'Action', 'Admin Email', 'Target', 'Summary'],
                          auditLogs.map((entry) => [
                            entry.createdAt?.toDate ? entry.createdAt.toDate().toISOString() : '',
                            entry.action,
                            entry.actorEmail,
                            entry.targetLabel || entry.targetId,
                            entry.summary,
                          ])
                        );
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 disabled:opacity-50 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{lang === 'en' ? 'Audit CSV' : 'অডিট CSV'}</span>
                    </button>
                  </div>
                </div>

                {auditLogs.filter((l) => auditFilterAction === 'all' || l.action === auditFilterAction).length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    {loadingAudit
                      ? lang === 'en'
                        ? 'Loading audit trail...'
                        : 'অডিট লগ লোড হচ্ছে...'
                      : lang === 'en'
                      ? 'No audit records yet. Approvals, suspensions, keys, broadcasts & version updates are recorded automatically.'
                      : 'এখনো কোনো অডিট রেকর্ড নেই। অনুমোদন, সাসপেন্ড, লাইসেন্স কী, নোটিশ ও ভার্সন আপডেট স্বয়ংক্রিয়ভাবে এখানে সংরক্ষিত হবে।'}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
                    {auditLogs
                      .filter((l) => auditFilterAction === 'all' || l.action === auditFilterAction)
                      .map((entry) => {
                        const when = entry.createdAt?.toDate
                          ? entry.createdAt.toDate().toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB')
                          : '';
                        return (
                          <div
                            key={entry.id}
                            className="py-2.5 flex flex-wrap items-start justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-slate-700 dark:text-slate-200">
                                  {entry.action}
                                </span>
                                {entry.targetLabel && (
                                  <span className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[260px]">
                                    {entry.targetLabel}
                                  </span>
                                )}
                              </div>
                              <p className="text-slate-600 dark:text-slate-300">{entry.summary}</p>
                            </div>
                            <div className="text-right text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                              <div>{when}</div>
                              <div className="text-[10.5px] opacity-80">{entry.actorEmail}</div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 6: Dedicated Admin Shortcut Keys Sub-Menu */}
          {adminTab === 'shortcuts' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-violet-500/30 bg-white dark:bg-[#0A1320] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-violet-500/35 bg-violet-500/12 text-violet-600 dark:text-violet-400">
                      <Keyboard className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {lang === 'en'
                          ? 'All Keyboard Shortcuts List (10 Shortcuts)'
                          : 'সকল কীবোর্ড শর্টকাট কী-এর তালিকা (১০টি শর্টকাট)'}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'en'
                          ? 'Complete hotkey directory for fast live IVAC slot drops — automatically ignored while typing inside inputs.'
                          : 'স্লট ছাড়ার ব্যস্ত সময়ে দ্রুত কাজের সম্পূর্ণ শর্টকাট তালিকা — ইনপুট বক্সে টাইপ করার সময় স্বয়ংক্রিয়ভাবে বন্ধ থাকে।'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const lines =
                        lang === 'en'
                          ? [
                              'Slot Master Pro — All Keyboard Shortcuts:',
                              '• Alt + S : Start / Pause selected profiles',
                              '• Alt + T : Toggle Turbo (0.7s) / Balanced speed',
                              '• Alt + M : Quick Mute / Unmute sound & Stop Emergency Siren',
                              '• Alt + N : Switch to Next Profile in queue',
                              '• Alt + L : Multi Sign-In across all selected profiles',
                              '• Alt + R : Check Live IVAC Date Server immediately',
                              '• Alt + 1 : Switch to Detailed Cards View',
                              '• Alt + 2 : Switch to Live Status Grid View',
                              '• Alt + 3 : Switch to Split Console View (Runners + OTP)',
                              '• Enter (in OTP box) : Push OTP & Auto Sign-In immediately',
                            ]
                          : [
                              'Slot Master Pro — সকল কীবোর্ড শর্টকাট লিস্ট:',
                              '• Alt + S : নির্বাচিত প্রোফাইল স্টার্ট / পজ',
                              '• Alt + T : টার্বো (০.৭সে.) ও ব্যালেন্সড স্পিড পরিবর্তন',
                              '• Alt + M : দ্রুত সাউন্ড মিউট/আনমিউট ও সাইরেন বন্ধ',
                              '• Alt + N : দ্রুত পরের প্রোফাইলে যান',
                              '• Alt + L : নির্বাচিত সব প্রোফাইলে একসাথে মাল্টি সাইন-ইন হিট',
                              '• Alt + R : লাইভ IVAC ডেট সার্ভার তাৎক্ষণিক চেক',
                              '• Alt + 1 : কার্ড ভিউ মোড চালু',
                              '• Alt + 2 : লাইভ স্ট্যাটাস গ্রিড মোড চালু',
                              '• Alt + 3 : স্প্লিট কনসোল মোড (রানার + লাইভ OTP)',
                              '• Enter (OTP বক্সে) : OTP পাঠিয়ে সাথে সাথে অটো সাইন-ইন',
                            ];
                      void copyWithFeedback(lines.join('\n'), 'admin-shortcuts-list');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/10 hover:bg-violet-500/20 px-3 py-1.5 text-xs font-bold text-violet-700 dark:text-violet-300 cursor-pointer whitespace-nowrap"
                  >
                    {copiedId === 'admin-shortcuts-list' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {copiedId === 'admin-shortcuts-list'
                        ? lang === 'en'
                          ? 'Copied!'
                          : 'কপি হয়েছে!'
                        : lang === 'en'
                        ? 'Copy Full List'
                        : 'সম্পূর্ণ তালিকা কপি'}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {[
                    {
                      keys: 'Alt + S',
                      catEn: 'Runner',
                      catBn: 'রানার',
                      titleEn: 'Start / Pause Selected',
                      titleBn: 'নির্বাচিত প্রোফাইল স্টার্ট / পজ',
                      descEn: 'Starts all selected profiles, or pauses them if any selected profile is running.',
                      descBn: 'নির্বাচিত সব প্রোফাইল চালু করে অথবা চালু থাকলে পজ করে।',
                    },
                    {
                      keys: 'Alt + T',
                      catEn: 'Speed',
                      catBn: 'স্পিড',
                      titleEn: 'Turbo (0.7s) ↔ Balanced',
                      titleBn: 'টার্বো (০.৭সে.) ↔ ব্যালেন্সড',
                      descEn: 'Instantly toggles high-speed Turbo 0.7s mode and Balanced 1.5s retry preset.',
                      descBn: 'এক চাপে দ্রুতগতির টার্বো (০.৭সে.) ও ব্যালেন্সড মোড বদলান।',
                    },
                    {
                      keys: 'Alt + M',
                      catEn: 'Audio',
                      catBn: 'সাউন্ড',
                      titleEn: 'Mute Sound & Stop Siren',
                      titleBn: 'সাউন্ড মিউট ও সাইরেন বন্ধ',
                      descEn: 'Quickly mutes/unmutes all alert audio and silences the slot-found emergency siren.',
                      descBn: 'সব অ্যালার্ট সাউন্ড মিউট/আনমিউট করে এবং সাইরেন বন্ধ করে।',
                    },
                    {
                      keys: 'Alt + N',
                      catEn: 'Profile',
                      catBn: 'প্রোফাইল',
                      titleEn: 'Switch to Next Profile',
                      titleBn: 'পরের প্রোফাইলে যান',
                      descEn: 'Cycles immediately to the next profile in your active queue.',
                      descBn: 'কিউতে থাকা পরবর্তী প্রোফাইলে সাথে সাথে সুইচ করে।',
                    },
                    {
                      keys: 'Alt + L',
                      catEn: 'Sign-In',
                      catBn: 'সাইন-ইন',
                      titleEn: 'Multi Sign-In Hit',
                      titleBn: 'মাল্টি সাইন-ইন হিট',
                      descEn: 'Triggers simultaneous live IVAC Sign-In across all selected profiles.',
                      descBn: 'নির্বাচিত সব প্রোফাইলের লাইভ ট্যাবে একসাথে সাইন-ইন হিট করে।',
                    },
                    {
                      keys: 'Alt + R',
                      catEn: 'Server',
                      catBn: 'সার্ভার',
                      titleEn: 'Check Live Date Server',
                      titleBn: 'লাইভ ডেট সার্ভার চেক',
                      descEn: 'Probes the live IVAC date server immediately for open slots.',
                      descBn: 'তাৎক্ষণিকভাবে লাইভ IVAC ডেট সার্ভার স্ট্যাটাস চেক করে।',
                    },
                    {
                      keys: 'Alt + 1',
                      catEn: 'View',
                      catBn: 'ভিউ',
                      titleEn: 'Detailed Cards View',
                      titleBn: 'বিস্তারিত কার্ড ভিউ',
                      descEn: 'Switches Run Console layout to full profile runner cards.',
                      descBn: 'রান কনসোলকে বিস্তারিত প্রোফাইল কার্ড ভিউতে নেয়।',
                    },
                    {
                      keys: 'Alt + 2',
                      catEn: 'View',
                      catBn: 'ভিউ',
                      titleEn: 'Live Status Grid View',
                      titleBn: 'লাইভ স্ট্যাটাস গ্রিড',
                      descEn: 'Switches Run Console to the compact tabular status matrix & tab launcher.',
                      descBn: 'সব প্রোফাইলের কম্প্যাক্ট টেবিল স্ট্যাটাস গ্রিড চালু করে।',
                    },
                    {
                      keys: 'Alt + 3',
                      catEn: 'View',
                      catBn: 'ভিউ',
                      titleEn: 'Split Console View',
                      titleBn: 'স্প্লিট কনসোল ভিউ',
                      descEn: 'Opens side-by-side Split Console with Active Runners & Live OTP hub.',
                      descBn: 'পাশাপাশি সক্রিয় রানার ও লাইভ OTP স্প্লিট কনসোল দেখায়।',
                    },
                    {
                      keys: 'Enter',
                      catEn: 'OTP Box',
                      catBn: 'OTP বক্স',
                      titleEn: 'Push OTP & Auto Sign-In',
                      titleBn: 'OTP পাঠিয়ে অটো সাইন-ইন',
                      descEn: 'Press Enter inside any profile OTP field (4+ digits) to push & sign in live.',
                      descBn: 'প্রোফাইলের OTP বক্সে ৪+ সংখ্যা লিখে Enter চাপলে সাথে সাথে সাইন-ইন হয়।',
                    },
                  ].map((sc) => (
                    <div
                      key={sc.keys}
                      className="flex items-start justify-between gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#08101C] px-3.5 py-2.5"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {lang === 'en' ? sc.titleEn : sc.titleBn}
                          </span>
                          <span className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-600 dark:text-slate-300 leading-none">
                            {lang === 'en' ? sc.catEn : sc.catBn}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                          {lang === 'en' ? sc.descEn : sc.descBn}
                        </p>
                      </div>
                      <kbd className="shrink-0 rounded-md border border-violet-500/40 bg-violet-500/10 px-2.5 py-1 font-mono text-[11px] font-bold text-violet-700 dark:text-violet-300 whitespace-nowrap">
                        {sc.keys}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
          </div>
        </section>
      )}
    </div>
  );
}
