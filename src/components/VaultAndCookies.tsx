import {
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {COPY} from '../data/i18n';
import {PAYMENT_PROVIDERS} from '../data/ivacCatalog';
import type {Language, PaymentProvider, ProfileSettings, VaultCredential} from '../types';

export interface VaultCloudSyncStatus {
  canSync: boolean;
  userEmail: string | null;
  hasCloudVault: boolean;
  cloudCredentialCount: number;
  cloudDeviceLabel: string;
  cloudUpdatedAtMs: number | null;
  busy: boolean;
  feedback: {ok: boolean; text: string} | null;
  onPushVault: () => void;
  onPullVault: () => void;
  onDeleteCloudVault: () => void;
}

interface VaultAndCookiesProps {
  lang: Language;
  activeProfile: ProfileSettings;
  vaultInitialized: boolean;
  vaultUnlocked: boolean;
  vaultCredentials: VaultCredential[];
  vaultError: string | null;
  onUnlockVault: (passphrase: string) => Promise<boolean>;
  onCreateVault: (passphrase: string) => Promise<boolean>;
  onLockVault: () => void;
  onResetVault: () => void;
  onSaveCredential: (cred: Omit<VaultCredential, 'id' | 'updatedAt'>) => Promise<void>;
  onDeleteCredential: (id: string) => Promise<void>;
  onUpdateProfile: (profile: ProfileSettings) => void;
  vaultCloudSync?: VaultCloudSyncStatus;
  juniorStaffMode?: boolean;
  onToggleJuniorStaffMode?: () => void;
}

export function VaultAndCookies({
  lang,
  activeProfile,
  vaultInitialized,
  vaultUnlocked,
  vaultCredentials,
  vaultError,
  onUnlockVault,
  onCreateVault,
  onLockVault,
  onResetVault,
  onSaveCredential,
  onDeleteCredential,
  onUpdateProfile,
  vaultCloudSync,
  juniorStaffMode = false,
  onToggleJuniorStaffMode,
}: VaultAndCookiesProps) {
  const t = COPY[lang];
  const [passphrase, setPassphrase] = useState('');
  const [confirmResetVault, setConfirmResetVault] = useState(false);
  const [confirmDeleteCloudVault, setConfirmDeleteCloudVault] = useState(false);
  const [provider, setProvider] = useState<PaymentProvider>('bkash');
  const [label, setLabel] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [secretPin, setSecretPin] = useState('');
  const [cardHolderName, setCardHolderName] = useState('');
  const [cardIssueDate, setCardIssueDate] = useState('');
  const [cardExpiryDate, setCardExpiryDate] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [credError, setCredError] = useState<string | null>(null);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (juniorStaffMode) {
      setRevealedIds({});
    }
  }, [juniorStaffMode]);

  const handleVaultSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passphrase || passphrase.length < 4) return;
    const ok = vaultInitialized
      ? await onUnlockVault(passphrase)
      : await onCreateVault(passphrase);
    if (ok) setPassphrase('');
  };

  const formatCardNumberInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 19);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

  const formatMonthYearInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    if (digits.length <= 2) return digits;
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  };

  const isValidMonthYear = (value: string) => {
    const match = /^(\d{2})\/(\d{2})$/.exec(value.trim());
    if (!match) return false;
    const month = Number(match[1]);
    return month >= 1 && month <= 12;
  };

  const handleAddCred = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredError(null);

    if (provider === 'card') {
      const digitsOnly = accountNumber.replace(/\D/g, '');
      const cleanHolder = cardHolderName.trim();
      const cleanIssue = cardIssueDate.trim();
      const cleanExpiry = cardExpiryDate.trim();
      const cleanCvv = cardCvv.replace(/\D/g, '');
      const cleanPin = secretPin.trim();

      if (!cleanHolder) {
        setCredError(
          lang === 'en' ? 'Enter the card holder name.' : 'কার্ড হোল্ডার নেম লিখুন।'
        );
        return;
      }
      if (digitsOnly.length < 12 || digitsOnly.length > 19) {
        setCredError(
          lang === 'en'
            ? 'Enter a valid card number (12–19 digits).'
            : 'সঠিক কার্ড নাম্বার লিখুন (১২–১৯ ডিজিট)।'
        );
        return;
      }
      if (cleanIssue && !isValidMonthYear(cleanIssue)) {
        setCredError(
          lang === 'en'
            ? 'Issue date must be in MM/YY format.'
            : 'ইসু তারিখ MM/YY ফরম্যাটে লিখুন।'
        );
        return;
      }
      if (!isValidMonthYear(cleanExpiry)) {
        setCredError(
          lang === 'en'
            ? 'Expiry date must be in MM/YY format.'
            : 'এক্সপাইয়ার তারিখ MM/YY ফরম্যাটে লিখুন।'
        );
        return;
      }
      if (cleanCvv.length < 3 || cleanCvv.length > 4) {
        setCredError(
          lang === 'en'
            ? 'CVV/CVC must be 3 or 4 digits.'
            : 'CVV/CVC নাম্বার ৩ বা ৪ ডিজিটের হতে হবে।'
        );
        return;
      }
      if (!cleanPin) {
        setCredError(
          lang === 'en' ? 'Enter the card PIN number.' : 'কার্ড পিন নাম্বার লিখুন।'
        );
        return;
      }

      await onSaveCredential({
        label: label.trim() || `${cleanHolder} (••••${digitsOnly.slice(-4)})`,
        provider,
        accountNumber: formatCardNumberInput(digitsOnly),
        secretPin: cleanPin,
        cardHolderName: cleanHolder,
        cardIssueDate: cleanIssue || undefined,
        cardExpiryDate: cleanExpiry,
        cardCvv: cleanCvv,
      });

      setLabel('');
      setAccountNumber('');
      setSecretPin('');
      setCardHolderName('');
      setCardIssueDate('');
      setCardExpiryDate('');
      setCardCvv('');
      return;
    }

    if (!accountNumber.trim() || !secretPin.trim()) return;
    await onSaveCredential({
      label: label.trim() || `${provider.toUpperCase()} (${accountNumber.slice(-4)})`,
      provider,
      accountNumber: accountNumber.trim(),
      secretPin: secretPin.trim(),
    });
    setLabel('');
    setAccountNumber('');
    setSecretPin('');
  };

  const maskValue = (val: string) => {
    const clean = val.replace(/\s+/g, '');
    return clean.length <= 4
      ? '••••'
      : `${'•'.repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
  };

  const maskCardDisplay = (val: string) => {
    const digits = val.replace(/\D/g, '');
    if (digits.length <= 4) return '•••• •••• •••• ••••';
    return `•••• •••• •••• ${digits.slice(-4)}`;
  };

  return (
    <div className={vaultUnlocked ? 'space-y-5' : 'max-w-2xl mx-auto'}>
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 md:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg md:text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-emerald-500" />
              <span>{t.vaultTitle}</span>
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t.vaultSubtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
            {onToggleJuniorStaffMode && (
              <button
                type="button"
                onClick={onToggleJuniorStaffMode}
                title={
                  lang === 'en'
                    ? 'Hide all PINs, CVVs & full card/account numbers for junior operators'
                    : 'জুনিয়র অপারেটরদের জন্য সব পিন, CVV ও কার্ড নম্বর লুকিয়ে রাখুন'
                }
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  juniorStaffMode
                    ? 'border-amber-500 bg-amber-500/20 text-amber-800 dark:text-amber-200'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <ShieldAlert className={`h-3.5 w-3.5 ${juniorStaffMode ? 'text-amber-600 dark:text-amber-300' : 'text-slate-500'}`} />
                <span>
                  {juniorStaffMode
                    ? lang === 'en'
                      ? 'Junior Mode: PINs Hidden'
                      : 'জুনিয়র মোড: পিন লুকানো'
                    : lang === 'en'
                    ? 'Junior Staff Mode'
                    : 'জুনিয়র স্টাফ মোড'}
                </span>
              </button>
            )}
            {vaultUnlocked && (
              <button
                type="button"
                onClick={onLockVault}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>{t.vaultLock}</span>
              </button>
            )}
          </div>
        </div>

        {juniorStaffMode && (
          <div className="rounded-lg border border-amber-500/45 bg-amber-500/12 px-3.5 py-2.5 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-100">
            <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-300 shrink-0" />
            <span>
              {lang === 'en'
                ? 'Junior Staff Mode is active — PINs, CVVs, card dates, and full account numbers stay masked. Accounts can still be linked for autofill.'
                : 'জুনিয়র স্টাফ মোড চালু আছে — পিন, CVV, কার্ডের তারিখ ও পূর্ণ নম্বর লুকানো থাকবে, তবে অটো-ফিলের জন্য অ্যাকাউন্ট লিংক করা যাবে।'}
            </span>
          </div>
        )}

        {/* End-to-End Passphrase-Encrypted Multi-PC Cloud Vault Sync */}
        {vaultCloudSync && (
          <div className="rounded-xl border border-indigo-500/35 bg-indigo-500/[0.06] dark:bg-indigo-500/[0.08] p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-500/40 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                  {vaultCloudSync.busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : vaultCloudSync.canSync ? (
                    <Cloud className="h-4 w-4" />
                  ) : (
                    <CloudOff className="h-4 w-4" />
                  )}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                      {lang === 'en'
                        ? 'Encrypted Multi-PC Cloud Vault Sync'
                        : 'পাসফ্রেজ-এনক্রিপ্টেড মাল্টি-পিসি ভল্ট সিঙ্ক'}
                    </h3>
                    {vaultCloudSync.canSync && vaultCloudSync.hasCloudVault && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>
                          {lang === 'en'
                            ? `${vaultCloudSync.cloudCredentialCount} saved in Cloud`
                            : `ক্লাউডে ${vaultCloudSync.cloudCredentialCount}টি সেভ`}
                        </span>
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                    {vaultCloudSync.canSync
                      ? vaultCloudSync.hasCloudVault
                        ? lang === 'en'
                          ? `Encrypted blob ready${vaultCloudSync.cloudDeviceLabel ? ` from ${vaultCloudSync.cloudDeviceLabel}` : ''}. Pull on any PC and unlock using your Master Passphrase.`
                          : `এনক্রিপ্টেড ভল্ট ক্লাউডে আছে${vaultCloudSync.cloudDeviceLabel ? ` (${vaultCloudSync.cloudDeviceLabel})` : ''}। অন্য পিসিতে এনে আপনার মাস্টার পাসওয়ার্ড দিয়ে আনলক করুন।`
                        : lang === 'en'
                        ? 'Push your locked AES-GCM vault to sync payment PINs & cards safely across PCs.'
                        : 'আপনার লক করা AES-GCM ভল্ট ক্লাউডে পাঠান যাতে অন্য পিসিতে একই পাসওয়ার্ড দিয়ে আনলক করতে পারেন।'
                      : lang === 'en'
                      ? 'Sign in with your verified account to sync your encrypted vault across PCs.'
                      : 'ভল্ট ক্লাউড সিঙ্ক করতে আপনার ভেরিফায়েড অ্যাকাউন্টে লগইন করুন।'}
                  </p>
                </div>
              </div>

              {vaultCloudSync.canSync && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={vaultCloudSync.busy || !vaultInitialized}
                    onClick={vaultCloudSync.onPushVault}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <CloudUpload className="h-3.5 w-3.5" />
                    <span>{lang === 'en' ? 'Push Encrypted Vault' : 'ক্লাউডে পাঠান'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={vaultCloudSync.busy || !vaultCloudSync.hasCloudVault}
                    onClick={vaultCloudSync.onPullVault}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/45 bg-white dark:bg-[#0D1624] hover:bg-indigo-500/10 px-3 py-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <CloudDownload className="h-3.5 w-3.5" />
                    <span>{lang === 'en' ? 'Pull from Cloud' : 'ক্লাউড থেকে আনুন'}</span>
                  </button>
                  {vaultCloudSync.hasCloudVault && !confirmDeleteCloudVault && (
                    <button
                      type="button"
                      disabled={vaultCloudSync.busy}
                      onClick={() => setConfirmDeleteCloudVault(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1.5 text-xs font-bold text-rose-700 dark:text-rose-300 disabled:opacity-50 cursor-pointer"
                      title={lang === 'en' ? 'Delete Cloud Vault' : 'ক্লাউড ভল্ট মুছুন'}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {confirmDeleteCloudVault && (
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/15 px-2.5 py-1 text-[11px]">
                      <span className="font-semibold text-rose-700 dark:text-rose-200">
                        {lang === 'en' ? 'Delete cloud copy?' : 'ক্লাউড কপি মুছবেন?'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteCloudVault(false);
                          vaultCloudSync.onDeleteCloudVault();
                        }}
                        className="rounded bg-rose-600 px-2 py-0.5 font-bold text-white cursor-pointer"
                      >
                        {lang === 'en' ? 'Yes' : 'হ্যাঁ'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCloudVault(false)}
                        className="rounded border border-slate-400/50 px-2 py-0.5 font-semibold cursor-pointer"
                      >
                        {lang === 'en' ? 'No' : 'না'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-indigo-500/20 pt-2 text-[11px] text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>
                  {lang === 'en'
                    ? 'Zero-knowledge AES-256-GCM: Only encrypted ciphertext syncs — your passphrase never leaves this PC.'
                    : 'জিরো-নলেজ AES-256-GCM: শুধুমাত্র এনক্রিপ্টেড ডেটা সিঙ্ক হয় — আপনার মাস্টার পাসওয়ার্ড কখনোই সার্ভারে যায় না।'}
                </span>
              </span>
              {vaultCloudSync.cloudUpdatedAtMs && (
                <span className="inline-flex items-center gap-1 font-mono text-[10.5px]">
                  <Laptop className="h-3 w-3" />
                  <span>
                    {new Date(vaultCloudSync.cloudUpdatedAtMs).toLocaleTimeString(
                      lang === 'bn' ? 'bn-BD' : 'en-GB',
                      {hour: '2-digit', minute: '2-digit'}
                    )}
                  </span>
                </span>
              )}
            </div>

            {vaultCloudSync.feedback && (
              <p
                className={`text-xs font-semibold ${
                  vaultCloudSync.feedback.ok
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {vaultCloudSync.feedback.text}
              </p>
            )}
          </div>
        )}

        {!vaultUnlocked ? (
          <form onSubmit={handleVaultSubmit} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] p-5 space-y-4">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
              <Lock className="h-4 w-4 text-amber-500" />
              <span>{vaultInitialized ? t.vaultLocked : t.vaultSetPass}</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {vaultInitialized
                ? lang === 'en'
                  ? 'Enter your master passphrase to decrypt saved bKash, Nagad, Rocket, Upay, or Card credentials locally.'
                  : 'সংরক্ষিত বিকাশ, নগদ, রকেট বা কার্ডের তথ্য আনলক করতে আপনার মাস্টার পাসওয়ার্ড দিন।'
                : lang === 'en'
                ? 'Choose a master passphrase (minimum 4 characters) to encrypt payment PINs locally with AES-GCM.'
                : 'পেমেন্ট পিন AES-GCM দিয়ে এনক্রিপ্ট করে সেভ করতে একটি মাস্টার পাসওয়ার্ড (কমপক্ষে ৪ অক্ষর) তৈরি করুন।'}
            </p>
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder={lang === 'en' ? 'Master passphrase' : 'মাস্টার পাসওয়ার্ড'}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
            {vaultError && <p className="text-xs text-rose-500">{vaultError}</p>}
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-4 py-2 text-sm font-semibold text-white dark:text-slate-950 transition-colors cursor-pointer"
            >
              <Unlock className="h-4 w-4" />
              <span>{vaultInitialized ? t.vaultUnlock : t.vaultSetPass}</span>
            </button>

            {vaultInitialized && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                {!confirmResetVault ? (
                  <button
                    type="button"
                    onClick={() => setConfirmResetVault(true)}
                    className="w-full text-center text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    {lang === 'en'
                      ? 'Forgot passphrase? Reset Vault'
                      : 'পাসওয়ার্ড ভুলে গেছেন? ভল্ট রিসেট করুন'}
                  </button>
                ) : (
                  <div className="rounded-lg border border-rose-500/40 bg-rose-500/8 p-3 space-y-2.5">
                    <p className="text-[11px] text-rose-700 dark:text-rose-300 leading-relaxed">
                      {lang === 'en'
                        ? 'Resetting deletes all saved encrypted credentials in this browser and lets you create a new master passphrase. Continue?'
                        : 'রিসেট করলে এই ব্রাউজারে সেভ করা সব এনক্রিপ্টেড পেমেন্ট তথ্য মুছে যাবে এবং আপনি নতুন পাসওয়ার্ড সেট করতে পারবেন। নিশ্চিত?'}
                    </p>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmResetVault(false)}
                        className="rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {lang === 'en' ? 'Cancel' : 'বাতিল'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onResetVault();
                          setPassphrase('');
                          setConfirmResetVault(false);
                        }}
                        className="rounded-md bg-rose-600 hover:bg-rose-500 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        {lang === 'en' ? 'Confirm Reset' : 'রিসেট নিশ্চিত'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </form>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Add Credential Form */}
            <form
              onSubmit={handleAddCred}
              className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] p-4"
            >
              <select
                value={provider}
                onChange={(e) => {
                  const nextProvider = e.target.value as PaymentProvider;
                  setProvider(nextProvider);
                  setCredError(null);
                  setAccountNumber('');
                  setSecretPin('');
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {PAYMENT_PROVIDERS.map((pp) => (
                  <option key={pp.id} value={pp.id}>
                    {lang === 'en' ? pp.nameEn : pp.nameBn}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={
                  provider === 'card'
                    ? lang === 'en'
                      ? 'Label (optional, e.g. Visa Debit)'
                      : 'লেবেল (ঐচ্ছিক, যেমন: ভিসা কার্ড)'
                    : lang === 'en'
                    ? 'Label (e.g. Personal bKash)'
                    : 'নাম (যেমন: পার্সোনাল বিকাশ)'
                }
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />

              {provider === 'card' ? (
                <>
                  <input
                    type="text"
                    autoComplete="off"
                    value={cardHolderName}
                    onChange={(e) => {
                      setCardHolderName(e.target.value);
                      setCredError(null);
                    }}
                    placeholder={
                      lang === 'en' ? 'Card Holder Name' : 'কার্ড হোল্ডার নেম'
                    }
                    className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    required
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={accountNumber}
                    onChange={(e) => {
                      setAccountNumber(formatCardNumberInput(e.target.value));
                      setCredError(null);
                    }}
                    placeholder={
                      lang === 'en'
                        ? 'Card Number (1234 5678 9012 3456)'
                        : 'কার্ড নাম্বার (1234 5678 9012 3456)'
                    }
                    className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2 text-sm font-mono tabular-nums tracking-wider text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    required
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={cardIssueDate}
                    onChange={(e) => {
                      setCardIssueDate(formatMonthYearInput(e.target.value));
                      setCredError(null);
                    }}
                    placeholder={
                      lang === 'en' ? 'Issue Date (MM/YY)' : 'ইসু তারিখ (MM/YY)'
                    }
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={cardExpiryDate}
                    onChange={(e) => {
                      setCardExpiryDate(formatMonthYearInput(e.target.value));
                      setCredError(null);
                    }}
                    placeholder={
                      lang === 'en' ? 'Expiry Date (MM/YY)' : 'এক্সপাইয়ার তারিখ (MM/YY)'
                    }
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    required
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={4}
                    value={cardCvv}
                    onChange={(e) => {
                      setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4));
                      setCredError(null);
                    }}
                    placeholder={lang === 'en' ? 'CVV / CVC Number' : 'CVV/CVC নাম্বার'}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    required
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    value={secretPin}
                    onChange={(e) => {
                      setSecretPin(e.target.value);
                      setCredError(null);
                    }}
                    placeholder={lang === 'en' ? 'Card PIN Number' : 'কার্ড পিন নাম্বার'}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    required
                  />
                </>
              ) : (
                <>
                  <input
                    type="text"
                    autoComplete="off"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder={lang === 'en' ? 'Mobile Number' : 'মোবাইল নম্বর'}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                    required
                  />
                  <input
                    type="password"
                    autoComplete="off"
                    value={secretPin}
                    onChange={(e) => setSecretPin(e.target.value)}
                    placeholder={lang === 'en' ? 'Payment PIN / Password' : 'পেমেন্ট পিন / পাসওয়ার্ড'}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                    required
                  />
                </>
              )}

              {credError && (
                <p className="sm:col-span-2 text-xs text-rose-500 font-medium">{credError}</p>
              )}

              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-4 py-2 text-xs font-semibold text-white dark:text-slate-950 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>
                  {provider === 'card'
                    ? lang === 'en'
                      ? 'Save Encrypted Card'
                      : 'এনক্রিপ্টেড কার্ড সেভ করুন'
                    : lang === 'en'
                    ? 'Save Encrypted Credential'
                    : 'এনক্রিপ্টেড পিন সেভ করুন'}
                </span>
              </button>
            </form>

            {/* Right: Saved List */}
            <div className="lg:col-span-7 divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#070E17] px-4">
              {vaultCredentials.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? 'No saved payment accounts yet. Add bKash, Nagad, Rocket, or Card on the left.'
                    : 'এখনো কোনো পেমেন্ট অ্যাকাউন্ট সেভ করা হয়নি। বাম পাশে বিকাশ, নগদ, রকেট বা কার্ড যোগ করুন।'}
                </p>
              ) : (
                vaultCredentials.map((cred) => {
                  const revealed = !juniorStaffMode && Boolean(revealedIds[cred.id]);
                  const linked = activeProfile.vaultCredentialId === cred.id;
                  const meta = PAYMENT_PROVIDERS.find((p) => p.id === cred.provider);
                  const isCard = cred.provider === 'card';
                  return (
                    <div key={cred.id} className="py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {cred.label}
                          <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                            · {lang === 'en' ? meta?.nameEn : meta?.nameBn}
                          </span>
                        </div>
                        {isCard ? (
                          <div className="mt-0.5 space-y-0.5 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {cred.cardHolderName && (
                              <div className="font-sans text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate">
                                {cred.cardHolderName}
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span>
                                {revealed
                                  ? formatCardNumberInput(cred.accountNumber)
                                  : maskCardDisplay(cred.accountNumber)}
                              </span>
                              {cred.cardIssueDate && (
                                <span>
                                  · {lang === 'en' ? 'Issue' : 'ইসু'}:{' '}
                                  {revealed ? cred.cardIssueDate : '••/••'}
                                </span>
                              )}
                              {cred.cardExpiryDate && (
                                <span>
                                  · {lang === 'en' ? 'Exp' : 'এক্সপাইয়ার'}:{' '}
                                  {revealed ? cred.cardExpiryDate : '••/••'}
                                </span>
                              )}
                              {cred.cardCvv && (
                                <span>· CVV: {revealed ? cred.cardCvv : '•••'}</span>
                              )}
                              <span>· PIN: {revealed ? cred.secretPin : '••••'}</span>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {revealed ? cred.accountNumber : maskValue(cred.accountNumber)} · PIN:{' '}
                            {revealed ? cred.secretPin : '••••'}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateProfile({
                              ...activeProfile,
                              paymentProvider: cred.provider,
                              vaultCredentialId: cred.id,
                            })
                          }
                          className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                            linked
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {linked ? (lang === 'en' ? 'Linked' : 'লিংকড') : lang === 'en' ? 'Link' : 'লিংক'}
                        </button>
                        <button
                          type="button"
                          disabled={juniorStaffMode}
                          onClick={() => {
                            if (juniorStaffMode) return;
                            setRevealedIds((prev) => ({...prev, [cred.id]: !prev[cred.id]}));
                          }}
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                          title={
                            juniorStaffMode
                              ? lang === 'en'
                                ? 'Disabled in Junior Staff Mode'
                                : 'জুনিয়র স্টাফ মোডে বন্ধ'
                              : revealed
                              ? 'Hide'
                              : 'Show'
                          }
                        >
                          {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCredential(cred.id)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-rose-500 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
