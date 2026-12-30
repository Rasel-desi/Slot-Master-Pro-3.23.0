import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileLock2,
  Loader2,
  Lock,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import type {
  AudioConfig,
  Language,
  ProfileSettings,
  ScheduleConfig,
  ThemeMode,
  VaultCredential,
  WebhookConfig,
} from '../types';
import {
  buildBackupPayload,
  decryptBackupEnvelope,
  downloadEncryptedBackupFile,
  encryptBackupPayload,
  getPassphraseStrength,
  MAX_BACKUP_FILE_BYTES,
  MIN_BACKUP_PASSPHRASE_LENGTH,
  type BackupPayload,
} from '../utils/backupCrypto';
import {getRawEncryptedVaultBlob} from '../utils/cryptoVault';

interface EncryptedBackupModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  profiles: ProfileSettings[];
  vaultUnlocked: boolean;
  vaultCredentials: VaultCredential[];
  webhook: WebhookConfig;
  theme: ThemeMode;
  audio: AudioConfig;
  schedule: ScheduleConfig;
  onRestoreBackup?: (
    payload: BackupPayload,
    selection: {
      restoreProfiles: boolean;
      replaceExistingProfiles: boolean;
      restoreVaultBlob: boolean;
      restoreWebhooks: boolean;
      restorePreferences: boolean;
    }
  ) => void;
  onLog?: (
    level: 'info' | 'success' | 'warn' | 'error',
    messageEn: string,
    messageBn: string
  ) => void;
}

export function EncryptedBackupModal({
  open,
  onClose,
  lang,
  profiles,
  vaultUnlocked,
  vaultCredentials,
  webhook,
  theme,
  audio,
  schedule,
  onRestoreBackup,
  onLog,
}: EncryptedBackupModalProps) {
  const [mode, setMode] = useState<'export' | 'verify'>('export');
  const [includeProfiles, setIncludeProfiles] = useState(true);
  const [includeSessionCookies, setIncludeSessionCookies] = useState(false);
  const [includeCredentialsMetadata, setIncludeCredentialsMetadata] = useState(true);
  const [includeEncryptedVaultBlob, setIncludeEncryptedVaultBlob] = useState(false);
  const [includeWebhooks, setIncludeWebhooks] = useState(true);
  const [includePreferences, setIncludePreferences] = useState(true);

  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [isEncrypting, setIsEncrypting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);

  // Verify tab state
  const [verifyFile, setVerifyFile] = useState<File | null>(null);
  const [verifyPassphrase, setVerifyPassphrase] = useState('');
  const [showVerifyPass, setShowVerifyPass] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifiedPayload, setVerifiedPayload] = useState<BackupPayload | null>(null);
  const [restoreProfiles, setRestoreProfiles] = useState(true);
  const [replaceExistingProfiles, setReplaceExistingProfiles] = useState(false);
  const [restoreVaultBlob, setRestoreVaultBlob] = useState(true);
  const [restoreWebhooks, setRestoreWebhooks] = useState(true);
  const [restorePreferences, setRestorePreferences] = useState(true);
  const [confirmingRestore, setConfirmingRestore] = useState(false);
  const [restoreSuccess, setRestoreSuccess] = useState<string | null>(null);

  const vaultExists = open ? Boolean(getRawEncryptedVaultBlob()) : false;

  // Wipe sensitive passphrase fields whenever modal closes
  useEffect(() => {
    if (!open) {
      setPassphrase('');
      setConfirmPassphrase('');
      setShowPassphrase(false);
      setExportError(null);
      setExportSuccess(null);
      setVerifyPassphrase('');
      setShowVerifyPass(false);
      setVerifyError(null);
      setVerifiedPayload(null);
      setVerifyFile(null);
      setConfirmingRestore(false);
      setRestoreSuccess(null);
      setReplaceExistingProfiles(false);
    }
  }, [open]);

  if (!open) return null;

  const strength = getPassphraseStrength(passphrase);
  const hasAnySection =
    includeProfiles ||
    includeCredentialsMetadata ||
    (vaultExists && includeEncryptedVaultBlob) ||
    includeWebhooks ||
    includePreferences;
  const passLongEnough = passphrase.length >= MIN_BACKUP_PASSPHRASE_LENGTH;
  const passMatches = confirmPassphrase.length > 0 && passphrase === confirmPassphrase;
  const canExport = hasAnySection && passLongEnough && passMatches && !isEncrypting;

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    setExportError(null);
    setExportSuccess(null);

    if (!hasAnySection) {
      setExportError(
        lang === 'en'
          ? 'Select at least one section to export.'
          : 'এক্সপোর্ট করার জন্য অন্তত একটি অংশ নির্বাচন করুন।'
      );
      return;
    }
    if (!passLongEnough) {
      setExportError(
        lang === 'en'
          ? `Passphrase must be at least ${MIN_BACKUP_PASSPHRASE_LENGTH} characters.`
          : `পাসওয়ার্ড কমপক্ষে ${MIN_BACKUP_PASSPHRASE_LENGTH} অক্ষরের হতে হবে।`
      );
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setExportError(
        lang === 'en' ? 'Passphrases do not match.' : 'দুটি পাসওয়ার্ড এক হয়নি।'
      );
      return;
    }

    setIsEncrypting(true);
    try {
      const payload = buildBackupPayload({
        profiles,
        vaultUnlocked,
        vaultCredentials,
        webhook,
        lang,
        theme,
        audio,
        schedule,
        options: {
          includeProfiles,
          includeSessionCookies,
          includeCredentialsMetadata,
          includeEncryptedVaultBlob: vaultExists && includeEncryptedVaultBlob,
          includeWebhooks,
          includePreferences,
        },
      });
      const envelope = await encryptBackupPayload(payload, passphrase);
      const fileName = downloadEncryptedBackupFile(envelope);
      try {
        window.localStorage.setItem('smp_last_backup_at_v1', String(Date.now()));
        window.dispatchEvent(new Event('smp:backup-saved'));
      } catch {
        // ignore storage errors
      }

      // Clear passphrases from component memory immediately
      setPassphrase('');
      setConfirmPassphrase('');

      const msgEn = `Encrypted backup downloaded: ${fileName}`;
      const msgBn = `এনক্রিপ্টেড ব্যাকআপ ডাউনলোড হয়েছে: ${fileName}`;
      setExportSuccess(lang === 'en' ? msgEn : msgBn);
      onLog?.(
        'success',
        `Exported AES-256 encrypted JSON backup (${fileName}).`,
        `AES-256 এনক্রিপ্টেড JSON ব্যাকআপ এক্সপোর্ট হয়েছে (${fileName})।`
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : lang === 'en'
          ? 'Could not encrypt backup file.'
          : 'ব্যাকআপ ফাইল এনক্রিপ্ট করা যায়নি।';
      setExportError(message);
    } finally {
      setIsEncrypting(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError(null);
    setVerifiedPayload(null);

    if (!verifyFile) {
      setVerifyError(
        lang === 'en' ? 'Choose an encrypted backup JSON file.' : 'একটি এনক্রিপ্টেড ব্যাকআপ JSON ফাইল নির্বাচন করুন।'
      );
      return;
    }
    if (verifyFile.size > MAX_BACKUP_FILE_BYTES) {
      setVerifyError(
        lang === 'en' ? 'Backup file is too large (max 10 MB).' : 'ফাইলের আকার অনেক বড় (সর্বোচ্চ ১০ MB)।'
      );
      return;
    }

    setIsVerifying(true);
    try {
      const text = await verifyFile.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error(
          lang === 'en' ? 'Selected file is not valid JSON.' : 'নির্বাচিত ফাইলটি বৈধ JSON নয়।'
        );
      }
      const decrypted = await decryptBackupEnvelope(parsed, verifyPassphrase);
      setVerifiedPayload(decrypted);
      setRestoreProfiles(Array.isArray(decrypted.profiles) && decrypted.profiles.length > 0);
      setRestoreVaultBlob(Boolean(decrypted.credentialsMetadata?.encryptedVaultBlob));
      setRestoreWebhooks(Boolean(decrypted.webhooks));
      setRestorePreferences(Boolean(decrypted.preferences));
      setConfirmingRestore(false);
      setRestoreSuccess(null);
      setVerifyPassphrase('');
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : lang === 'en'
          ? 'Verification failed.'
          : 'যাচাইকরণ ব্যর্থ হয়েছে।';
      setVerifyError(message);
    } finally {
      setIsVerifying(false);
    }
  };

  const strengthLabel =
    strength === 'strong'
      ? lang === 'en'
        ? 'Strong'
        : 'শক্তিশালী'
      : strength === 'fair'
      ? lang === 'en'
        ? 'Fair'
        : 'মাঝারি'
      : strength === 'short'
      ? lang === 'en'
        ? `Min ${MIN_BACKUP_PASSPHRASE_LENGTH} chars`
        : `কমপক্ষে ${MIN_BACKUP_PASSPHRASE_LENGTH} অক্ষর`
      : '';

  const strengthColor =
    strength === 'strong'
      ? 'text-emerald-600 dark:text-emerald-400'
      : strength === 'fair'
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-rose-500';

  const webhookConfigured = Boolean(
    webhook.telegram.botToken.trim() || webhook.discord.webhookUrl.trim()
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="encrypted-backup-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0D1624] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <FileLock2 className="h-5 w-5 text-emerald-500" />
            <div>
              <h2
                id="encrypted-backup-title"
                className="text-base font-bold text-slate-900 dark:text-slate-100"
              >
                {lang === 'en' ? 'Encrypted JSON Backup' : 'এনক্রিপ্টেড JSON ব্যাকআপ'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'en'
                  ? 'AES-256-GCM local encryption with PBKDF2-SHA256 key derivation.'
                  : 'PBKDF2-SHA256 সহ ব্রাউজারেই AES-256-GCM এনক্রিপ্টেড ব্যাকআপ তৈরি করুন।'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'en' ? 'Close' : 'বন্ধ করুন'}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="px-5 pt-3.5 flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0A1320]">
          <button
            type="button"
            onClick={() => setMode('export')}
            className={`pb-2.5 px-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              mode === 'export'
                ? 'border-emerald-500 text-emerald-700 dark:text-emerald-300'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {lang === 'en' ? 'Export Backup' : 'ব্যাকআপ এক্সপোর্ট'}
          </button>
          <button
            type="button"
            onClick={() => setMode('verify')}
            className={`pb-2.5 px-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              mode === 'verify'
                ? 'border-cyan-500 text-cyan-700 dark:text-cyan-300'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {lang === 'en' ? 'Verify Backup File' : 'ব্যাকআপ যাচাই করুন'}
          </button>
        </div>

        {mode === 'export' ? (
          <form onSubmit={handleExport} className="p-5 overflow-y-auto space-y-4">
            {/* Section Selection */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] p-4 space-y-3">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                {lang === 'en' ? 'Data Included in Backup' : 'ব্যাকআপে যে তথ্য থাকবে'}
              </div>

              <div className="space-y-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeProfiles}
                    onChange={(e) => setIncludeProfiles(e.target.checked)}
                    className="mt-0.5 accent-emerald-500 rounded"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {lang === 'en'
                        ? `All Profile Settings (${profiles.length})`
                        : `সকল প্রোফাইল সেটিংস (${profiles.length}টি)`}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'en'
                        ? 'Applicant details, mission/center, visa category, preferred dates, PDF slot metadata, and confirmed slip history.'
                        : 'আবেদনকারীর তথ্য, মিশন/সেন্টার, ভিসা ক্যাটাগরি, তারিখ, PDF মেটাডেটা ও কনফার্ম স্লিপ।'}
                    </div>
                  </div>
                </label>

                {includeProfiles && (
                  <label className="ml-6 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeSessionCookies}
                      onChange={(e) => setIncludeSessionCookies(e.target.checked)}
                      className="accent-amber-500 rounded"
                    />
                    <span>
                      {lang === 'en'
                        ? 'Include saved session cookies (off by default)'
                        : 'সেভ করা সেশন কুকি যুক্ত করুন (ডিফল্ট বন্ধ)'}
                    </span>
                  </label>
                )}

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeCredentialsMetadata}
                    onChange={(e) => setIncludeCredentialsMetadata(e.target.checked)}
                    className="mt-0.5 accent-emerald-500 rounded"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {lang === 'en'
                        ? `Credentials Metadata (${
                            vaultUnlocked ? `${vaultCredentials.length} items` : 'vault locked'
                          })`
                        : `ক্রেডেনশিয়াল মেটাডেটা (${
                            vaultUnlocked ? `${vaultCredentials.length}টি` : 'ভল্ট লকড'
                          })`}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {vaultUnlocked
                        ? lang === 'en'
                          ? 'Labels, providers, masked last 4 digits, and timestamps. Raw PINs are never exported in plaintext.'
                          : 'লেবেল, প্রোভাইডার, শেষ ৪ ডিজিট ও সময়। আসল পিন কখনো প্লেইনটেক্সটে যায় না।'
                        : lang === 'en'
                        ? 'Unlock the Vault first to list metadata items, or include the encrypted vault blob below.'
                        : 'মেটাডেটা তালিকা যুক্ত করতে আগে ভল্ট আনলক করুন, অথবা নিচের এনক্রিপ্টেড ভল্ট যুক্ত করুন।'}
                    </div>
                  </div>
                </label>

                {vaultExists && (
                  <label className="ml-6 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeEncryptedVaultBlob}
                      onChange={(e) => setIncludeEncryptedVaultBlob(e.target.checked)}
                      className="accent-emerald-500 rounded"
                    />
                    <span>
                      {lang === 'en'
                        ? 'Also bundle existing encrypted vault blob (stays locked by vault passphrase)'
                        : 'সংরক্ষিত এনক্রিপ্টেড ভল্ট ডেটা যুক্ত করুন (ভল্ট পাসওয়ার্ড দিয়ে লকড থাকবে)'}
                    </span>
                  </label>
                )}

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeWebhooks}
                    onChange={(e) => setIncludeWebhooks(e.target.checked)}
                    className="mt-0.5 accent-emerald-500 rounded"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {lang === 'en'
                        ? `Webhook Configurations (${
                            webhookConfigured ? 'configured' : 'empty'
                          })`
                        : `ওয়েবহুক কনফিগারেশন (${
                            webhookConfigured ? 'সেট করা আছে' : 'খালি'
                          })`}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'en'
                        ? 'Telegram bot token, chat ID, Discord webhook URL, and trigger rules.'
                        : 'Telegram বট টোকেন, চ্যাট আইডি, Discord URL ও নোটিফিকেশন অপশন।'}
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePreferences}
                    onChange={(e) => setIncludePreferences(e.target.checked)}
                    className="mt-0.5 accent-emerald-500 rounded"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {lang === 'en'
                        ? 'Audio Alerts, Schedule & App Preferences'
                        : 'অডিও অ্যালার্ট, শিডিউল ও অ্যাপ সেটিংস'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'en'
                        ? 'Language, theme, alert tones, and cron/daily auto-run schedule.'
                        : 'ভাষা, থিম, ভিন্ন সাউন্ড সেটিংস ও অটো-রান শিডিউল।'}
                    </div>
                  </div>
                </label>
              </div>
            </div>

            {/* Passphrase Inputs */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0A1320] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <Lock className="h-3.5 w-3.5 text-emerald-500" />
                  <span>
                    {lang === 'en' ? 'Backup Encryption Passphrase' : 'ব্যাকআপ এনক্রিপশন পাসওয়ার্ড'}
                  </span>
                </div>
                {strengthLabel && (
                  <span className={`text-[11px] font-semibold ${strengthColor}`}>
                    {strengthLabel}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="relative">
                  <input
                    type={showPassphrase ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={passphrase}
                    onChange={(e) => {
                      setPassphrase(e.target.value);
                      setExportError(null);
                      setExportSuccess(null);
                    }}
                    placeholder={
                      lang === 'en'
                        ? `New passphrase (min ${MIN_BACKUP_PASSPHRASE_LENGTH} chars)`
                        : `নতুন পাসওয়ার্ড (কমপক্ষে ${MIN_BACKUP_PASSPHRASE_LENGTH} অক্ষর)`
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] pl-3 pr-9 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassphrase((prev) => !prev)}
                    aria-label={showPassphrase ? 'Hide passphrase' : 'Show passphrase'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassphrase ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <input
                  type={showPassphrase ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassphrase}
                  onChange={(e) => {
                    setConfirmPassphrase(e.target.value);
                    setExportError(null);
                  }}
                  placeholder={lang === 'en' ? 'Confirm passphrase' : 'পাসওয়ার্ড নিশ্চিত করুন'}
                  className={`w-full rounded-lg border bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none ${
                    confirmPassphrase && !passMatches
                      ? 'border-rose-500 focus:border-rose-500'
                      : 'border-slate-300 dark:border-slate-700 focus:border-emerald-500'
                  }`}
                />
              </div>
              {confirmPassphrase && !passMatches && (
                <p className="text-[11px] text-rose-500">
                  {lang === 'en' ? 'Passphrases do not match.' : 'দুটি পাসওয়ার্ড মিলছে না।'}
                </p>
              )}
            </div>

            {exportError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{exportError}</span>
              </div>
            )}

            {exportSuccess && (
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span className="break-all">{exportSuccess}</span>
              </div>
            )}

            <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 px-1">
              <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
              <p>
                {lang === 'en'
                  ? 'Encryption happens strictly inside your browser. Store your passphrase safely — lost passphrases cannot be recovered.'
                  : 'এনক্রিপশন সম্পূর্ণ আপনার ব্রাউজারেই সম্পন্ন হয়। পাসওয়ার্ডটি নিরাপদে রাখুন — ভুলে গেলে ব্যাকআপ খোলা যাবে না।'}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {lang === 'en' ? 'Close' : 'বন্ধ করুন'}
              </button>
              <button
                type="submit"
                disabled={!canExport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-45 disabled:cursor-not-allowed px-4 py-2 text-xs font-semibold text-white dark:text-slate-950 cursor-pointer"
              >
                {isEncrypting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>
                  {isEncrypting
                    ? lang === 'en'
                      ? 'Encrypting...'
                      : 'এনক্রিপ্ট হচ্ছে...'
                    : lang === 'en'
                    ? 'Export Encrypted JSON'
                    : 'এনক্রিপ্টেড JSON এক্সপোর্ট'}
                </span>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="p-5 overflow-y-auto space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] p-4 space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {lang === 'en'
                  ? 'Select a previously exported .enc.json backup file and enter its passphrase to confirm integrity locally without changing current settings.'
                  : 'আগে এক্সপোর্ট করা .enc.json ফাইল ও পাসওয়ার্ড দিয়ে বর্তমান সেটিংস পরিবর্তন না করেই ব্যাকআপের সঠিকতা যাচাই করুন।'}
              </p>

              <label className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3.5 py-3 text-xs cursor-pointer hover:border-cyan-500 transition-colors">
                <span className="truncate font-mono text-slate-700 dark:text-slate-200">
                  {verifyFile
                    ? verifyFile.name
                    : lang === 'en'
                    ? 'Choose .enc.json backup file...'
                    : '.enc.json ব্যাকআপ ফাইল নির্বাচন করুন...'}
                </span>
                <span className="shrink-0 inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-400 font-semibold">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{lang === 'en' ? 'Browse' : 'ফাইল'}</span>
                </span>
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    setVerifyFile(e.target.files?.[0] || null);
                    setVerifyError(null);
                    setVerifiedPayload(null);
                  }}
                />
              </label>

              <div className="relative">
                <input
                  type={showVerifyPass ? 'text' : 'password'}
                  autoComplete="off"
                  value={verifyPassphrase}
                  onChange={(e) => {
                    setVerifyPassphrase(e.target.value);
                    setVerifyError(null);
                  }}
                  placeholder={lang === 'en' ? 'Enter backup passphrase' : 'ব্যাকআপ পাসওয়ার্ড দিন'}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] pl-3 pr-9 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowVerifyPass((prev) => !prev)}
                  aria-label={showVerifyPass ? 'Hide passphrase' : 'Show passphrase'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showVerifyPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            {verifyError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{verifyError}</span>
              </div>
            )}

            {verifiedPayload && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/8 p-4 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-bold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    {lang === 'en'
                      ? 'Backup decrypted and integrity verified!'
                      : 'ব্যাকআপ সফলভাবে যাচাই হয়েছে!'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 pt-1 text-[11px] text-slate-700 dark:text-slate-300 font-mono">
                  <span>
                    {lang === 'en' ? 'Exported:' : 'সময়:'}{' '}
                    {new Date(verifiedPayload.exportedAt).toLocaleString()}
                  </span>
                  <span>
                    {lang === 'en' ? 'Profiles:' : 'প্রোফাইল:'}{' '}
                    {Array.isArray(verifiedPayload.profiles) ? verifiedPayload.profiles.length : 0}
                  </span>
                  <span>
                    {lang === 'en' ? 'Cred. Metadata:' : 'ক্রেড. মেটাডেটা:'}{' '}
                    {verifiedPayload.credentialsMetadata?.items?.length ?? 0}
                  </span>
                  <span>
                    {lang === 'en' ? 'Vault Blob:' : 'ভল্ট ব্লব:'}{' '}
                    {verifiedPayload.credentialsMetadata?.encryptedVaultBlob
                      ? lang === 'en'
                        ? 'Included'
                        : 'যুক্ত'
                      : lang === 'en'
                      ? 'No'
                      : 'নেই'}
                  </span>
                  <span>
                    {lang === 'en' ? 'Webhooks:' : 'ওয়েবহুক:'}{' '}
                    {verifiedPayload.webhooks
                      ? lang === 'en'
                        ? 'Included'
                        : 'যুক্ত'
                      : lang === 'en'
                      ? 'No'
                      : 'নেই'}
                  </span>
                  <span>
                    {lang === 'en' ? 'Session Cookies:' : 'কুকি:'}{' '}
                    {verifiedPayload.includes?.sessionCookies
                      ? lang === 'en'
                        ? 'Included'
                        : 'যুক্ত'
                      : lang === 'en'
                      ? 'Excluded'
                      : 'বাদ'}
                  </span>
                </div>

                {onRestoreBackup && (
                  <div className="mt-3 pt-3 border-t border-emerald-500/25 space-y-2.5">
                    <div className="font-bold text-slate-800 dark:text-slate-100">
                      {lang === 'en'
                        ? 'Restore Selected Sections'
                        : 'নির্বাচিত অংশ রিস্টোর করুন'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-700 dark:text-slate-200">
                      {Array.isArray(verifiedPayload.profiles) &&
                        verifiedPayload.profiles.length > 0 && (
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={restoreProfiles}
                              onChange={(e) => {
                                setRestoreProfiles(e.target.checked);
                                setConfirmingRestore(false);
                              }}
                              className="accent-emerald-500"
                            />
                            <span>
                              {lang === 'en'
                                ? `Profiles (${verifiedPayload.profiles.length})`
                                : `প্রোফাইল (${verifiedPayload.profiles.length}টি)`}
                            </span>
                          </label>
                        )}
                      {verifiedPayload.credentialsMetadata?.encryptedVaultBlob && (
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={restoreVaultBlob}
                            onChange={(e) => {
                              setRestoreVaultBlob(e.target.checked);
                              setConfirmingRestore(false);
                            }}
                            className="accent-emerald-500"
                          />
                          <span>
                            {lang === 'en'
                              ? 'Encrypted Vault Blob'
                              : 'এনক্রিপ্টেড ভল্ট ব্লব'}
                          </span>
                        </label>
                      )}
                      {verifiedPayload.webhooks && (
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={restoreWebhooks}
                            onChange={(e) => {
                              setRestoreWebhooks(e.target.checked);
                              setConfirmingRestore(false);
                            }}
                            className="accent-emerald-500"
                          />
                          <span>
                            {lang === 'en' ? 'Webhooks' : 'ওয়েবহুক'}
                          </span>
                        </label>
                      )}
                      {verifiedPayload.preferences && (
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={restorePreferences}
                            onChange={(e) => {
                              setRestorePreferences(e.target.checked);
                              setConfirmingRestore(false);
                            }}
                            className="accent-emerald-500"
                          />
                          <span>
                            {lang === 'en' ? 'Preferences' : 'অ্যাপ সেটিংস'}
                          </span>
                        </label>
                      )}
                    </div>

                    {restoreProfiles &&
                      Array.isArray(verifiedPayload.profiles) &&
                      verifiedPayload.profiles.length > 0 && (
                        <label className="inline-flex items-center gap-2 text-[11px] text-amber-800 dark:text-amber-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={replaceExistingProfiles}
                            onChange={(e) => {
                              setReplaceExistingProfiles(e.target.checked);
                              setConfirmingRestore(false);
                            }}
                            className="accent-amber-500"
                          />
                          <span>
                            {lang === 'en'
                              ? 'Replace all current profiles (unchecked = safe merge)'
                              : 'বর্তমান সব প্রোফাইল প্রতিস্থাপন করুন (আনচেক থাকলে মার্জ হবে)'}
                          </span>
                        </label>
                      )}

                    {restoreSuccess ? (
                      <div className="rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-3 py-2 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{restoreSuccess}</span>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {!confirmingRestore ? (
                          <button
                            type="button"
                            disabled={
                              !(
                                (restoreProfiles && Boolean(verifiedPayload.profiles?.length)) ||
                                (restoreVaultBlob && Boolean(verifiedPayload.credentialsMetadata?.encryptedVaultBlob)) ||
                                (restoreWebhooks && Boolean(verifiedPayload.webhooks)) ||
                                (restorePreferences && Boolean(verifiedPayload.preferences))
                              )
                            }
                            onClick={() => setConfirmingRestore(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-45 disabled:cursor-not-allowed px-3 py-1.5 text-[11px] font-bold text-white dark:text-slate-950 cursor-pointer"
                          >
                            <Upload className="h-3 w-3" />
                            <span>
                              {lang === 'en' ? 'Restore Selected' : 'নির্বাচিত অংশ রিস্টোর'}
                            </span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onRestoreBackup(verifiedPayload, {
                                  restoreProfiles:
                                    restoreProfiles && Boolean(verifiedPayload.profiles?.length),
                                  replaceExistingProfiles,
                                  restoreVaultBlob:
                                    restoreVaultBlob &&
                                    Boolean(verifiedPayload.credentialsMetadata?.encryptedVaultBlob),
                                  restoreWebhooks:
                                    restoreWebhooks && Boolean(verifiedPayload.webhooks),
                                  restorePreferences:
                                    restorePreferences && Boolean(verifiedPayload.preferences),
                                });
                                setConfirmingRestore(false);
                                setRestoreSuccess(
                                  lang === 'en'
                                    ? 'Backup restored successfully!'
                                    : 'ব্যাকআপ সফলভাবে রিস্টোর হয়েছে!'
                                );
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                            >
                              <ShieldCheck className="h-3 w-3" />
                              <span>
                                {lang === 'en' ? 'Confirm Restore Now' : 'এখনই রিস্টোর নিশ্চিত করুন'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmingRestore(false)}
                              className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              {lang === 'en' ? 'Cancel' : 'বাতিল'}
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {lang === 'en' ? 'Close' : 'বন্ধ করুন'}
              </button>
              <button
                type="submit"
                disabled={!verifyFile || !verifyPassphrase || isVerifying}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 dark:bg-cyan-500 dark:hover:bg-cyan-400 disabled:opacity-45 disabled:cursor-not-allowed px-4 py-2 text-xs font-semibold text-white dark:text-slate-950 cursor-pointer"
              >
                {isVerifying ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
                <span>{lang === 'en' ? 'Decrypt & Verify' : 'যাচাই করুন'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
