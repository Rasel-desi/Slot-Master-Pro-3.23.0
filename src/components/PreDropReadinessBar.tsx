import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cookie,
  KeyRound,
  Pencil,
  Play,
  ShieldCheck,
} from 'lucide-react';
import {useMemo} from 'react';
import type {Language, ProfileSettings, VaultCredential} from '../types';
import {analyzeProfileCookies} from '../utils/cookieHealth';

export interface ProfileReadinessItem {
  profile: ProfileSettings;
  missingCritical: {key: string; en: string; bn: string}[];
  warnings: {key: string; en: string; bn: string}[];
  cookieStatus: 'missing' | 'fresh' | 'expiring_soon' | 'expired';
  cookieLabel: string;
  isFullyReady: boolean;
}

export function evaluateProfilesReadiness(
  profiles: ProfileSettings[],
  selectedProfileIds: string[],
  vaultCredentials: VaultCredential[],
  vaultUnlocked: boolean,
  lang: Language,
  nowMs: number
): {
  items: ProfileReadinessItem[];
  readyCount: number;
  criticalIssueCount: number;
  cookieWarningCount: number;
} {
  const realSelected = profiles.filter(
    (p) => !p.isDemo && selectedProfileIds.includes(p.id)
  );
  const targets =
    realSelected.length > 0 ? realSelected : profiles.filter((p) => !p.isDemo);

  const items: ProfileReadinessItem[] = targets.map((p) => {
    const missingCritical: {key: string; en: string; bn: string}[] = [];
    const warnings: {key: string; en: string; bn: string}[] = [];

    const hasMainPdf = Boolean(p.webfiles?.[0]?.fileName || p.webfiles?.[0]?.fileId);
    if (!hasMainPdf) {
      missingCritical.push({key: 'pdf', en: 'Main PDF', bn: 'মেইন PDF নেই'});
    }
    if (!p.phone?.trim()) {
      missingCritical.push({key: 'phone', en: 'Mobile', bn: 'মোবাইল নেই'});
    }
    if (!p.portalPassword?.trim()) {
      missingCritical.push({key: 'password', en: 'Password', bn: 'পাসওয়ার্ড নেই'});
    }
    if (!p.preferredDates || p.preferredDates.length === 0) {
      missingCritical.push({key: 'dates', en: 'Preferred Dates', bn: 'তারিখ নেই'});
    }

    // Payment Vault PIN check
    const hasLinkedPin = Boolean(
      p.vaultCredentialId && vaultCredentials.some((c) => c.id === p.vaultCredentialId)
    );
    if (!vaultUnlocked) {
      warnings.push({key: 'vault', en: 'Vault locked', bn: 'ভল্ট লক'});
    } else if (!hasLinkedPin) {
      warnings.push({key: 'pin', en: 'No Vault PIN linked', bn: 'ভল্ট পিন লিংক নেই'});
    }

    // Session Cookie freshness check
    const cookieHealth = analyzeProfileCookies(p, nowMs);
    if (cookieHealth.status === 'expired') {
      warnings.push({key: 'cookie', en: 'Cookie expired', bn: 'কুকি এক্সপায়ার'});
    } else if (cookieHealth.status === 'expiring_soon') {
      warnings.push({key: 'cookie', en: cookieHealth.labelEn, bn: cookieHealth.labelBn});
    } else if (cookieHealth.status === 'missing') {
      warnings.push({key: 'cookie', en: 'No session cookie', bn: 'সেশন কুকি নেই'});
    }

    return {
      profile: p,
      missingCritical,
      warnings,
      cookieStatus: cookieHealth.status,
      cookieLabel: lang === 'en' ? cookieHealth.labelEn : cookieHealth.labelBn,
      isFullyReady: missingCritical.length === 0,
    };
  });

  return {
    items,
    readyCount: items.filter((i) => i.isFullyReady).length,
    criticalIssueCount: items.filter((i) => i.missingCritical.length > 0).length,
    cookieWarningCount: items.filter(
      (i) => i.cookieStatus === 'expired' || i.cookieStatus === 'expiring_soon'
    ).length,
  };
}

interface PreDropReadinessBarProps {
  lang: Language;
  profiles: ProfileSettings[];
  selectedProfileIds: string[];
  vaultCredentials: VaultCredential[];
  vaultUnlocked: boolean;
  nowMs: number;
  expanded: boolean;
  triggeredBeforeStart: boolean;
  onToggleExpanded: () => void;
  onStartAnyway: () => void;
  onDismissPreStart: () => void;
  onEditProfile: (profileId: string) => void;
  onOpenVault: () => void;
  onOpenCookiesSettings: (profileId: string) => void;
}

export function PreDropReadinessBar({
  lang,
  profiles,
  selectedProfileIds,
  vaultCredentials,
  vaultUnlocked,
  nowMs,
  expanded,
  triggeredBeforeStart,
  onToggleExpanded,
  onStartAnyway,
  onDismissPreStart,
  onEditProfile,
  onOpenVault,
  onOpenCookiesSettings,
}: PreDropReadinessBarProps) {
  const report = useMemo(
    () =>
      evaluateProfilesReadiness(
        profiles,
        selectedProfileIds,
        vaultCredentials,
        vaultUnlocked,
        lang,
        nowMs
      ),
    [profiles, selectedProfileIds, vaultCredentials, vaultUnlocked, lang, nowMs]
  );

  if (report.items.length === 0) return null;

  const allCriticalOk = report.criticalIssueCount === 0;
  const hasCookieAlert = report.cookieWarningCount > 0;

  return (
    <div
      className={`rounded-lg border px-3 py-2.5 space-y-2.5 transition-colors ${
        triggeredBeforeStart && !allCriticalOk
          ? 'border-amber-500/60 bg-amber-500/12'
          : !allCriticalOk
          ? 'border-amber-500/35 bg-amber-50/60 dark:bg-amber-950/20'
          : hasCookieAlert
          ? 'border-cyan-500/35 bg-cyan-50/50 dark:bg-cyan-950/20'
          : 'border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/15'
      }`}
    >
      {/* Compact Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {allCriticalOk ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
          )}
          <span className="font-bold text-slate-900 dark:text-slate-100">
            {lang === 'en' ? 'Pre-Drop Readiness' : 'স্লট পূর্ববর্তী প্রস্তুতি যাচাই'}
          </span>
          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
            · {report.readyCount}/{report.items.length}{' '}
            {lang === 'en' ? 'ready' : 'প্রস্তুত'}
          </span>
          {report.criticalIssueCount > 0 && (
            <span className="font-semibold text-amber-800 dark:text-amber-300">
              ·{' '}
              {lang === 'en'
                ? `${report.criticalIssueCount} missing required details`
                : `${report.criticalIssueCount}টি প্রোফাইলে জরুরি তথ্য বাকি`}
            </span>
          )}
          {report.cookieWarningCount > 0 && (
            <span className="font-semibold text-rose-700 dark:text-rose-300">
              ·{' '}
              {lang === 'en'
                ? `${report.cookieWarningCount} cookie expiring/expired`
                : `${report.cookieWarningCount}টি সেশন কুকি এক্সপায়ার`}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {triggeredBeforeStart && !allCriticalOk && (
            <>
              <button
                type="button"
                onClick={onStartAnyway}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 px-3 py-1 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
              >
                <Play className="h-3 w-3 fill-current" />
                <span>{lang === 'en' ? 'Start Anyway' : 'তবুও স্টার্ট করুন'}</span>
              </button>
              <button
                type="button"
                onClick={onDismissPreStart}
                className="rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                {lang === 'en' ? 'Cancel' : 'বাতিল'}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onToggleExpanded}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300/90 dark:border-slate-700 bg-white/80 dark:bg-[#0D1624] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Hide Check' : 'লুকান'}</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Inspect Profiles' : 'বিস্তারিত দেখুন'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Expandable Per-Profile Checklist */}
      {expanded && (
        <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1422] overflow-hidden">
          {report.items.map((item) => (
            <div
              key={item.profile.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                <span className="font-bold text-slate-900 dark:text-slate-100 truncate max-w-[170px]">
                  {item.profile.label}
                </span>

                {item.missingCritical.length === 0 ? (
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    {lang === 'en' ? 'All required fields set' : 'সব জরুরি তথ্য প্রস্তুত'}
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                    {lang === 'en' ? 'Missing: ' : 'বাকি: '}
                    {item.missingCritical.map((m) => (lang === 'en' ? m.en : m.bn)).join(' · ')}
                  </span>
                )}

                <span className="text-[11px] text-slate-400" aria-hidden="true">
                  /
                </span>

                <span
                  className={`text-[11px] font-mono tabular-nums ${
                    item.cookieStatus === 'fresh'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : item.cookieStatus === 'expiring_soon'
                      ? 'text-amber-700 dark:text-amber-300 font-semibold'
                      : item.cookieStatus === 'expired'
                      ? 'text-rose-700 dark:text-rose-300 font-semibold'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {lang === 'en' ? 'Cookie: ' : 'কুকি: '}
                  {item.cookieLabel}
                </span>

                {!vaultUnlocked ? (
                  <span className="text-[11px] text-amber-700 dark:text-amber-300">
                    · {lang === 'en' ? 'Vault locked' : 'ভল্ট লক'}
                  </span>
                ) : !item.profile.vaultCredentialId ? (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    · {lang === 'en' ? 'No PIN linked' : 'পিন লিংক নেই'}
                  </span>
                ) : (
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    · {lang === 'en' ? 'PIN ready' : 'পিন প্রস্তুত'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {item.missingCritical.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onEditProfile(item.profile.id)}
                    className="inline-flex items-center gap-1 rounded border border-amber-500/45 bg-amber-500/12 px-2 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>{lang === 'en' ? 'Fix' : 'ঠিক করুন'}</span>
                  </button>
                )}

                {(item.cookieStatus === 'missing' ||
                  item.cookieStatus === 'expired' ||
                  item.cookieStatus === 'expiring_soon') && (
                  <button
                    type="button"
                    onClick={() => onOpenCookiesSettings(item.profile.id)}
                    className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/10 px-2 py-1 text-[11px] font-semibold text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
                  >
                    <Cookie className="h-3 w-3" />
                    <span>{lang === 'en' ? 'Cookies' : 'কুকি'}</span>
                  </button>
                )}

                {(!vaultUnlocked || !item.profile.vaultCredentialId) && (
                  <button
                    type="button"
                    onClick={onOpenVault}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {vaultUnlocked ? (
                      <KeyRound className="h-3 w-3" />
                    ) : (
                      <ShieldCheck className="h-3 w-3" />
                    )}
                    <span>{lang === 'en' ? 'Vault' : 'ভল্ট'}</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
