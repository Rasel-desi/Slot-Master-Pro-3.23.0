import {useEffect, useMemo, useRef, useState} from 'react';
import type {User} from 'firebase/auth';
import {
  ArrowUpCircle,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FlaskConical,
  KeyRound,
  Landmark,
  Laptop,
  Layers,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MessageCircle,
  Moon,
  PlayCircle,
  Puzzle,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Timer,
  UserPlus,
  XCircle,
} from 'lucide-react';
import type {Language, ThemeMode} from '../types';
import {
  claimSelfServiceTrial,
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_SUBSCRIPTION_PACKAGES,
  ensureLoginApprovalRequest,
  fetchMySubscriptionRequests,
  formatDurationLabel,
  formatFirebaseAuthError,
  formatShortDate,
  getPaymentMethodLabel,
  getWebPortalUrl,
  isBankPaymentMethod,
  normalizeLicenseKeyInput,
  redeemLicenseKey,
  refreshCurrentAuthUser,
  resendVerificationEmail,
  sendPasswordReset,
  signInWithEmailPassword,
  signInWithGoogle,
  signOutUser,
  signUpWithEmailPassword,
  submitSubscriptionRequest,
  submitTrialAccessRequest,
  subscribeMySubscriptionRequests,
  verifyExtensionAccessPass,
  type PaymentMethodConfig,
  type RequestPaymentMethod,
  type SubscriptionAppConfig,
  type SubscriptionPackage,
  type SubscriptionRequestRecord,
  type UserSubscriptionRecord,
  type VerifiedExtPassInfo,
} from '../utils/subscriptionService';
import {PreApprovalDemoSandbox} from './PreApprovalDemoSandbox';
import {VersionUpdateBanner} from './VersionUpdateBanner';
import {ExtensionQuickUpdaterModal} from './ExtensionQuickUpdaterModal';
import {
  APP_BASE_NAME,
  BUILD_APP_VERSION,
  formatBrandTitle,
  resolveHighestVersion,
} from '../utils/appVersion';
import extensionIconUrl from '../assets/images/ivac_extension_icon_1797159605518.jpg';

interface SubscriptionGateProps {
  lang: Language;
  appVersion?: string;
  lastSeenVersion?: string;
  onAcknowledgeVersion?: () => void;
  onLangChange: (lang: Language) => void;
  theme: ThemeMode;
  onThemeToggle: () => void;
  isExtensionMode: boolean;
  user: User | null;
  subscription: UserSubscriptionRecord | null;
  config: SubscriptionAppConfig;
  onRefreshStatus: () => void;
  onExtPassVerified: (info: VerifiedExtPassInfo) => void;
}

export function SubscriptionGate({
  lang,
  appVersion,
  lastSeenVersion,
  onAcknowledgeVersion,
  onLangChange,
  theme,
  onThemeToggle,
  isExtensionMode,
  user,
  subscription,
  config,
  onRefreshStatus,
  onExtPassVerified,
}: SubscriptionGateProps) {
  const effectiveVersion = resolveHighestVersion(BUILD_APP_VERSION, config.appVersion, appVersion);
  const liveBrand = formatBrandTitle(effectiveVersion);
  const visiblePackages = useMemo<SubscriptionPackage[]>(() => {
    const enabled = (config.packages || []).filter((p) => p.enabled !== false);
    return enabled.length > 0 ? enabled : DEFAULT_SUBSCRIPTION_PACKAGES;
  }, [config.packages]);

  const [gateTab, setGateTab] = useState<'subscription' | 'demo'>('subscription');
  const [selectedPlanId, setSelectedPlanId] = useState<string>(visiblePackages[0]?.id || 'monthly');
  const [activeMode, setActiveMode] = useState<'subscribe' | 'license'>('subscribe');
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!visiblePackages.some((p) => p.id === selectedPlanId) && visiblePackages[0]) {
      setSelectedPlanId(visiblePackages[0].id);
    }
  }, [visiblePackages, selectedPlanId]);

  const selectedPkg = useMemo(
    () => visiblePackages.find((p) => p.id === selectedPlanId) || visiblePackages[0],
    [visiblePackages, selectedPlanId]
  );

  const activePaymentMethods = useMemo<PaymentMethodConfig[]>(() => {
    const enabled = (config.paymentMethods || []).filter((pm) => pm.enabled !== false);
    if (enabled.length > 0) return enabled;
    return DEFAULT_PAYMENT_METHODS.filter((pm) => pm.enabled);
  }, [config.paymentMethods]);

  // Payment request form
  const [phone, setPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<RequestPaymentMethod>(
    activePaymentMethods[0]?.id || 'bkash'
  );

  useEffect(() => {
    if (
      activePaymentMethods.length > 0 &&
      !activePaymentMethods.some((pm) => pm.id === paymentMethod)
    ) {
      setPaymentMethod(activePaymentMethods[0].id);
    }
  }, [activePaymentMethods, paymentMethod]);
  const [transactionId, setTransactionId] = useState('');
  const [note, setNote] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);
  const [reqFeedback, setReqFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);
  const [myRequests, setMyRequests] = useState<SubscriptionRequestRecord[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);

  // License key redemption form
  const [licenseInput, setLicenseInput] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [keyFeedback, setKeyFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);

  // Chrome extension signed pass form
  const [extPassInput, setExtPassInput] = useState('');
  const [verifyingExtPass, setVerifyingExtPass] = useState(false);
  const [extPassError, setExtPassError] = useState<string | null>(null);
  const [showExtPassInline, setShowExtPassInline] = useState(false);

  // Email/Password Login & New User Registration (works directly inside Chrome Extension & Web)
  const [authPanelTab, setAuthPanelTab] = useState<'login' | 'signup' | 'extpass'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [emailFilledFlash, setEmailFilledFlash] = useState(false);
  const [emailSuggestOpen, setEmailSuggestOpen] = useState(false);
  const [quickUpdaterOpen, setQuickUpdaterOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autoUpdate') === '1';
  });
  const loginEmailRef = useRef<HTMLInputElement | null>(null);
  const loginPasswordRef = useRef<HTMLInputElement | null>(null);
  const emailSuggestBoxRef = useRef<HTMLDivElement | null>(null);

  const EXT_LOGIN_EMAILS_KEY = 'smp_ext_login_emails_only_v1';

  const collectLoginEmailStrings = (rawList: unknown): string[] => {
    if (!Array.isArray(rawList)) return [];
    const found: string[] = [];
    for (const item of rawList) {
      if (typeof item !== 'string') continue;
      const clean = item.trim().toLowerCase();
      if (clean.includes('@') && clean.includes('.')) found.push(clean);
    }
    return Array.from(new Set(found)).slice(0, 6);
  };

  const [savedLoginEmails, setSavedLoginEmails] = useState<string[]>(() => {
    try {
      window.localStorage.removeItem('smp_saved_login_emails_v1');
    } catch {
      // ignore storage errors
    }
    try {
      const raw = window.localStorage.getItem(EXT_LOGIN_EMAILS_KEY);
      if (raw) return collectLoginEmailStrings(JSON.parse(raw));
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const rememberLoginEmail = (rawEmail: string) => {
    const clean = rawEmail.trim().toLowerCase();
    if (!clean || !clean.includes('@') || !clean.includes('.')) return;
    setSavedLoginEmails((prev) => {
      const next = [clean, ...prev.filter((e) => e !== clean)].slice(0, 6);
      try {
        window.localStorage.removeItem('smp_saved_login_emails_v1');
        window.localStorage.setItem(EXT_LOGIN_EMAILS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      try {
        const ch = (window as unknown as {
          chrome?: {
            storage?: {
              local?: {
                set?: (items: Record<string, unknown>) => void;
                remove?: (keys: string | string[]) => void;
              };
            };
          };
        }).chrome;
        ch?.storage?.local?.remove?.('smp_saved_login_emails_v1');
        ch?.storage?.local?.set?.({[EXT_LOGIN_EMAILS_KEY]: next});
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Hydrate ONLY extension login emails from chrome.storage.local (never profile/PDF emails)
  useEffect(() => {
    if (!isExtensionMode) return;
    try {
      const ch = (window as unknown as {
        chrome?: {
          storage?: {
            local?: {
              get?: (
                keys: string[],
                cb: (items: Record<string, unknown>) => void
              ) => void;
              remove?: (keys: string | string[]) => void;
            };
          };
        };
      }).chrome;
      ch?.storage?.local?.remove?.('smp_saved_login_emails_v1');
      ch?.storage?.local?.get?.([EXT_LOGIN_EMAILS_KEY], (items) => {
        const fromStorage = collectLoginEmailStrings(items?.[EXT_LOGIN_EMAILS_KEY]);
        if (fromStorage.length > 0) {
          setSavedLoginEmails((prev) =>
            Array.from(new Set([...fromStorage, ...prev])).slice(0, 6)
          );
        }
      });
    } catch {
      // ignore
    }
  }, [isExtensionMode]);

  const cleanEmailText = (raw: string): string => {
    const cleaned = String(raw || '')
      .replace(/[\u200B-\u200D\uFEFF\r\n\t]+/g, ' ')
      .trim();
    const match = cleaned.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
    return (match ? match[0] : cleaned.replace(/\s+/g, '')).trim();
  };

  const syncLoginDomToState = () => {
    const emailDom = loginEmailRef.current?.value;
    if (typeof emailDom === 'string') {
      const trimmed = emailDom.trim();
      if (trimmed && trimmed !== loginEmail) {
        setLoginEmail(trimmed);
      }
    }
    const passDom = loginPasswordRef.current?.value;
    if (typeof passDom === 'string' && passDom && passDom !== loginPassword) {
      setLoginPassword(passDom);
    }
  };

  useEffect(() => {
    if (authPanelTab !== 'login') return;
    const poll = window.setInterval(() => {
      const emailDom = loginEmailRef.current?.value?.trim() || '';
      if (emailDom) {
        setLoginEmail((prev) => (prev === emailDom ? prev : emailDom));
      }
      const passDom = loginPasswordRef.current?.value || '';
      if (passDom) {
        setLoginPassword((prev) => (prev === passDom ? prev : passDom));
      }
    }, 250);
    return () => window.clearInterval(poll);
  }, [authPanelTab]);

  useEffect(() => {
    if (!emailSuggestOpen) return;
    const onDocDown = (ev: MouseEvent) => {
      if (emailSuggestBoxRef.current && !emailSuggestBoxRef.current.contains(ev.target as Node)) {
        setEmailSuggestOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [emailSuggestOpen]);

  const filteredSavedLoginEmails = useMemo(() => {
    const q = loginEmail.trim().toLowerCase();
    if (!q) return savedLoginEmails;
    const matched = savedLoginEmails.filter((em) => em.toLowerCase().includes(q));
    return matched.length > 0 ? matched : savedLoginEmails;
  }, [savedLoginEmails, loginEmail]);

  const applySavedEmail = (em: string, focusPassword = true) => {
    const clean = cleanEmailText(em);
    if (!clean) return;
    setEmailSuggestOpen(false);
    setLoginEmail(clean);
    const el = loginEmailRef.current;
    if (el) {
      const nativeSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value'
      )?.set;
      if (nativeSetter) {
        nativeSetter.call(el, clean);
      } else {
        el.value = clean;
      }
      el.dispatchEvent(new Event('input', {bubbles: true}));
      el.dispatchEvent(new Event('change', {bubbles: true}));
    }
    setEmailFilledFlash(true);
    window.setTimeout(() => setEmailFilledFlash(false), 1600);
    if (focusPassword) {
      window.setTimeout(() => {
        loginPasswordRef.current?.focus();
      }, 60);
    }
  };

  const handleLoginEmailPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const raw = e.clipboardData?.getData('text/plain') || e.clipboardData?.getData('text') || '';
    if (!raw) return;
    e.preventDefault();
    const cleaned = cleanEmailText(raw);
    if (!cleaned) return;
    applySavedEmail(cleaned, false);
  };

  const handlePasteEmailFromClipboard = async () => {
    setAuthNotice(null);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
        const text = await navigator.clipboard.readText();
        const cleaned = cleanEmailText(text);
        if (cleaned) {
          applySavedEmail(cleaned, false);
          loginEmailRef.current?.focus();
          return;
        }
      }
      setAuthNotice({
        type: 'err',
        text:
          lang === 'en'
            ? 'Clipboard is empty — copy your email first, then click Paste.'
            : 'ক্লিপবোর্ডে কোনো ইমেইল পাওয়া যায়নি — আগে ইমেইল কপি করে তারপর পেস্ট বাটনে ক্লিক করুন।',
      });
    } catch {
      loginEmailRef.current?.focus();
      setAuthNotice({
        type: 'err',
        text:
          lang === 'en'
            ? 'Click inside the email box and press Ctrl+V to paste.'
            : 'ইমেইল বক্সে ক্লিক করে Ctrl+V চেপে পেস্ট করুন।',
      });
    }
  };

  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [signupBusy, setSignupBusy] = useState(false);

  const [resetBusy, setResetBusy] = useState(false);
  const [verifyingEmailBusy, setVerifyingEmailBusy] = useState(false);
  const [resendingEmailBusy, setResendingEmailBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState<{type: 'ok' | 'err'; text: string} | null>(null);

  // Copy toast
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);

  // Experimental trial claim / request state
  const [trialBusy, setTrialBusy] = useState(false);
  const [trialPhone, setTrialPhone] = useState('');
  const [trialNote, setTrialNote] = useState('');
  const [trialFeedback, setTrialFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);
  const [sendingLoginReq, setSendingLoginReq] = useState(false);

  const isVerifiedUser = Boolean(user && user.emailVerified);
  const needsEmailVerification = Boolean(user && !user.emailVerified);
  const isSuspended = subscription?.status === 'suspended';
  const isExpired =
    Boolean(subscription) &&
    subscription?.status !== 'suspended' &&
    (subscription?.status === 'expired' || (subscription?.expiresAtMs || 0) <= Date.now());
  const isTrialExpired = Boolean(isExpired && subscription?.isTrial);
  const canSelfClaimTrial = Boolean(
    isVerifiedUser && !isSuspended && !subscription && config.trialEnabled
  );
  const hasPendingTrialOrLogin = myRequests.some(
    (r) => r.status === 'pending' && (r.requestType === 'trial_request' || r.requestType === 'login_approval')
  );

  const loadRequests = async (uid: string) => {
    setLoadingRequests(true);
    try {
      const list = await fetchMySubscriptionRequests(uid);
      setMyRequests(list);
    } catch {
      // ignore non-fatal list load failure
    } finally {
      setLoadingRequests(false);
    }
  };

  useEffect(() => {
    if (!user?.uid || !user.emailVerified) {
      setMyRequests([]);
      return;
    }
    setLoadingRequests(true);
    const unsub = subscribeMySubscriptionRequests(
      user.uid,
      (list) => {
        setMyRequests(list);
        setLoadingRequests(false);
      },
      () => {
        setLoadingRequests(false);
      }
    );
    return () => unsub();
  }, [user?.uid, user?.emailVerified]);

  const handleManualLoginRequest = async () => {
    if (!user) return;
    setSendingLoginReq(true);
    setTrialFeedback(null);
    try {
      await ensureLoginApprovalRequest(user);
      setTrialFeedback({
        type: 'ok',
        text:
          lang === 'en'
            ? 'Approval request sent to Admin! Admin will review it shortly.'
            : 'অনুমোদনের রিকোয়েস্ট অ্যাডমিনের কাছে পাঠানো হয়েছে! অ্যাডমিন শীঘ্রই যাচাই করবেন।',
      });
    } catch (err) {
      setTrialFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : lang === 'en'
            ? 'Could not send approval request. Please try again.'
            : 'রিকোয়েস্ট পাঠানো যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    } finally {
      setSendingLoginReq(false);
    }
  };

  const handleCopyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedLabel(label);
      window.setTimeout(() => setCopiedLabel(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setAuthNotice(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(
          lang === 'en'
            ? 'Google sign-in could not complete. Please allow popups and try again.'
            : 'Google লগইন সম্পন্ন হয়নি। ব্রাউজার পপআপ অ্যালাউ করে আবার চেষ্টা করুন।'
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthNotice(null);
    setAuthError(null);
    const effectiveEmail = (loginEmailRef.current?.value || loginEmail || '').trim();
    const effectivePassword = loginPasswordRef.current?.value || loginPassword || '';
    if (effectiveEmail && effectiveEmail !== loginEmail) {
      setLoginEmail(effectiveEmail);
    }
    if (!effectiveEmail || !effectivePassword) {
      setAuthNotice({
        type: 'err',
        text:
          lang === 'en'
            ? 'Please enter both your email address and password.'
            : 'অনুগ্রহ করে ইমেইল ঠিকানা এবং পাসওয়ার্ড দিন।',
      });
      return;
    }
    setLoginBusy(true);
    try {
      const signedIn = await signInWithEmailPassword(effectiveEmail, effectivePassword);
      rememberLoginEmail(effectiveEmail);
      setLoginPassword('');
      if (loginPasswordRef.current) {
        loginPasswordRef.current.value = '';
      }
      if (signedIn.emailVerified) {
        onRefreshStatus();
      } else {
        setAuthNotice({
          type: 'ok',
          text:
            lang === 'en'
              ? 'Signed in! Please verify your email address from the link sent to your inbox to activate Admin approval.'
              : 'লগইন হয়েছে! অ্যাডমিন অনুমোদনের জন্য আপনার ইমেইলে পাঠানো ভেরিফিকেশন লিংকে ক্লিক করে ইমেইল যাচাই করুন।',
        });
      }
    } catch (err) {
      setAuthNotice({
        type: 'err',
        text: formatFirebaseAuthError(err, lang),
      });
    } finally {
      setLoginBusy(false);
    }
  };

  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthNotice(null);
    setAuthError(null);
    const trimmedName = signupName.trim();
    if (trimmedName.length < 2) {
      setAuthNotice({
        type: 'err',
        text:
          lang === 'en'
            ? 'Please enter your full name (at least 2 characters).'
            : 'অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন (কমপক্ষে ২ অক্ষর)।',
      });
      return;
    }
    if (signupPassword.length < 8) {
      setAuthNotice({
        type: 'err',
        text:
          lang === 'en'
            ? 'Password must be at least 8 characters long.'
            : 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।',
      });
      return;
    }
    if (signupPassword !== signupConfirmPassword) {
      setAuthNotice({
        type: 'err',
        text:
          lang === 'en'
            ? 'Passwords do not match. Please re-enter carefully.'
            : 'দুটি পাসওয়ার্ড মেলেনি। অনুগ্রহ করে একই পাসওয়ার্ড দিন।',
      });
      return;
    }

    setSignupBusy(true);
    try {
      const {verificationSent} = await signUpWithEmailPassword({
        displayName: trimmedName,
        email: signupEmail,
        password: signupPassword,
      });
      rememberLoginEmail(signupEmail);
      setSignupPassword('');
      setSignupConfirmPassword('');
      setAuthNotice({
        type: 'ok',
        text: verificationSent
          ? lang === 'en'
            ? 'Account created! A verification link has been sent to your email. Click the link, then press "I\'ve Verified — Check Status".'
            : 'নতুন অ্যাকাউন্ট তৈরি হয়েছে! আপনার ইমেইলে একটি ভেরিফিকেশন লিংক পাঠানো হয়েছে। লিংকে ক্লিক করে নিচের "ভেরিফিকেশন চেক করুন" বাটনে চাপুন।'
          : lang === 'en'
          ? 'Account created! Press "Resend Verification Email" below to verify your email address.'
          : 'নতুন অ্যাকাউন্ট তৈরি হয়েছে! ইমেইল যাচাই করতে নিচের "ভেরিফিকেশন ইমেইল পাঠান" বাটনে ক্লিক করুন।',
      });
    } catch (err) {
      setAuthNotice({
        type: 'err',
        text: formatFirebaseAuthError(err, lang),
      });
    } finally {
      setSignupBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    setAuthNotice(null);
    const effectiveEmail = (loginEmailRef.current?.value || loginEmail || '').trim();
    if (!effectiveEmail) {
      setAuthNotice({
        type: 'err',
        text:
          lang === 'en'
            ? 'Enter your email address in the Email box first, then click Forgot Password.'
            : 'প্রথমে উপরের ইমেইল ঘরে আপনার ইমেইল লিখুন, তারপর পাসওয়ার্ড রিসেটে ক্লিক করুন।',
      });
      return;
    }
    setResetBusy(true);
    try {
      await sendPasswordReset(effectiveEmail);
      setAuthNotice({
        type: 'ok',
        text:
          lang === 'en'
            ? `Password reset link sent to ${effectiveEmail}. Check your inbox or spam folder.`
            : `${effectiveEmail} ঠিকানায় পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে। ইনবক্স বা স্প্যাম ফোল্ডার চেক করুন।`,
      });
    } catch (err) {
      setAuthNotice({
        type: 'err',
        text: formatFirebaseAuthError(err, lang),
      });
    } finally {
      setResetBusy(false);
    }
  };

  const handleCheckEmailVerified = async () => {
    setAuthNotice(null);
    setVerifyingEmailBusy(true);
    try {
      const res = await refreshCurrentAuthUser();
      if (res.emailVerified) {
        setAuthNotice({
          type: 'ok',
          text:
            lang === 'en'
              ? 'Email verified! Sending your approval request to Admin...'
              : 'ইমেইল ভেরিফিকেশন সম্পন্ন হয়েছে! আপনার রিকোয়েস্ট অ্যাডমিনের কাছে পাঠানো হচ্ছে...',
        });
        onRefreshStatus();
      } else {
        setAuthNotice({
          type: 'err',
          text:
            lang === 'en'
              ? 'Email is not verified yet. Please open your email inbox/spam folder, click the verification link, and try again.'
              : 'ইমেইল এখনো ভেরিফাই হয়নি। অনুগ্রহ করে ইমেইলের ইনবক্স/স্প্যাম ফোল্ডারে গিয়ে ভেরিফিকেশন লিংকে ক্লিক করে আবার চেক করুন।',
        });
      }
    } catch (err) {
      setAuthNotice({
        type: 'err',
        text: formatFirebaseAuthError(err, lang),
      });
    } finally {
      setVerifyingEmailBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setAuthNotice(null);
    setResendingEmailBusy(true);
    try {
      await resendVerificationEmail();
      setAuthNotice({
        type: 'ok',
        text:
          lang === 'en'
            ? `Verification link resent to ${user?.email || 'your email'}. Check inbox and spam folder.`
            : `${user?.email || 'আপনার ইমেইলে'} নতুন ভেরিফিকেশন লিংক পাঠানো হয়েছে। ইনবক্স ও স্প্যাম ফোল্ডার চেক করুন।`,
      });
    } catch (err) {
      setAuthNotice({
        type: 'err',
        text: formatFirebaseAuthError(err, lang),
      });
    } finally {
      setResendingEmailBusy(false);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedPkg) return;
    setReqFeedback(null);
    setSubmittingReq(true);
    try {
      await submitSubscriptionRequest(user, {
        phone,
        pkg: selectedPkg,
        paymentMethod,
        transactionId,
        note,
      });
      setTransactionId('');
      setNote('');
      setReqFeedback({
        type: 'ok',
        text:
          lang === 'en'
            ? 'Subscription request submitted! Admin will verify your payment and activate your access shortly.'
            : 'সাবস্ক্রিপশন রিকোয়েস্ট জমা হয়েছে! অ্যাডমিন পেমেন্ট যাচাই করে শীঘ্রই আপনার অ্যাক্সেস চালু করে দেবেন।',
      });
      await loadRequests(user.uid);
    } catch (err) {
      setReqFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : lang === 'en'
            ? 'Could not submit request. Check your details.'
            : 'রিকোয়েস্ট পাঠানো যায়নি। তথ্যগুলো ঠিক করে আবার চেষ্টা করুন।',
      });
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleRedeemKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setKeyFeedback(null);
    setRedeeming(true);
    try {
      const res = await redeemLicenseKey(user, licenseInput, subscription);
      setLicenseInput('');
      setKeyFeedback({
        type: 'ok',
        text:
          lang === 'en'
            ? `Activated! ${res.durationDays} days granted (${res.maxBrowsers} browser, ${res.maxTabs} tab). Unlocking workspace...`
            : `অ্যাক্টিভেট হয়েছে! ${res.durationDays} দিনের সাবস্ক্রিপশন (${res.maxBrowsers} ব্রাউজার, ${res.maxTabs} ট্যাব) চালু হলো...`,
      });
      onRefreshStatus();
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      let msgEn = 'Invalid or unavailable license key.';
      let msgBn = 'লাইসেন্স কী-টি সঠিক নয় বা ইতিমধ্যে ব্যবহৃত হয়েছে।';
      if (code === 'INVALID_KEY_FORMAT') {
        msgEn = 'Enter a valid license key format (e.g. SMP-XXXX-XXXX-XXXX).';
        msgBn = 'সঠিক ফরম্যাটে লাইসেন্স কী লিখুন (যেমন: SMP-XXXX-XXXX-XXXX)।';
      } else if (code === 'ACCOUNT_SUSPENDED') {
        msgEn = 'Your subscription is suspended by Admin. Please contact support.';
        msgBn = 'আপনার সাবস্ক্রিপশন অ্যাডমিন কর্তৃক স্থগিত করা হয়েছে। সাপোর্টে যোগাযোগ করুন।';
      } else if (code === 'KEY_ALREADY_USED') {
        msgEn = 'This license key has already been redeemed or revoked.';
        msgBn = 'এই লাইসেন্স কী-টি ইতিমধ্যে ব্যবহৃত বা বাতিল করা হয়েছে।';
      } else if (code === 'KEY_EMAIL_MISMATCH') {
        msgEn = 'This license key is assigned to a different email address.';
        msgBn = 'এই লাইসেন্স কী-টি অন্য একটি ইমেইলের জন্য নির্ধারিত।';
      }
      setKeyFeedback({type: 'err', text: lang === 'en' ? msgEn : msgBn});
    } finally {
      setRedeeming(false);
    }
  };

  const handleVerifyExtPass = async (e: React.FormEvent) => {
    e.preventDefault();
    setExtPassError(null);
    if (!extPassInput.trim()) return;
    setVerifyingExtPass(true);
    try {
      const verified = await verifyExtensionAccessPass(extPassInput);
      onExtPassVerified(verified);
    } catch (err) {
      setExtPassError(
        err instanceof Error
          ? err.message
          : lang === 'en'
          ? 'Invalid or expired Extension Access Pass.'
          : 'এক্সটেনশন অ্যাক্সেস পাসটি সঠিক নয় বা মেয়াদ শেষ হয়েছে।'
      );
    } finally {
      setVerifyingExtPass(false);
    }
  };

  const handleClaimSelfTrial = async () => {
    if (!user) return;
    setTrialBusy(true);
    setTrialFeedback(null);
    try {
      const res = await claimSelfServiceTrial(user, config);
      setTrialFeedback({
        type: 'ok',
        text:
          lang === 'en'
            ? `Experimental trial activated (${res.durationLabel})! Unlocking all features...`
            : `পরীক্ষামূলক ট্রায়াল চালু হয়েছে (${formatDurationLabel(config.trialDurationValue, config.trialDurationUnit, 'bn')})! সব ফিচার আনলক হচ্ছে...`,
      });
      onRefreshStatus();
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      setTrialFeedback({
        type: 'err',
        text:
          code === 'TRIAL_ALREADY_USED'
            ? lang === 'en'
              ? 'You have already used your experimental trial. Request a new trial or subscribe below.'
              : 'আপনি ইতিমধ্যে পরীক্ষামূলক ট্রায়াল ব্যবহার করেছেন। নতুন ট্রায়াল রিকোয়েস্ট পাঠান বা সাবস্ক্রাইব করুন।'
            : lang === 'en'
            ? 'Self-service trial is currently turned off by Admin. Send a trial request below.'
            : 'স্বয়ংক্রিয় ট্রায়াল বর্তমানে বন্ধ রয়েছে। নিচে থেকে অ্যাডমিনের কাছে ট্রায়াল রিকোয়েস্ট পাঠান।',
      });
    } finally {
      setTrialBusy(false);
    }
  };

  const handleRequestTrialFromAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setTrialBusy(true);
    setTrialFeedback(null);
    try {
      await submitTrialAccessRequest(user, {
        phone: trialPhone || phone,
        note: trialNote,
      });
      setTrialNote('');
      setTrialFeedback({
        type: 'ok',
        text:
          lang === 'en'
            ? 'Experimental trial request sent to Admin! Once Admin sets your test duration (minutes/hours/days), your access will unlock automatically.'
            : 'পরীক্ষামূলক অ্যাক্সেসের রিকোয়েস্ট অ্যাডমিনের কাছে পাঠানো হয়েছে! অ্যাডমিন সময় (মিনিট/ঘণ্টা/দিন) নির্ধারণ করে অনুমোদন করলেই সব ফিচার চালু হয়ে যাবে।',
      });
      await loadRequests(user.uid);
    } catch (err) {
      setTrialFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : lang === 'en'
            ? 'Could not send trial request. Please try again.'
            : 'ট্রায়াল রিকোয়েস্ট পাঠানো যায়নি। আবার চেষ্টা করুন।',
      });
    } finally {
      setTrialBusy(false);
    }
  };

  const whatsappDigits = (config.whatsappNumber || '01740610375').replace(/[^\d]/g, '');
  const waIntl = whatsappDigits.startsWith('88') ? whatsappDigits : `88${whatsappDigits}`;
  const selectedLabel = selectedPkg
    ? lang === 'en'
      ? `${selectedPkg.nameEn} (${selectedPkg.durationDays}d, ৳${selectedPkg.priceBdt})`
      : `${selectedPkg.nameBn} (${selectedPkg.durationDays} দিন, ৳${selectedPkg.priceBdt})`
    : 'Monthly';
  const waMessage = encodeURIComponent(
    lang === 'en'
      ? `Hello, I want to subscribe to ${liveBrand} — ${selectedLabel}. My email: ${user?.email || 'Not signed in yet'}`
      : `আসসালামু আলাইকুম, আমি ${liveBrand} এর সাবস্ক্রিপশন নিতে চাই — ${selectedLabel}। আমার ইমেইল: ${user?.email || 'এখনো লগইন করা হয়নি'}`
  );
  const portalUrl = getWebPortalUrl();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#060C16] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Main Title Bar + Dedicated Utility Action Bar Below */}
      <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#070E17]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 h-14">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={extensionIconUrl}
              alt={liveBrand}
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-sm font-bold tracking-tight truncate">{APP_BASE_NAME}</span>
                <span className="inline-flex items-center rounded-md border border-emerald-500/40 bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums leading-none shrink-0">
                  v{effectiveVersion}
                </span>
              </div>
              <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                {lang === 'en' ? 'Subscription Access Control' : 'সাবস্ক্রিপশন অ্যাক্সেস কন্ট্রোল'}
              </div>
            </div>
          </div>
        </div>

        {/* Dedicated Second Action Bar below Main Title Bar */}
        <div className="border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/90 dark:bg-[#0A1320]">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between sm:justify-end gap-1.5 px-3 sm:px-4 py-1.5">
            <button
              type="button"
              onClick={() => setQuickUpdaterOpen(true)}
              title={
                lang === 'en'
                  ? 'Download or update Chrome Extension without removing it'
                  : 'ক্রোম এক্সটেনশন ডাউনলোড বা রিমুভ ছাড়াই আপডেট করুন'
              }
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-500/50 bg-emerald-500/12 hover:bg-emerald-500/22 px-2.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isExtensionMode ? (
                <ArrowUpCircle className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Puzzle className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>
                {isExtensionMode
                  ? lang === 'en'
                    ? 'Update'
                    : 'আপডেট'
                  : lang === 'en'
                  ? 'Extension / Update'
                  : 'এক্সটেনশন / আপডেট'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onLangChange(lang === 'en' ? 'bn' : 'en')}
              title={
                lang === 'en'
                  ? 'Switch to বাংলা (BN)'
                  : 'Switch to English (EN)'
              }
              aria-label={
                lang === 'en'
                  ? 'Switch language to Bengali'
                  : 'Switch language to English'
              }
              className="inline-flex h-8 min-w-[38px] items-center justify-center rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white dark:bg-[#0F1B2B] px-2.5 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <span className="leading-none">{lang === 'en' ? 'EN' : 'বাং'}</span>
            </button>
            <button
              type="button"
              onClick={onThemeToggle}
              aria-label="Toggle theme"
              className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white dark:bg-[#0F1B2B] px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-slate-600 shrink-0" />
              )}
              <span className="leading-none">
                {theme === 'dark'
                  ? lang === 'en'
                    ? 'Light'
                    : 'লাইট'
                  : lang === 'en'
                  ? 'Dark'
                  : 'ডার্ক'}
              </span>
            </button>
            {user && (
              <button
                type="button"
                onClick={() => void signOutUser()}
                title={
                  lang === 'en'
                    ? `Sign Out (${user.email || 'Account'})`
                    : `লগআউট (${user.email || 'অ্যাকাউন্ট'})`
                }
                aria-label={lang === 'en' ? 'Sign Out' : 'লগআউট'}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 text-[11px] font-bold text-rose-700 dark:text-rose-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span className="leading-none">{lang === 'en' ? 'Logout' : 'লগআউট'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {lastSeenVersion && onAcknowledgeVersion && (
        <VersionUpdateBanner
          lang={lang}
          previousVersion={lastSeenVersion}
          activeVersion={effectiveVersion}
          releaseNoteEn={config.releaseNoteEn}
          releaseNoteBn={config.releaseNoteBn}
          isExtensionMode={isExtensionMode}
          onAcknowledge={onAcknowledgeVersion}
        />
      )}

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 py-6 sm:py-10 space-y-6">
        {/* Hero Status Banner */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 sm:p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                  isSuspended
                    ? 'bg-rose-500/15 text-rose-500'
                    : needsEmailVerification || isExpired
                    ? 'bg-amber-500/15 text-amber-500'
                    : 'bg-emerald-500/15 text-emerald-500'
                }`}
              >
                {isSuspended ? (
                  <ShieldAlert className="h-6 w-6" />
                ) : needsEmailVerification ? (
                  <Mail className="h-6 w-6" />
                ) : (
                  <Lock className="h-6 w-6" />
                )}
              </div>
              <div className="space-y-1">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                  {!user
                    ? isExtensionMode
                      ? lang === 'en'
                        ? 'Extension Login & New Account'
                        : 'এক্সটেনশন লগইন ও নতুন ইউজার অ্যাকাউন্ট'
                      : lang === 'en'
                      ? 'Sign In to Access Slot Master Pro'
                      : 'Slot Master Pro ব্যবহার করতে লগইন করুন'
                    : needsEmailVerification
                    ? lang === 'en'
                      ? 'Verify Your Email Address'
                      : 'আপনার ইমেইল ভেরিফাই করুন'
                    : isSuspended
                    ? lang === 'en'
                      ? 'Subscription Suspended'
                      : 'সাবস্ক্রিপশন স্থগিত করা হয়েছে'
                    : isTrialExpired
                    ? lang === 'en'
                      ? 'Experimental Trial Expired'
                      : 'পরীক্ষামূলক ট্রায়ালের মেয়াদ শেষ হয়েছে'
                    : isExpired
                    ? lang === 'en'
                      ? 'Your Subscription Has Expired'
                      : 'আপনার সাবস্ক্রিপশনের মেয়াদ শেষ হয়েছে'
                    : lang === 'en'
                    ? 'Waiting for Admin Approval'
                    : 'অ্যাডমিন অনুমোদনের অপেক্ষায়'}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                  {!user
                    ? isExtensionMode
                      ? lang === 'en'
                        ? 'Create a new account or log in directly from the extension with your email & password (or unlock with an Extension Access Pass). After verification, your request goes directly to Admin.'
                        : 'এক্সটেনশন থেকেই সরাসরি নতুন ইউজার অ্যাকাউন্ট তৈরি করুন অথবা ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন (অথবা Extension Access Pass দিয়ে আনলক করুন)। ভেরিফিকেশনের পর রিকোয়েস্ট সরাসরি অ্যাডমিনে চলে যাবে।'
                      : lang === 'en'
                      ? `Access to ${liveBrand} strictly requires Admin approval or an active subscription/trial (1 PC · 1 Browser · 1 Tab default). Sign in with Google or Email & Password below.`
                      : `${liveBrand} ব্যবহার করতে অবশ্যই অ্যাডমিনের অনুমোদন, পরীক্ষামূলক ট্রায়াল বা সাবস্ক্রিপশন লাগবে। নিচে থেকে Google অথবা ইমেইল ও পাসওয়ার্ড দিয়ে লগইন/নতুন অ্যাকাউন্ট তৈরি করুন।`
                    : needsEmailVerification
                    ? lang === 'en'
                      ? `Signed in as ${user.email}. To protect your account and send your approval request to Admin, please click the verification link sent to your email inbox (or spam folder).`
                      : `${user.email} হিসেবে অ্যাকাউন্ট তৈরি/লগইন হয়েছে। নিরাপত্তার জন্য আপনার ইমেইলের ইনবক্স (বা স্প্যাম ফোল্ডার) থেকে ভেরিফিকেশন লিংকে ক্লিক করুন — এরপর স্বয়ংক্রিয়ভাবে অ্যাডমিনে অনুমোদনের রিকোয়েস্ট চলে যাবে।`
                    : isSuspended
                    ? lang === 'en'
                      ? `Account (${user.email}) has been suspended by the administrator. Contact মোঃ মনিরুজ্জামান রাসেল on WhatsApp for assistance.`
                      : `আপনার অ্যাকাউন্ট (${user.email}) অ্যাডমিন কর্তৃক স্থগিত রয়েছে। বিস্তারিত জানতে হোয়াটসঅ্যাপে মোঃ মনিরুজ্জামান রাসেল-এর সাথে যোগাযোগ করুন।`
                    : isTrialExpired && subscription
                    ? lang === 'en'
                      ? `Signed in as ${user.email}. Your experimental trial ended on ${formatShortDate(subscription.expiresAtMs, 'en')}. Subscribe below or contact Admin to continue using all features.`
                      : `${user.email} হিসেবে লগইন করা আছে। আপনার পরীক্ষামূলক ট্রায়ালের মেয়াদ ${formatShortDate(subscription.expiresAtMs, 'bn')} তারিখে শেষ হয়েছে। পুনরায় ব্যবহার করতে সাবস্ক্রিপশন নিন বা অ্যাডমিনের সাথে যোগাযোগ করুন।`
                    : isExpired && subscription
                    ? lang === 'en'
                      ? `Signed in as ${user.email}. Your previous plan expired on ${formatShortDate(subscription.expiresAtMs, 'en')}. Renew below to continue.`
                      : `${user.email} হিসেবে লগইন করা আছে। আপনার পূর্বের মেয়াদ ${formatShortDate(subscription.expiresAtMs, 'bn')} তারিখে শেষ হয়েছে। পুনরায় চালু করতে নিচে রিনিউ করুন।`
                    : lang === 'en'
                    ? `Signed in as ${user.email}. Your login approval request has been sent to Admin automatically. Features remain locked until Admin approves your account, grants a timed trial, or you redeem a License Key.`
                    : `${user.email} হিসেবে লগইন করা আছে। আপনার অনুমোদনের রিকোয়েস্ট স্বয়ংক্রিয়ভাবে অ্যাডমিনের কাছে পাঠানো হয়েছে। অ্যাডমিন অনুমোদন বা পরীক্ষামূলক সময় (ট্রায়াল) না দেওয়া পর্যন্ত কোনো ফিচার চালু হবে না।`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isSuspended && (
                <button
                  type="button"
                  onClick={() =>
                    setGateTab((prev) => (prev === 'demo' ? 'subscription' : 'demo'))
                  }
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                    gateTab === 'demo'
                      ? 'border-emerald-500/45 bg-emerald-600 hover:bg-emerald-500 text-white'
                      : 'border-violet-500/45 bg-violet-600 hover:bg-violet-500 text-white shadow-sm shadow-violet-600/20'
                  }`}
                >
                  <PlayCircle className="h-3.5 w-3.5" />
                  <span>
                    {gateTab === 'demo'
                      ? lang === 'en'
                        ? 'Back to Subscription'
                        : 'সাবস্ক্রিপশনে ফিরুন'
                      : lang === 'en'
                      ? 'Try Demo Test'
                      : 'ডেমো টেস্ট দেখুন'}
                  </span>
                </button>
              )}
              {isVerifiedUser && user && (
                <button
                  type="button"
                  onClick={() => {
                    onRefreshStatus();
                    void loadRequests(user.uid);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#08101C] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{lang === 'en' ? 'Check Status' : 'স্ট্যাটাস চেক'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Email Verification Required Card (for newly signed-up Email/Password users on Extension or Web) */}
          {needsEmailVerification && user && (
            <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/[0.08] p-4 space-y-3">
                <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                  <Mail className="h-4 w-4 shrink-0 text-amber-500 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-bold">
                      {lang === 'en'
                        ? `Verification pending for: ${user.email}`
                        : `ইমেইল ভেরিফিকেশন বাকি আছে: ${user.email}`}
                    </div>
                    <p className="text-[11px] opacity-90 leading-relaxed">
                      {lang === 'en'
                        ? '1) Open your email inbox (or Spam folder) and click the verification link. 2) Come back here and click "I\'ve Verified — Check Now".'
                        : '১) আপনার ইমেইলের ইনবক্স (অথবা স্প্যাম ফোল্ডার) খুলে ভেরিফিকেশন লিংকে ক্লিক করুন। ২) এরপর এখানে এসে "ভেরিফিকেশন চেক করুন" বাটনে ক্লিক করুন।'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={verifyingEmailBusy}
                    onClick={() => void handleCheckEmailVerified()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>
                      {verifyingEmailBusy
                        ? lang === 'en'
                          ? 'Checking...'
                          : 'চেক করা হচ্ছে...'
                        : lang === 'en'
                        ? "I've Verified — Check Now"
                        : 'ভেরিফিকেশন চেক করুন'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={resendingEmailBusy}
                    onClick={() => void handleResendVerification()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/45 bg-white dark:bg-[#08101C] hover:bg-amber-500/10 disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-amber-800 dark:text-amber-200 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>
                      {resendingEmailBusy
                        ? lang === 'en'
                          ? 'Sending...'
                          : 'পাঠানো হচ্ছে...'
                        : lang === 'en'
                        ? 'Resend Verification Email'
                        : 'ভেরিফিকেশন ইমেইল আবার পাঠান'}
                    </span>
                  </button>
                </div>

                {authNotice && (
                  <div
                    className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                      authNotice.type === 'ok'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                    }`}
                  >
                    {authNotice.text}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Pending Status Strip for signed-in & verified unapproved users (Web AND Extension) */}
          {isVerifiedUser && user && !isSuspended && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/[0.08] px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200 font-semibold">
                <Clock className="h-4 w-4 shrink-0 text-amber-500" />
                <span>
                  {lang === 'en'
                    ? `Account Status: Pending Admin Approval (${user.email})`
                    : `অ্যাকাউন্ট স্ট্যাটাস: অ্যাডমিন অনুমোদনের অপেক্ষায় (${user.email})`}
                </span>
              </div>
              {hasPendingTrialOrLogin ? (
                <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-200">
                  {lang === 'en' ? 'Request Sent to Admin' : 'অ্যাডমিনে রিকোয়েস্ট গেছে'}
                </span>
              ) : (
                <button
                  type="button"
                  disabled={sendingLoginReq}
                  onClick={() => void handleManualLoginRequest()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                >
                  <Send className="h-3 w-3" />
                  <span>
                    {sendingLoginReq
                      ? lang === 'en'
                        ? 'Sending...'
                        : 'পাঠানো হচ্ছে...'
                      : lang === 'en'
                      ? 'Send Approval Request'
                      : 'অ্যাডমিনে রিকোয়েস্ট পাঠান'}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Unauthenticated Auth Forms: Login, New User Registration & (in Extension) Extension Access Pass */}
          {!user && (
            <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
              {/* Web-only Google Sign-In CTA at top */}
              {!isExtensionMode && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={handleGoogleLogin}
                      disabled={signingIn}
                      className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-60 px-5 py-3 text-sm font-bold text-white dark:text-slate-950 shadow-md shadow-emerald-600/20 cursor-pointer"
                    >
                      <LogIn className="h-4 w-4" />
                      <span>
                        {signingIn
                          ? lang === 'en'
                            ? 'Signing in with Google...'
                            : 'Google লগইন হচ্ছে...'
                          : lang === 'en'
                          ? 'Continue with Google'
                          : 'Google দিয়ে লগইন করুন'}
                      </span>
                    </button>
                    {authError && (
                      <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 mt-1.5">
                        {authError}
                      </p>
                    )}
                  </div>

                  <a
                    href={`https://wa.me/${waIntl}?text=${waMessage}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>
                      {lang === 'en'
                        ? `Contact Admin (${config.whatsappNumber})`
                        : `অ্যাডমিন হোয়াটসঅ্যাপ (${config.whatsappNumber})`}
                    </span>
                  </a>
                </div>
              )}

              {/* Auth Mode Tabs: Login | Create New User | (Extension Access Pass in Extension Mode) */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAuthPanelTab('login');
                    setAuthNotice(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
                    authPanelTab === 'login'
                      ? 'border-emerald-500 bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 shadow-sm'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#08101C] text-slate-700 dark:text-slate-200 hover:border-emerald-500/50'
                  }`}
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>{lang === 'en' ? 'User Login' : 'ইউজার লগইন'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthPanelTab('signup');
                    setAuthNotice(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
                    authPanelTab === 'signup'
                      ? 'border-sky-500 bg-sky-600 text-white shadow-sm'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#08101C] text-slate-700 dark:text-slate-200 hover:border-sky-500/50'
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>{lang === 'en' ? 'Create New User' : 'নতুন ইউজার তৈরি করুন'}</span>
                </button>
                {isExtensionMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthPanelTab('extpass');
                      setExtPassError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
                      authPanelTab === 'extpass'
                        ? 'border-amber-500 bg-amber-500 text-slate-950 shadow-sm'
                        : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#08101C] text-slate-700 dark:text-slate-200 hover:border-amber-500/50'
                    }`}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>{lang === 'en' ? 'Extension Pass' : 'এক্সটেনশন পাস'}</span>
                  </button>
                )}
              </div>

              {/* TAB 1: Email & Password Login Form */}
              {authPanelTab === 'login' && (
                <form
                  method="post"
                  autoComplete="on"
                  onSubmit={handleEmailLogin}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#08101C] p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="smp-login-email"
                          className="block text-[11px] font-bold text-slate-700 dark:text-slate-300"
                        >
                          {lang === 'en' ? 'Email Address' : 'ইমেইল ঠিকানা'}
                        </label>
                        {emailFilledFlash && (
                          <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            {lang === 'en' ? '✓ Filled' : '✓ বসানো হয়েছে'}
                          </span>
                        )}
                      </div>
                      <div ref={emailSuggestBoxRef} className="relative">
                        <input
                          ref={loginEmailRef}
                          id="smp-login-email"
                          name="email"
                          type="email"
                          inputMode="email"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          required
                          autoComplete="username email"
                          defaultValue={loginEmail}
                          onFocus={() => {
                            if (savedLoginEmails.length > 0) setEmailSuggestOpen(true);
                            syncLoginDomToState();
                          }}
                          onBlur={() => {
                            syncLoginDomToState();
                          }}
                          onPaste={handleLoginEmailPaste}
                          onChange={(e) => setLoginEmail(e.currentTarget.value)}
                          onInput={(e) => setLoginEmail(e.currentTarget.value)}
                          onAnimationStart={(e) => {
                            if (e.animationName === 'smpAutofillStart' && e.currentTarget.value) {
                              setLoginEmail(e.currentTarget.value);
                              setEmailFilledFlash(true);
                              window.setTimeout(() => setEmailFilledFlash(false), 1400);
                            }
                          }}
                          placeholder="example@gmail.com"
                          className={`w-full rounded-lg border bg-white dark:bg-[#0D1624] pl-3 pr-16 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none transition-colors ${
                            emailFilledFlash
                              ? 'border-emerald-500 ring-1 ring-emerald-500/40'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => void handlePasteEmailFromClipboard()}
                          title={lang === 'en' ? 'Paste email from clipboard' : 'ক্লিপবোর্ড থেকে ইমেইল পেস্ট করুন'}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-2 py-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                        >
                          <ClipboardPaste className="h-3 w-3 shrink-0" />
                          <span>{lang === 'en' ? 'Paste' : 'পেস্ট'}</span>
                        </button>

                        {emailSuggestOpen && filteredSavedLoginEmails.length > 0 && (
                          <div
                            role="listbox"
                            aria-label={lang === 'en' ? 'Suggested emails' : 'সাজেস্টেড ইমেইল'}
                            className="absolute left-0 right-0 top-full mt-1 z-30 rounded-lg border border-emerald-500/40 bg-white dark:bg-[#0D1624] shadow-xl overflow-hidden py-1"
                          >
                            <div className="px-2.5 py-1 text-[10px] font-bold text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                              {lang === 'en' ? 'Click email to fill' : 'ইমেইলে ক্লিক করে বসান'}
                            </div>
                            {filteredSavedLoginEmails.map((em) => (
                              <button
                                key={em}
                                type="button"
                                role="option"
                                aria-selected={loginEmail.trim().toLowerCase() === em.toLowerCase()}
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  applySavedEmail(em, true);
                                }}
                                onClick={() => applySavedEmail(em, true)}
                                className="w-full flex items-center gap-2 px-2.5 py-2 text-left text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-emerald-500/15 focus:bg-emerald-500/15 cursor-pointer transition-colors"
                              >
                                <Mail className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                <span className="truncate">{em}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      {savedLoginEmails.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          {savedLoginEmails.slice(0, 3).map((em) => (
                            <button
                              key={em}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                applySavedEmail(em, true);
                              }}
                              onClick={() => applySavedEmail(em, true)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300/80 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:border-emerald-500 hover:bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer transition-colors max-w-full"
                            >
                              <Mail className="h-2.5 w-2.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                              <span className="truncate max-w-[200px]">{em}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="smp-login-password"
                        className="block text-[11px] font-bold text-slate-700 dark:text-slate-300"
                      >
                        {lang === 'en' ? 'Password' : 'পাসওয়ার্ড'}
                      </label>
                      <div className="relative">
                        <input
                          ref={loginPasswordRef}
                          id="smp-login-password"
                          name="password"
                          type={showLoginPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          defaultValue={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          onInput={(e) => setLoginPassword(e.currentTarget.value)}
                          placeholder="••••••••"
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2.5 pr-9 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((prev) => !prev)}
                          aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        >
                          {showLoginPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={loginBusy}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      <span>
                        {loginBusy
                          ? lang === 'en'
                            ? 'Logging in...'
                            : 'লগইন হচ্ছে...'
                          : lang === 'en'
                          ? 'Login with Email'
                          : 'ইমেইল দিয়ে লগইন করুন'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={resetBusy}
                      onClick={() => void handleForgotPassword()}
                      className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      {resetBusy
                        ? lang === 'en'
                          ? 'Sending reset link...'
                          : 'রিসেট লিংক পাঠানো হচ্ছে...'
                        : lang === 'en'
                        ? 'Forgot Password?'
                        : 'পাসওয়ার্ড ভুলে গেছেন?'}
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 2: New User Registration (Sign Up) Form */}
              {authPanelTab === 'signup' && (
                <form
                  onSubmit={handleEmailSignUp}
                  className="rounded-xl border border-sky-500/35 bg-sky-500/[0.05] dark:bg-[#08101C] p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        {lang === 'en' ? 'Full Name *' : 'আপনার পূর্ণ নাম *'}
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        autoComplete="name"
                        value={signupName}
                        onChange={(e) => setSignupName(e.target.value)}
                        placeholder={lang === 'en' ? 'e.g. Md. Rahim Uddin' : 'যেমন: মোঃ রহিম উদ্দিন'}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        {lang === 'en' ? 'Email Address *' : 'ইমেইল ঠিকানা *'}
                      </label>
                      <input
                        type="email"
                        inputMode="email"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        required
                        maxLength={160}
                        name="email"
                        autoComplete="email"
                        value={signupEmail}
                        onPaste={(e) => {
                          const raw = e.clipboardData?.getData('text/plain') || e.clipboardData?.getData('text') || '';
                          if (!raw) return;
                          e.preventDefault();
                          setSignupEmail(cleanEmailText(raw));
                        }}
                        onChange={(e) => setSignupEmail(e.currentTarget.value)}
                        onInput={(e) => setSignupEmail(e.currentTarget.value)}
                        placeholder="example@gmail.com"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        {lang === 'en' ? 'Password (min 8 chars) *' : 'পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর) *'}
                      </label>
                      <div className="relative">
                        <input
                          type={showSignupPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={signupPassword}
                          onChange={(e) => setSignupPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2.5 pr-9 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignupPassword((prev) => !prev)}
                          aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        >
                          {showSignupPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        {lang === 'en' ? 'Confirm Password *' : 'পাসওয়ার্ড নিশ্চিত করুন *'}
                      </label>
                      <input
                        type={showSignupPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={signupConfirmPassword}
                        onChange={(e) => setSignupConfirmPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={signupBusy}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>
                        {signupBusy
                          ? lang === 'en'
                            ? 'Creating Account...'
                            : 'অ্যাকাউন্ট তৈরি হচ্ছে...'
                          : lang === 'en'
                          ? 'Create New Account'
                          : 'নতুন অ্যাকাউন্ট তৈরি করুন'}
                      </span>
                    </button>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'en'
                        ? 'A verification link will be sent to your email.'
                        : 'অ্যাকাউন্ট তৈরির পর ইমেইলে ভেরিফিকেশন লিংক যাবে।'}
                    </span>
                  </div>
                </form>
              )}

              {/* TAB 3: Chrome Extension Access Pass Unlock Form */}
              {isExtensionMode && authPanelTab === 'extpass' && (
                <form
                  onSubmit={handleVerifyExtPass}
                  className="rounded-xl border border-amber-500/35 bg-amber-500/[0.05] dark:bg-[#08101C] p-4 space-y-3"
                >
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    {lang === 'en'
                      ? 'Paste Extension Access Pass (from Web Portal → Settings → Subscription)'
                      : 'Extension Access Pass বসান (ওয়েব পোর্টাল → Settings → Subscription থেকে কপি করুন)'}
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={extPassInput}
                      onChange={(e) => setExtPassInput(e.target.value)}
                      placeholder="SMPPASS.eyJ..."
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={verifyingExtPass || !extPassInput.trim()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>
                        {verifyingExtPass
                          ? lang === 'en'
                            ? 'Verifying...'
                            : 'যাচাই হচ্ছে...'
                          : lang === 'en'
                          ? 'Unlock Extension'
                          : 'এক্সটেনশন আনলক করুন'}
                      </span>
                    </button>
                  </div>
                  {extPassError && (
                    <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {extPassError}
                    </p>
                  )}
                </form>
              )}

              {authNotice && (
                <div
                  className={`rounded-lg px-3.5 py-2.5 text-xs font-semibold ${
                    authNotice.type === 'ok'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                  }`}
                >
                  {authNotice.text}
                </div>
              )}

              {isExtensionMode && (
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <a
                    href={portalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'en'
                        ? 'Open Web Portal (Google Sign-In)'
                        : 'ওয়েব পোর্টাল খুলুন (Google লগইন)'}
                    </span>
                  </a>
                  <a
                    href={`https://wa.me/${waIntl}?text=${waMessage}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3.5 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'en'
                        ? `WhatsApp: ${config.whatsappNumber}`
                        : `হোয়াটসঅ্যাপ: ${config.whatsappNumber}`}
                    </span>
                  </a>
                </div>
              )}
            </div>
          )}

          {/* Signed-in Extension user optional Access Pass shortcut */}
          {isExtensionMode && user && (
            <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <button
                type="button"
                onClick={() => setShowExtPassInline((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>
                  {showExtPassInline
                    ? lang === 'en'
                      ? 'Hide Extension Access Pass box'
                      : 'এক্সটেনশন পাস বক্স লুকান'
                    : lang === 'en'
                    ? 'Already have an Extension Access Pass? Unlock instantly'
                    : 'আগে থেকে Extension Access Pass আছে? এখানে আনলক করুন'}
                </span>
              </button>
              {showExtPassInline && (
                <form onSubmit={handleVerifyExtPass} className="space-y-2">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={extPassInput}
                      onChange={(e) => setExtPassInput(e.target.value)}
                      placeholder="SMPPASS.eyJ..."
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#08101C] px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={verifyingExtPass || !extPassInput.trim()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>
                        {verifyingExtPass
                          ? lang === 'en'
                            ? 'Verifying...'
                            : 'যাচাই হচ্ছে...'
                          : lang === 'en'
                          ? 'Unlock Extension'
                          : 'আনলক করুন'}
                      </span>
                    </button>
                  </div>
                  {extPassError && (
                    <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {extPassError}
                    </p>
                  )}
                </form>
              )}
            </div>
          )}
        </section>

        {/* Pre-Approval User Panel Switcher: Subscription/Approval vs Live Demo Test */}
        {!isSuspended && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-2">
            <button
              type="button"
              onClick={() => setGateTab('subscription')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                gateTab === 'subscription'
                  ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              <span>
                {lang === 'en' ? 'Subscription & Approval' : 'সাবস্ক্রিপশন ও অনুমোদন'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setGateTab('demo')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                gateTab === 'demo'
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-violet-700 dark:text-violet-300 bg-violet-500/10 hover:bg-violet-500/15'
              }`}
            >
              <PlayCircle className="h-4 w-4" />
              <span>{lang === 'en' ? 'Demo Test Preview' : 'ডেমো টেস্ট দেখুন'}</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                  gateTab === 'demo'
                    ? 'bg-white/20 text-white'
                    : 'bg-violet-600 text-white'
                }`}
              >
                {lang === 'en' ? 'Free' : 'ফ্রি'}
              </span>
            </button>
          </div>
        )}

        {gateTab === 'demo' && !isSuspended ? (
          <PreApprovalDemoSandbox
            lang={lang}
            onBackToApproval={() => setGateTab('subscription')}
          />
        ) : (
          <>
        {/* Experimental Trial Access Card (Self-Claim when enabled by Admin, OR Request Trial from Admin) */}
        {isVerifiedUser && user && !isSuspended && (
          <section className="rounded-2xl border border-indigo-500/30 bg-indigo-500/[0.06] dark:bg-indigo-500/[0.08] p-5 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                  <FlaskConical className="h-5 w-5" />
                </div>
                <div className="space-y-0.5">
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                    <span>
                      {lang === 'en'
                        ? 'Experimental Trial Access (Test All Features)'
                        : 'পরীক্ষামূলক ট্রায়াল অ্যাক্সেস (সকল ফিচার টেস্ট করুন)'}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {canSelfClaimTrial
                      ? lang === 'en'
                        ? `Admin has enabled a 1-time free experimental trial for ${formatDurationLabel(config.trialDurationValue, config.trialDurationUnit, 'en')}. Start now to test all features — access locks automatically when time ends.`
                        : `অ্যাডমিন নতুন ইউজারদের জন্য ${formatDurationLabel(config.trialDurationValue, config.trialDurationUnit, 'bn')}-এর ফ্রি পরীক্ষামূলক ট্রায়াল চালু রেখেছেন। মেয়াদ শেষ হলে স্বয়ংক্রিয়ভাবে লক হয়ে যাবে।`
                      : lang === 'en'
                      ? 'Want to try all features experimentally? Send a trial request to Admin below — once Admin approves, you will be able to access them.'
                      : 'সকল ফিচার পরীক্ষামূলকভাবে দেখতে চান? নিচে থেকে অ্যাডমিনের কাছে ট্রায়াল রিকোয়েস্ট পাঠান — অ্যাডমিন অনুমোদন দিলে আপনি এক্সিস করতে পারবেন।'}
                  </p>
                </div>
              </div>

              {canSelfClaimTrial && (
                <button
                  type="button"
                  disabled={trialBusy}
                  onClick={() => void handleClaimSelfTrial()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-2.5 text-xs font-bold text-white shadow-sm cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Timer className="h-4 w-4" />
                  <span>
                    {trialBusy
                      ? lang === 'en'
                        ? 'Activating Trial...'
                        : 'ট্রায়াল চালু হচ্ছে...'
                      : lang === 'en'
                      ? `Start Free ${formatDurationLabel(config.trialDurationValue, config.trialDurationUnit, 'en')} Trial`
                      : `ফ্রি ট্রায়াল চালু করুন (${formatDurationLabel(config.trialDurationValue, config.trialDurationUnit, 'bn')})`}
                  </span>
                </button>
              )}
            </div>

            {!canSelfClaimTrial && (
              <form
                onSubmit={handleRequestTrialFromAdmin}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1"
              >
                <input
                  type="tel"
                  maxLength={30}
                  value={trialPhone}
                  onChange={(e) => setTrialPhone(e.target.value)}
                  placeholder={lang === 'en' ? 'Phone / WhatsApp (optional)' : 'ফোন / হোয়াটসঅ্যাপ (ঐচ্ছিক)'}
                  className="sm:col-span-3 rounded-lg border border-indigo-300/60 dark:border-indigo-700/60 bg-white dark:bg-[#08101C] px-3 py-2 text-xs font-mono"
                />
                <input
                  type="text"
                  maxLength={200}
                  value={trialNote}
                  onChange={(e) => setTrialNote(e.target.value)}
                  placeholder={
                    lang === 'en'
                      ? 'Desired trial time (e.g. 2 hours or 2 days for testing)'
                      : 'কত সময়ের ট্রায়াল চান (যেমন: ২ ঘণ্টা বা ২ দিন টেস্ট করতে চাই)'
                  }
                  className="sm:col-span-6 rounded-lg border border-indigo-300/60 dark:border-indigo-700/60 bg-white dark:bg-[#08101C] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={trialBusy}
                  className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  <Timer className="h-3.5 w-3.5" />
                  <span>
                    {trialBusy
                      ? lang === 'en'
                        ? 'Sending...'
                        : 'পাঠানো হচ্ছে...'
                      : lang === 'en'
                      ? 'Request Trial Access'
                      : 'ট্রায়াল রিকোয়েস্ট পাঠান'}
                  </span>
                </button>
              </form>
            )}

            {trialFeedback && (
              <div
                className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                  trialFeedback.type === 'ok'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                }`}
              >
                {trialFeedback.text}
              </div>
            )}
          </section>
        )}

        {/* Dynamic Subscription Packages Grid (Fully Managed by Admin) */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              {lang === 'en' ? 'Available Packages' : 'সাবস্ক্রিপশন প্যাকেজসমূহ'}
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'en'
                ? '1 PC · 1 Browser · 1 Tab default (Multi-Browser / Multi-Tab by Admin permission)'
                : 'সাধারণত ১ পিসি · ১ ব্রাউজার · ১ ট্যাব (মাল্টি-ব্রাউজার/ট্যাব অ্যাডমিন পারমিশনে)'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visiblePackages.map((pkg) => {
              const active = selectedPkg?.id === pkg.id;
              const badge = lang === 'en' ? pkg.badgeEn : pkg.badgeBn || pkg.badgeEn;
              const features = lang === 'en' ? pkg.featuresEn : pkg.featuresBn || pkg.featuresEn;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => setSelectedPlanId(pkg.id)}
                  className={`relative text-left rounded-2xl border p-4 sm:p-5 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                    active
                      ? 'border-emerald-500 bg-emerald-500/[0.07] dark:bg-emerald-500/[0.09] ring-2 ring-emerald-500/30'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div>
                    {badge && (
                      <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-md bg-emerald-600 dark:bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white dark:text-slate-950">
                        <Sparkles className="h-3 w-3" />
                        {badge}
                      </span>
                    )}
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-50 pr-16">
                      {lang === 'en' ? pkg.nameEn : pkg.nameBn || pkg.nameEn}
                    </div>
                    <div className="mt-2 flex items-baseline gap-1">
                      <span className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                        ৳{pkg.priceBdt.toLocaleString()}
                      </span>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        BDT · {pkg.durationDays} {lang === 'en' ? 'days' : 'দিন'}
                      </span>
                    </div>
                    {features && (
                      <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {features}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-800/80 text-[11px] font-semibold">
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800/80 px-2 py-0.5 text-slate-700 dark:text-slate-300">
                      <Laptop className="h-3 w-3 text-sky-500" />
                      {pkg.maxBrowsers} {lang === 'en' ? (pkg.maxBrowsers === 1 ? 'Browser' : 'Browsers') : 'ব্রাউজার'}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800/80 px-2 py-0.5 text-slate-700 dark:text-slate-300">
                      <Layers className="h-3 w-3 text-emerald-500" />
                      {pkg.maxTabs} {lang === 'en' ? (pkg.maxTabs === 1 ? 'Tab' : 'Tabs') : 'ট্যাব'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Signed-in & Verified User Activation Panel (Payment Request OR Redeem License Key — Web & Extension) */}
        {isVerifiedUser && user && !isSuspended && selectedPkg && (
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 sm:p-6 space-y-5">
            {/* Switch between Payment Request & License Key */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-4">
              <button
                type="button"
                onClick={() => setActiveMode('subscribe')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
                  activeMode === 'subscribe'
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Send className="h-3.5 w-3.5" />
                <span>
                  {lang === 'en'
                    ? 'Request Subscription (bKash / Nagad)'
                    : 'সাবস্ক্রিপশন রিকোয়েস্ট (বিকাশ / নগদ)'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveMode('license')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
                  activeMode === 'license'
                    ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Redeem License Key' : 'লাইসেন্স কী ব্যবহার করুন'}</span>
              </button>
            </div>

            {activeMode === 'subscribe' ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Payment Instructions */}
                <div className="lg:col-span-5 space-y-3 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/80 dark:bg-[#08101C] p-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    {lang === 'en' ? 'Step 1 · Send Payment' : 'ধাপ ১ · পেমেন্ট পাঠান'}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {lang === 'en' ? config.supportNoticeEn : config.supportNoticeBn}
                  </p>

                  <div className="space-y-2 pt-1">
                    {activePaymentMethods.map((pm) => {
                      const isBankCard = isBankPaymentMethod(pm);
                      if (isBankCard) {
                        const copyBundle = [
                          pm.bankName ? `Bank: ${pm.bankName}` : '',
                          pm.branchName ? `Branch: ${pm.branchName}` : '',
                          pm.accountName ? `A/C Name: ${pm.accountName}` : '',
                          pm.accountNumber ? `A/C No: ${pm.accountNumber}` : '',
                          pm.routingNumber ? `Routing: ${pm.routingNumber}` : '',
                          pm.accountType ? `Type: ${pm.accountType}` : '',
                        ]
                          .filter(Boolean)
                          .join('\n');

                        return (
                          <div
                            key={pm.id}
                            className="rounded-lg border border-sky-500/35 bg-white dark:bg-[#0D1624] p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <Landmark className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                                <span className="text-[11px] font-bold uppercase text-sky-700 dark:text-sky-300 truncate">
                                  {pm.bankName?.trim()
                                    ? pm.bankName.trim()
                                    : lang === 'bn'
                                    ? 'ব্যাংক ট্রান্সফার'
                                    : 'Bank Transfer'}
                                </span>
                                {pm.accountType && (
                                  <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-sky-700 dark:text-sky-300 shrink-0">
                                    {pm.accountType}
                                  </span>
                                )}
                              </div>
                              {copyBundle && (
                                <button
                                  type="button"
                                  onClick={() => void handleCopyText(copyBundle, `${pm.id}_all`)}
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[10.5px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                                >
                                  <Copy className="h-3 w-3" />
                                  <span>
                                    {copiedLabel === `${pm.id}_all`
                                      ? lang === 'en'
                                        ? 'Copied'
                                        : 'কপি হয়েছে'
                                      : lang === 'en'
                                      ? 'Copy All'
                                      : 'সব কপি'}
                                  </span>
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-1 gap-1 text-[11px]">
                              {pm.bankName && (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {lang === 'en' ? 'Bank Name' : 'ব্যাংক নেম'}:
                                  </span>
                                  <span className="font-semibold text-slate-900 dark:text-slate-100 text-right">
                                    {pm.bankName}
                                  </span>
                                </div>
                              )}
                              {pm.branchName && (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {lang === 'en' ? 'Branch Name' : 'ব্রাঞ্চ নেম'}:
                                  </span>
                                  <span className="font-semibold text-slate-900 dark:text-slate-100 text-right">
                                    {pm.branchName}
                                  </span>
                                </div>
                              )}
                              {pm.accountName && (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {lang === 'en' ? 'Account Name' : 'একাউন্ট নেম'}:
                                  </span>
                                  <span className="font-semibold text-slate-900 dark:text-slate-100 text-right">
                                    {pm.accountName}
                                  </span>
                                </div>
                              )}
                              {pm.accountNumber && (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {lang === 'en' ? 'Account No' : 'একাউন্ট নাম্বার'}:
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyText(pm.accountNumber, pm.id)}
                                    className="inline-flex items-center gap-1 font-mono font-bold text-slate-900 dark:text-slate-100 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                                  >
                                    <span>{pm.accountNumber}</span>
                                    <Copy className="h-3 w-3 opacity-60" />
                                  </button>
                                </div>
                              )}
                              {pm.routingNumber && (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {lang === 'en' ? 'Routing No' : 'রাউটিং নাম্বার'}:
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleCopyText(pm.routingNumber || '', `${pm.id}_rt`)
                                    }
                                    className="inline-flex items-center gap-1 font-mono font-semibold text-slate-800 dark:text-slate-200 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                                  >
                                    <span>{pm.routingNumber}</span>
                                    <Copy className="h-3 w-3 opacity-60" />
                                  </button>
                                </div>
                              )}
                              {pm.accountType && (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {lang === 'en' ? 'Account Type' : 'অ্যাকাউন্টের ধরন'}:
                                  </span>
                                  <span className="font-semibold text-slate-900 dark:text-slate-100 text-right">
                                    {pm.accountType}
                                  </span>
                                </div>
                              )}
                            </div>

                            {pm.note && (
                              <div className="pt-1 border-t border-slate-200/80 dark:border-slate-800 text-[10.5px] text-slate-500 dark:text-slate-400 leading-snug">
                                {pm.note}
                              </div>
                            )}
                          </div>
                        );
                      }

                      const accentClass =
                        pm.id === 'bkash'
                          ? 'text-pink-600 dark:text-pink-400'
                          : pm.id === 'nagad'
                          ? 'text-orange-600 dark:text-orange-400'
                          : pm.id === 'rocket'
                          ? 'text-purple-600 dark:text-purple-400'
                          : pm.id === 'upay'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400';
                      return (
                        <div
                          key={pm.id}
                          className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`text-[10.5px] font-bold uppercase ${accentClass}`}>
                                {lang === 'bn' ? pm.nameBn || pm.nameEn : pm.nameEn}
                              </span>
                              {pm.accountType && (
                                <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-600 dark:text-slate-400">
                                  {pm.accountType}
                                </span>
                              )}
                            </div>
                            {pm.accountNumber && (
                              <div className="text-sm font-mono font-bold tabular-nums break-all">
                                {pm.accountNumber}
                              </div>
                            )}
                            {pm.note && (
                              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                                {pm.note}
                              </div>
                            )}
                          </div>
                          {pm.accountNumber && (
                            <button
                              type="button"
                              onClick={() => void handleCopyText(pm.accountNumber, pm.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                            >
                              <Copy className="h-3 w-3" />
                              <span>
                                {copiedLabel === pm.id
                                  ? lang === 'en'
                                    ? 'Copied'
                                    : 'কপি হয়েছে'
                                  : lang === 'en'
                                  ? 'Copy'
                                  : 'কপি'}
                              </span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-2">
                    <a
                      href={`https://wa.me/${waIntl}?text=${waMessage}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/40 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>
                        {lang === 'en'
                          ? `Message Admin on WhatsApp (${config.whatsappNumber})`
                          : `হোয়াটসঅ্যাপে মেসেজ দিন (${config.whatsappNumber})`}
                      </span>
                    </a>
                  </div>
                </div>

                {/* Submission Form */}
                <form onSubmit={handleSubmitRequest} className="lg:col-span-7 space-y-3.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    {lang === 'en'
                      ? `Step 2 · Submit TrxID (${selectedPkg.nameEn} · ${selectedPkg.durationDays}d · ৳${selectedPkg.priceBdt.toLocaleString()})`
                      : `ধাপ ২ · পেমেন্ট তথ্য জমা দিন (${selectedPkg.nameBn} · ${selectedPkg.durationDays} দিন · ৳${selectedPkg.priceBdt.toLocaleString()})`}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'en' ? 'Payment Method' : 'পেমেন্ট মাধ্যম'}
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#08101C] px-3 py-2 text-xs font-semibold"
                      >
                        {activePaymentMethods.map((pm) => {
                          const label = isBankPaymentMethod(pm)
                            ? `${lang === 'bn' ? 'ব্যাংক ট্রান্সফার' : 'Bank Transfer'}${
                                pm.bankName?.trim() ? ` · ${pm.bankName.trim()}` : ''
                              }${pm.accountNumber ? ` (${pm.accountNumber.slice(-4)})` : ''}`
                            : `${lang === 'bn' ? pm.nameBn || pm.nameEn : pm.nameEn}${
                                pm.accountType ? ` (${pm.accountType})` : ''
                              }`;
                          return (
                            <option key={pm.id} value={pm.id}>
                              {label}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'en' ? 'Sender Phone / WhatsApp' : 'প্রেরকের ফোন / হোয়াটসঅ্যাপ'}
                      </label>
                      <input
                        type="tel"
                        required
                        minLength={6}
                        maxLength={30}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="01XXXXXXXXX"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#08101C] px-3 py-2 text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {lang === 'en' ? 'Transaction ID (TrxID)' : 'ট্রানজ্যাকশন আইডি (TrxID)'}
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={80}
                      value={transactionId}
                      onChange={(e) => setTransactionId(e.target.value)}
                      placeholder={lang === 'en' ? 'e.g. BKA9X72Q1M' : 'যেমন: BKA9X72Q1M'}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#08101C] px-3 py-2 text-xs font-mono uppercase"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {lang === 'en' ? 'Note (Optional)' : 'নোট (ঐচ্ছিক)'}
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={
                        lang === 'en'
                          ? 'Mention if you also need Multi-Browser or Multi-Tab permission'
                          : 'একাধিক ব্রাউজার বা ট্যাবের প্রয়োজন থাকলে এখানে লিখুন'
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#08101C] px-3 py-2 text-xs"
                    />
                  </div>

                  {reqFeedback && (
                    <div
                      className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                        reqFeedback.type === 'ok'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                      }`}
                    >
                      {reqFeedback.text}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submittingReq}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-50 px-5 py-2.5 text-xs font-bold text-white dark:text-slate-950 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>
                      {submittingReq
                        ? lang === 'en'
                          ? 'Submitting...'
                          : 'জমা হচ্ছে...'
                        : lang === 'en'
                        ? 'Submit Subscription Request'
                        : 'সাবস্ক্রিপশন রিকোয়েস্ট জমা দিন'}
                    </span>
                  </button>
                </form>
              </div>
            ) : (
              /* Redeem License Key Form */
              <form onSubmit={handleRedeemKey} className="max-w-lg space-y-3.5">
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {lang === 'en'
                    ? 'Already received a Subscription License Key from Admin? Enter it below to unlock instant access.'
                    : 'অ্যাডমিনের কাছ থেকে লাইসেন্স কী পেয়ে থাকলে নিচে বসিয়ে সাথে সাথে অ্যাক্সেস চালু করুন।'}
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    required
                    value={licenseInput}
                    onChange={(e) => setLicenseInput(normalizeLicenseKeyInput(e.target.value))}
                    placeholder="SMP-XXXX-XXXX-XXXX"
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#08101C] px-3.5 py-2.5 text-sm font-mono font-bold tracking-wider uppercase focus:border-sky-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={redeeming || licenseInput.length < 8}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 px-5 py-2.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>
                      {redeeming
                        ? lang === 'en'
                          ? 'Activating...'
                          : 'চালু হচ্ছে...'
                        : lang === 'en'
                        ? 'Activate Key'
                        : 'কী অ্যাক্টিভেট করুন'}
                    </span>
                  </button>
                </div>
                {keyFeedback && (
                  <div
                    className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                      keyFeedback.type === 'ok'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                    }`}
                  >
                    {keyFeedback.text}
                  </div>
                )}
              </form>
            )}

            {/* User's Submitted Requests History */}
            {(myRequests.length > 0 || loadingRequests) && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {lang === 'en' ? 'Your Recent Requests' : 'আপনার সাম্প্রতিক রিকোয়েস্টসমূহ'}
                </div>
                <div className="space-y-2">
                  {myRequests.map((reqItem) => (
                    <div
                      key={reqItem.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#08101C] px-3 py-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            reqItem.requestType === 'login_approval'
                              ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                              : reqItem.requestType === 'trial_request'
                              ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {reqItem.requestType === 'login_approval'
                            ? lang === 'en'
                              ? 'Login Approval'
                              : 'লগইন অনুমোদন'
                            : reqItem.requestType === 'trial_request'
                            ? lang === 'en'
                              ? 'Trial Request'
                              : 'ট্রায়াল রিকোয়েস্ট'
                            : lang === 'en'
                            ? 'Payment'
                            : 'পেমেন্ট'}
                        </span>
                        <span className="font-bold">{reqItem.planName || reqItem.planId}</span>
                        {reqItem.requestType !== 'login_approval' &&
                          reqItem.requestType !== 'trial_request' && (
                            <>
                              <span className="font-mono text-slate-500">
                                {getPaymentMethodLabel(
                                  reqItem.paymentMethod,
                                  config.paymentMethods,
                                  lang
                                )}{' '}
                                · {reqItem.transactionId}
                              </span>
                              <span className="font-mono font-semibold tabular-nums">
                                ৳{reqItem.amountBdt.toLocaleString()}
                              </span>
                            </>
                          )}
                      </div>
                      <div className="flex items-center gap-2">
                        {reqItem.adminNote && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {reqItem.adminNote}
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                            reqItem.status === 'approved'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : reqItem.status === 'rejected'
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {reqItem.status === 'approved' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : reqItem.status === 'rejected' ? (
                            <XCircle className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          <span>
                            {reqItem.status === 'approved'
                              ? lang === 'en'
                                ? 'Approved'
                                : 'অনুমোদিত'
                              : reqItem.status === 'rejected'
                              ? lang === 'en'
                                ? 'Rejected'
                                : 'বাতিল'
                              : lang === 'en'
                              ? 'Pending Review'
                              : 'যাচাই চলছে'}
                          </span>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800/80 py-4 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
        {lang === 'en' ? 'Developer:' : 'ডেভেলপার:'} মোঃ মনিরুজ্জামান রাসেল · 017rasel@gmail.com ·
        WhatsApp: 01740610375
      </footer>

      <ExtensionQuickUpdaterModal
        open={quickUpdaterOpen}
        onClose={() => setQuickUpdaterOpen(false)}
        lang={lang}
      />
    </div>
  );
}
