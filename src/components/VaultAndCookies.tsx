import {Check, Copy, Eye, EyeOff, KeyRound, Lock, Plus, Trash2, Unlock, Cookie} from 'lucide-react';
import {useEffect, useState} from 'react';
import {COPY} from '../data/i18n';
import {PAYMENT_PROVIDERS} from '../data/ivacCatalog';
import type {Language, PaymentProvider, ProfileSettings, VaultCredential} from '../types';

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
  onSaveCredential: (cred: Omit<VaultCredential, 'id' | 'updatedAt'>) => Promise<void>;
  onDeleteCredential: (id: string) => Promise<void>;
  onUpdateProfile: (profile: ProfileSettings) => void;
  onLog: (level: 'info' | 'success' | 'warn' | 'error' | 'payment', en: string, bn: string) => void;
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
  onSaveCredential,
  onDeleteCredential,
  onUpdateProfile,
  onLog,
}: VaultAndCookiesProps) {
  const t = COPY[lang];
  const [passphrase, setPassphrase] = useState('');
  const [provider, setProvider] = useState<PaymentProvider>('bkash');
  const [label, setLabel] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [secretPin, setSecretPin] = useState('');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [cookieDraft, setCookieDraft] = useState(activeProfile.cookieString);
  const [cookieStatus, setCookieStatus] = useState<{ok: boolean; text: string} | null>(null);
  const [copiedCookies, setCopiedCookies] = useState(false);

  useEffect(() => {
    setCookieDraft(activeProfile.cookieString);
    setCookieStatus(null);
  }, [activeProfile.id, activeProfile.cookieString]);

  const handleVaultSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passphrase || passphrase.length < 4) return;
    const ok = vaultInitialized
      ? await onUnlockVault(passphrase)
      : await onCreateVault(passphrase);
    if (ok) setPassphrase('');
  };

  const handleAddCred = async (e: React.FormEvent) => {
    e.preventDefault();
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

  const validateAndSaveCookies = () => {
    const trimmed = cookieDraft.trim();
    if (!trimmed) {
      setCookieStatus({
        ok: false,
        text: lang === 'en' ? 'Cookie input is empty.' : 'কুকি বক্স খালি আছে।',
      });
      return;
    }

    let detectedFormat: 'json' | 'header' | 'netscape' = 'header';
    let count = 0;

    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        detectedFormat = 'json';
        count = Array.isArray(parsed) ? parsed.length : Object.keys(parsed).length;
      } catch {
        setCookieStatus({
          ok: false,
          text: lang === 'en' ? 'Invalid JSON cookie format.' : 'অবৈধ JSON কুকি ফরম্যাট।',
        });
        return;
      }
    } else if (trimmed.includes('\t')) {
      detectedFormat = 'netscape';
      count = trimmed.split('\n').filter((l) => l.trim() && !l.startsWith('#')).length;
    } else {
      detectedFormat = 'header';
      count = trimmed.split(';').filter((p) => p.includes('=')).length;
    }

    if (count === 0) {
      setCookieStatus({
        ok: false,
        text: lang === 'en' ? 'No valid cookie entries detected.' : 'কোনো বৈধ কুকি পাওয়া যায়নি।',
      });
      return;
    }

    onUpdateProfile({
      ...activeProfile,
      cookieString: trimmed,
      cookieFormat: detectedFormat,
      cookieUpdatedAt: new Date().toISOString(),
    });
    const msg =
      lang === 'en'
        ? `Saved ${count} session cookie(s) (${detectedFormat.toUpperCase()}).`
        : `${count} টি সেশন কুকি (${detectedFormat.toUpperCase()}) সংরক্ষিত হয়েছে।`;
    setCookieStatus({ok: true, text: msg});
    onLog('success', msg, msg);
  };

  const handleCopyCookies = async () => {
    const data = activeProfile.cookieString || cookieDraft;
    if (!data.trim()) {
      setCookieStatus({
        ok: false,
        text: lang === 'en' ? 'Nothing to copy yet.' : 'কপি করার মতো কোনো কুকি নেই।',
      });
      return;
    }
    try {
      await navigator.clipboard.writeText(data);
      setCopiedCookies(true);
      setTimeout(() => setCopiedCookies(false), 1800);
      onLog(
        'info',
        `Session cookies copied to clipboard for ${activeProfile.label}.`,
        `${activeProfile.label} এর সেশন কুকি ক্লিপবোর্ডে কপি হয়েছে।`
      );
    } catch {
      setCookieStatus({
        ok: false,
        text:
          lang === 'en'
            ? 'Clipboard blocked by browser. Select and copy manually.'
            : 'ব্রাউজার ক্লিপবোর্ড ব্লক করেছে। ম্যানুয়ালি সিলেক্ট করে কপি করুন।',
      });
    }
  };

  const maskValue = (val: string) =>
    val.length <= 4 ? '••••' : `${'•'.repeat(Math.max(4, val.length - 4))}${val.slice(-4)}`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      {/* Left: Encrypted Mobile Banking Vault */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 md:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-emerald-500" />
              <span>{t.vaultTitle}</span>
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t.vaultSubtitle}
            </p>
          </div>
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
          </form>
        ) : (
          <div className="space-y-5">
            {/* Add Credential Form */}
            <form onSubmit={handleAddCred} className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E17] p-4">
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as PaymentProvider)}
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
                placeholder={lang === 'en' ? 'Label (e.g. Personal bKash)' : 'নাম (যেমন: পার্সোনাল বিকাশ)'}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder={lang === 'en' ? 'Mobile / Card Number' : 'মোবাইল / কার্ড নম্বর'}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                required
              />
              <input
                type="password"
                value={secretPin}
                onChange={(e) => setSecretPin(e.target.value)}
                placeholder={lang === 'en' ? 'Payment PIN / Password' : 'পেমেন্ট পিন / পাসওয়ার্ড'}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                required
              />
              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-4 py-2 text-xs font-semibold text-white dark:text-slate-950 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Save Encrypted Credential' : 'এনক্রিপ্টেড পিন সেভ করুন'}</span>
              </button>
            </form>

            {/* Saved List */}
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
              {vaultCredentials.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? 'No saved payment accounts yet. Add bKash, Nagad, Rocket, or Card above.'
                    : 'এখনো কোনো পেমেন্ট অ্যাকাউন্ট সেভ করা হয়নি। উপরে বিকাশ, নগদ বা রকেট যোগ করুন।'}
                </p>
              ) : (
                vaultCredentials.map((cred) => {
                  const revealed = Boolean(revealedIds[cred.id]);
                  const linked = activeProfile.vaultCredentialId === cred.id;
                  const meta = PAYMENT_PROVIDERS.find((p) => p.id === cred.provider);
                  return (
                    <div key={cred.id} className="py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {cred.label}
                          <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                            · {lang === 'en' ? meta?.nameEn : meta?.nameBn}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {revealed ? cred.accountNumber : maskValue(cred.accountNumber)} · PIN:{' '}
                          {revealed ? cred.secretPin : '••••'}
                        </div>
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
                          onClick={() =>
                            setRevealedIds((prev) => ({...prev, [cred.id]: !prev[cred.id]}))
                          }
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                          title={revealed ? 'Hide' : 'Show'}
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

      {/* Right: Multi-Browser Session Cookie Copy & Paste */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 md:p-6 space-y-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Cookie className="h-5 w-5 text-cyan-500" />
            <span>{t.cookieTitle}</span>
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t.cookieSubtitle}
          </p>
        </div>

        <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-2">
          <span>
            {t.profile}: <strong className="text-slate-900 dark:text-slate-100">{activeProfile.label}</strong>
          </span>
          <span>·</span>
          <span>
            {lang === 'en' ? 'Format' : 'ফরম্যাট'}: <span className="font-mono uppercase">{activeProfile.cookieFormat}</span>
          </span>
          {activeProfile.cookieUpdatedAt && (
            <>
              <span>·</span>
              <span className="tabular-nums">
                {new Date(activeProfile.cookieUpdatedAt).toLocaleTimeString()}
              </span>
            </>
          )}
        </div>

        <textarea
          rows={11}
          value={cookieDraft}
          onChange={(e) => setCookieDraft(e.target.value)}
          placeholder={
            lang === 'en'
              ? 'Paste session cookies in JSON array, Cookie header (a=1; b=2), or Netscape tab-separated format...'
              : 'JSON, Cookie হেডার (a=1; b=2), অথবা Netscape ফরম্যাটে সেশন কুকি এখানে পেস্ট করুন...'
          }
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] p-3.5 text-xs font-mono leading-relaxed text-slate-900 dark:text-slate-100 focus:border-cyan-500 focus:outline-none"
        />

        {cookieStatus && (
          <p
            className={`text-xs font-medium ${
              cookieStatus.ok
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {cookieStatus.text}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={validateAndSaveCookies}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 dark:bg-cyan-500 dark:hover:bg-cyan-400 px-4 py-2 text-xs font-semibold text-white dark:text-slate-950 transition-colors cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{t.pasteApply}</span>
          </button>
          <button
            type="button"
            onClick={handleCopyCookies}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {copiedCookies ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedCookies ? (lang === 'en' ? 'Copied' : 'কপি হয়েছে') : t.copyCookies}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const sample = JSON.stringify(
                [
                  {name: 'SESSION_ID', value: 'demo-session-token-example', domain: '.ivacbd.com'},
                  {name: 'XSRF_TOKEN', value: 'demo-xsrf-placeholder', domain: '.ivacbd.com'},
                ],
                null,
                2
              );
              setCookieDraft(sample);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            {lang === 'en' ? 'Load Sample JSON' : 'নমুনা JSON'}
          </button>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-2 border-t border-slate-200 dark:border-slate-800">
          {lang === 'en'
            ? 'Security tip: Never share live session cookies publicly or inside screenshots. Cookies stay locally in this browser profile.'
            : 'নিরাপত্তা পরামর্শ: আপনার লাইভ সেশন কুকি কখনো কারো সাথে শেয়ার করবেন না। কুকি শুধু এই ব্রাউজারেই সংরক্ষিত থাকে।'}
        </p>
      </section>
    </div>
  );
}
