import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cookie,
  DatabaseBackup,
  ExternalLink,
  Flame,
  KeyRound,
  Pencil,
  Play,
  RefreshCw,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import type {Language, ProfileSettings, ScheduleConfig, VaultCredential} from '../types';
import {analyzeProfileCookies} from '../utils/cookieHealth';
import {normalizeDateToIso} from '../utils/pdfExtractor';
import {buildPreDropChecklist, evaluatePreDropWindow} from '../utils/preDropWarmup';
import {evaluateStrictPreUploadIdentity} from '../utils/runnerSafeguards';

export interface ProfileReadinessItem {
  profile: ProfileSettings;
  missingCritical: {key: string; en: string; bn: string}[];
  warnings: {key: string; en: string; bn: string}[];
  cookieStatus: 'missing' | 'fresh' | 'expiring_soon' | 'expired';
  cookieLabel: string;
  pdfAgeStatus: 'none' | 'ok' | 'aging' | 'expired';
  oldestPdfAgeDays: number | null;
  isFullyReady: boolean;
}

export function getPdfSlotAgeDays(
  uploadedAt: string | null | undefined,
  extractedAt: string | null | undefined,
  nowMs: number
): number | null {
  const raw = uploadedAt || extractedAt;
  if (!raw) return null;
  const ts = Date.parse(raw);
  if (Number.isNaN(ts) || ts <= 0) return null;
  return Math.max(0, Math.floor((nowMs - ts) / (24 * 60 * 60 * 1000)));
}

export interface DuplicateIdentifierConflict {
  kind: 'passport' | 'bgdr';
  value: string;
  otherProfileId: string;
  otherProfileLabel: string;
}

export function findDuplicateProfileIdentifiers(
  profiles: ProfileSettings[]
): Record<string, DuplicateIdentifierConflict[]> {
  const real = profiles.filter((p) => !p.isDemo);
  const bgdrOwners = new Map<string, {id: string; label: string}[]>();
  const passportOwners = new Map<string, {id: string; label: string}[]>();

  const register = (
    map: Map<string, {id: string; label: string}[]>,
    rawVal: string | null | undefined,
    p: ProfileSettings
  ) => {
    const norm = String(rawVal || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (norm.length < 5) return;
    const list = map.get(norm) || [];
    if (!list.some((item) => item.id === p.id)) {
      list.push({id: p.id, label: p.label});
      map.set(norm, list);
    }
  };

  for (const p of real) {
    register(bgdrOwners, p.extractedApplicant?.bgdrNo, p);
    register(passportOwners, p.extractedApplicant?.passportNo, p);
    for (const slot of p.webfiles || []) {
      register(bgdrOwners, slot.extractedApplicant?.bgdrNo, p);
      register(passportOwners, slot.extractedApplicant?.passportNo, p);
    }
  }

  const conflicts: Record<string, DuplicateIdentifierConflict[]> = {};
  const addConflicts = (
    map: Map<string, {id: string; label: string}[]>,
    kind: 'passport' | 'bgdr'
  ) => {
    for (const [val, owners] of map.entries()) {
      if (owners.length < 2) continue;
      for (const owner of owners) {
        const others = owners.filter((o) => o.id !== owner.id);
        for (const other of others) {
          if (!conflicts[owner.id]) conflicts[owner.id] = [];
          conflicts[owner.id].push({
            kind,
            value: val,
            otherProfileId: other.id,
            otherProfileLabel: other.label,
          });
        }
      }
    }
  };

  addConflicts(bgdrOwners, 'bgdr');
  addConflicts(passportOwners, 'passport');
  return conflicts;
}

export interface ProfileIdentityMismatch {
  field: 'dob' | 'passport';
  profileValue: string;
  pdfValue: string;
  reasonEn: string;
  reasonBn: string;
  canAutoSyncFromPdf: boolean;
}

export function findProfileIdentityMismatches(
  profile: ProfileSettings
): ProfileIdentityMismatch[] {
  return evaluateStrictPreUploadIdentity(profile).blockers;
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
  pdfAgeAlertCount: number;
  duplicateCount: number;
  mismatchCount: number;
} {
  const realSelected = profiles.filter(
    (p) => !p.isDemo && selectedProfileIds.includes(p.id)
  );
  const targets =
    realSelected.length > 0 ? realSelected : profiles.filter((p) => !p.isDemo);
  const duplicateMap = findDuplicateProfileIdentifiers(profiles);

  const items: ProfileReadinessItem[] = targets.map((p) => {
    const missingCritical: {key: string; en: string; bn: string}[] = [];
    const warnings: {key: string; en: string; bn: string}[] = [];

    const uploadedSlots = (p.webfiles || []).filter((w) => Boolean(w.fileName || w.fileId));
    const hasMainPdf = Boolean(p.webfiles?.[0]?.fileName || p.webfiles?.[0]?.fileId);
    if (!hasMainPdf) {
      missingCritical.push({key: 'pdf', en: 'Main PDF', bn: 'মেইন PDF নেই'});
    }

    // IVAC 30-day Webfile PDF age rule check (IVAC rejects PDFs older than 30 days)
    let oldestPdfAgeDays: number | null = null;
    let pdfAgeStatus: ProfileReadinessItem['pdfAgeStatus'] = uploadedSlots.length > 0 ? 'ok' : 'none';
    for (const slot of uploadedSlots) {
      const ageDays = getPdfSlotAgeDays(
        slot.uploadedAt,
        slot.extractedApplicant?.extractedAt || p.extractedApplicant?.extractedAt,
        nowMs
      );
      if (ageDays === null) continue;
      if (oldestPdfAgeDays === null || ageDays > oldestPdfAgeDays) {
        oldestPdfAgeDays = ageDays;
      }
      if (ageDays > 30) {
        pdfAgeStatus = 'expired';
        missingCritical.push({
          key: `pdf_age_${slot.slotIndex}`,
          en: `PDF #${slot.slotIndex + 1} is ${ageDays}d old (>30d limit)`,
          bn: `PDF #${slot.slotIndex + 1} ${ageDays} দিন পুরোনো (৩০ দিন পার)`,
        });
      } else if (ageDays >= 25) {
        if (pdfAgeStatus !== 'expired') pdfAgeStatus = 'aging';
        warnings.push({
          key: `pdf_age_${slot.slotIndex}`,
          en: `PDF #${slot.slotIndex + 1} is ${ageDays}d old (30d limit)`,
          bn: `PDF #${slot.slotIndex + 1} ${ageDays} দিন পুরোনো (৩০ দিন সীমা)`,
        });
      }
    }

    // Applicant data completeness validation (BGDR, Passport, Email, Phone, Password, Dates)
    const hasBgdr = Boolean(
      p.extractedApplicant?.bgdrNo?.trim() ||
        p.webfiles?.[0]?.extractedApplicant?.bgdrNo?.trim() ||
        /bgd[a-z0-9]{6,}/i.test(p.portalUserNote || '')
    );
    const hasPassport = Boolean(
      p.extractedApplicant?.passportNo?.trim() ||
        p.webfiles?.[0]?.extractedApplicant?.passportNo?.trim() ||
        /passport/i.test(p.portalUserNote || '')
    );
    if (hasMainPdf && !hasBgdr) {
      warnings.push({key: 'bgdr', en: 'BGDR not detected', bn: 'BGDR পাওয়া যায়নি'});
    }
    if (hasMainPdf && !hasPassport) {
      warnings.push({key: 'passport', en: 'Passport missing', bn: 'পাসপোর্ট নেই'});
    }
    if (!p.email?.trim()) {
      warnings.push({key: 'email', en: 'No email', bn: 'ইমেইল নেই'});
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

    // Duplicate BGDR / Passport Guard across profiles
    const dups = duplicateMap[p.id] || [];
    if (dups.length > 0) {
      const first = dups[0];
      missingCritical.push({
        key: `dup_${first.kind}`,
        en: `Duplicate ${first.kind.toUpperCase()} (${first.value}) with "${first.otherProfileLabel}"`,
        bn: `"${first.otherProfileLabel}"-এর সাথে একই ${
          first.kind === 'passport' ? 'পাসপোর্ট' : 'BGDR'
        } (${first.value})`,
      });
    }

    // Pre-upload Passport & Date-of-Birth Mismatch Blocker
    const identityMismatches = findProfileIdentityMismatches(p);
    for (let idx = 0; idx < identityMismatches.length; idx++) {
      const mm = identityMismatches[idx];
      missingCritical.push({
        key: `mismatch_${mm.field}_${idx}`,
        en: mm.reasonEn,
        bn: mm.reasonBn,
      });
    }

    return {
      profile: p,
      missingCritical,
      warnings,
      cookieStatus: cookieHealth.status,
      cookieLabel: lang === 'en' ? cookieHealth.labelEn : cookieHealth.labelBn,
      pdfAgeStatus,
      oldestPdfAgeDays,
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
    pdfAgeAlertCount: items.filter(
      (i) => i.pdfAgeStatus === 'expired' || i.pdfAgeStatus === 'aging'
    ).length,
    duplicateCount: items.filter((i) => (duplicateMap[i.profile.id] || []).length > 0).length,
    mismatchCount: items.filter((i) => findProfileIdentityMismatches(i.profile).length > 0).length,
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
  schedule?: ScheduleConfig;
  phoneOnline?: boolean;
  audioEnabled?: boolean;
  onWarmUpTabs?: () => void;
  onToggleAudioMute?: () => void;
  onToggleExpanded: () => void;
  onStartAnyway: () => void;
  onDismissPreStart: () => void;
  onEditProfile: (profileId: string) => void;
  onOpenVault: () => void;
  onOpenCookiesSettings: (profileId: string) => void;
  onOpenBackup?: () => void;
  onCheckAllSessions?: () => void;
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
  schedule,
  phoneOnline = false,
  audioEnabled = true,
  onWarmUpTabs,
  onToggleAudioMute,
  onToggleExpanded,
  onStartAnyway,
  onDismissPreStart,
  onEditProfile,
  onOpenVault,
  onOpenCookiesSettings,
  onOpenBackup,
  onCheckAllSessions,
}: PreDropReadinessBarProps) {
  const [lastBackupMs, setLastBackupMs] = useState<number>(() => {
    try {
      return Number(window.localStorage.getItem('smp_last_backup_at_v1') || 0);
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    const syncBackupTs = () => {
      try {
        setLastBackupMs(Number(window.localStorage.getItem('smp_last_backup_at_v1') || 0));
      } catch {
        // ignore storage errors
      }
    };
    window.addEventListener('smp:backup-saved', syncBackupTs);
    window.addEventListener('storage', syncBackupTs);
    return () => {
      window.removeEventListener('smp:backup-saved', syncBackupTs);
      window.removeEventListener('storage', syncBackupTs);
    };
  }, []);

  const backupAgeHours = lastBackupMs > 0 ? Math.max(0, (nowMs - lastBackupMs) / (60 * 60 * 1000)) : null;
  const isBackupOverdue = backupAgeHours === null || backupAgeHours >= 24;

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

  const preDropWindow = useMemo(
    () => (schedule ? evaluatePreDropWindow(schedule, new Date(nowMs)) : null),
    [schedule, nowMs]
  );

  const checklist = useMemo(
    () =>
      buildPreDropChecklist({
        readyCount: report.readyCount,
        totalCount: report.items.length,
        criticalIssueCount: report.criticalIssueCount,
        vaultUnlocked,
        cookieWarningCount: report.cookieWarningCount,
        phoneOnline,
        audioEnabled,
      }),
    [
      report.readyCount,
      report.items.length,
      report.criticalIssueCount,
      report.cookieWarningCount,
      vaultUnlocked,
      phoneOnline,
      audioEnabled,
    ]
  );

  if (report.items.length === 0) return null;

  const allCriticalOk = report.criticalIssueCount === 0;
  const hasCookieAlert = report.cookieWarningCount > 0;
  const showWarmupChecklist = Boolean(preDropWindow?.isWithinWarmup || expanded);

  return (
    <div
      className={`rounded-lg border px-3 py-2.5 space-y-2.5 transition-colors ${
        preDropWindow?.phase === 'imminent_60s'
          ? 'border-rose-500/65 bg-rose-500/10'
          : preDropWindow?.phase === 'warmup_10m'
          ? 'border-amber-500/60 bg-amber-500/10'
          : triggeredBeforeStart && !allCriticalOk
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
          {report.pdfAgeAlertCount > 0 && (
            <span className="font-semibold text-rose-700 dark:text-rose-300">
              ·{' '}
              {lang === 'en'
                ? `${report.pdfAgeAlertCount} PDF near/over 30d limit`
                : `${report.pdfAgeAlertCount}টি PDF ৩০ দিন সীমায়`}
            </span>
          )}
          {report.mismatchCount > 0 && (
            <span className="font-semibold text-rose-700 dark:text-rose-300">
              ·{' '}
              {lang === 'en'
                ? `${report.mismatchCount} Passport/DOB mismatch`
                : `${report.mismatchCount}টি পাসপোর্ট/জন্মতারিখ গরমিল`}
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
          {onCheckAllSessions && (
            <button
              type="button"
              onClick={onCheckAllSessions}
              title={
                lang === 'en'
                  ? 'Verify login cookies and live tab status across all profiles'
                  : 'সব প্রোফাইলের লগইন কুকি ও লাইভ ট্যাব স্ট্যাটাস এক ক্লিকে চেক করুন'
              }
              className="inline-flex items-center gap-1 rounded-md border border-cyan-500/45 bg-cyan-500/12 hover:bg-cyan-500/20 px-2.5 py-1 text-[11px] font-bold text-cyan-800 dark:text-cyan-200 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="h-3 w-3 shrink-0" />
              <span>{lang === 'en' ? 'Check Sessions' : 'সেশন চেক'}</span>
            </button>
          )}
          {onOpenBackup && isBackupOverdue && (
            <button
              type="button"
              onClick={onOpenBackup}
              title={
                backupAgeHours === null
                  ? lang === 'en'
                    ? 'No encrypted backup saved yet — click to back up before drop'
                    : 'এখনো কোনো ব্যাকআপ নেওয়া হয়নি — ড্রপের আগে ব্যাকআপ নিন'
                  : lang === 'en'
                  ? `Last backup was ${Math.floor(backupAgeHours)}h ago`
                  : `সর্বশেষ ব্যাকআপ ${Math.floor(backupAgeHours)} ঘন্টা আগে`
              }
              className="inline-flex items-center gap-1 rounded-md border border-indigo-500/45 bg-indigo-500/12 hover:bg-indigo-500/20 px-2.5 py-1 text-[11px] font-bold text-indigo-800 dark:text-indigo-200 cursor-pointer whitespace-nowrap"
            >
              <DatabaseBackup className="h-3 w-3 shrink-0" />
              <span>{lang === 'en' ? 'Backup Due' : 'ব্যাকআপ নিন'}</span>
            </button>
          )}
          {!allCriticalOk || hasCookieAlert || !vaultUnlocked ? (
            <button
              type="button"
              onClick={() => {
                const firstCritical = report.items.find((i) => i.missingCritical.length > 0);
                if (firstCritical) {
                  onEditProfile(firstCritical.profile.id);
                  return;
                }
                const firstCookie = report.items.find(
                  (i) => i.cookieStatus === 'expired' || i.cookieStatus === 'expiring_soon'
                );
                if (firstCookie) {
                  onOpenCookiesSettings(firstCookie.profile.id);
                  return;
                }
                if (!vaultUnlocked) {
                  onOpenVault();
                }
              }}
              className="inline-flex items-center gap-1 rounded-md border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 px-2.5 py-1 text-[11px] font-bold text-amber-900 dark:text-amber-200 cursor-pointer whitespace-nowrap"
            >
              <Pencil className="h-3 w-3 shrink-0" />
              <span>{lang === 'en' ? '1-Click Fix' : '১-ক্লিকে ঠিক করুন'}</span>
            </button>
          ) : null}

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

      {/* 10-Min Pre-Drop Auto Checklist & Tab Warm-Up Strip */}
      {showWarmupChecklist && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200/90 dark:border-slate-800 bg-white/85 dark:bg-[#0A1320] px-2.5 py-2">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            {preDropWindow?.isWithinWarmup && (
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-700 dark:text-amber-300 font-mono tabular-nums">
                <Flame className="h-3.5 w-3.5 animate-pulse shrink-0" />
                <span>
                  {lang === 'en'
                    ? `Drop in ${preDropWindow.countdownLabel}`
                    : `ড্রপ বাকি ${preDropWindow.countdownLabel}`}
                </span>
              </span>
            )}
            {checklist.map((c) => (
              <span
                key={c.id}
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                  c.status === 'pass'
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : c.status === 'fail'
                    ? 'border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                }`}
              >
                <span>{c.status === 'pass' ? '✓' : '!'}</span>
                <span>{lang === 'en' ? c.labelEn : c.labelBn}</span>
                <span className="font-mono opacity-80">
                  ({lang === 'en' ? c.detailEn : c.detailBn})
                </span>
              </span>
            ))}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {!audioEnabled && onToggleAudioMute && (
              <button
                type="button"
                onClick={onToggleAudioMute}
                className="inline-flex items-center gap-1 rounded border border-amber-500/45 bg-amber-500/15 hover:bg-amber-500/25 px-2 py-1 text-[10px] font-bold text-amber-800 dark:text-amber-200 cursor-pointer whitespace-nowrap"
              >
                <VolumeX className="h-3 w-3" />
                <span>{lang === 'en' ? 'Unmute' : 'সাউন্ড চালু'}</span>
              </button>
            )}
            {audioEnabled && (
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                <Volume2 className="h-3 w-3" />
              </span>
            )}
            {onWarmUpTabs && (
              <button
                type="button"
                onClick={onWarmUpTabs}
                className="inline-flex items-center gap-1 rounded bg-amber-500 hover:bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="h-3 w-3 shrink-0" />
                <span>{lang === 'en' ? 'Warm-Up Tabs' : 'ট্যাব ওয়ার্ম-আপ'}</span>
              </button>
            )}
          </div>
        </div>
      )}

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

                {item.oldestPdfAgeDays !== null && (
                  <>
                    <span className="text-[11px] text-slate-400" aria-hidden="true">
                      /
                    </span>
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        item.pdfAgeStatus === 'expired'
                          ? 'text-rose-700 dark:text-rose-300 font-bold'
                          : item.pdfAgeStatus === 'aging'
                          ? 'text-amber-700 dark:text-amber-300 font-semibold'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {lang === 'en'
                        ? `PDF Age: ${item.oldestPdfAgeDays}d/30d`
                        : `PDF বয়স: ${item.oldestPdfAgeDays}/৩০ দিন`}
                    </span>
                  </>
                )}

                {item.warnings
                  .filter((w) => w.key === 'bgdr' || w.key === 'passport' || w.key === 'email')
                  .map((w) => (
                    <span key={w.key} className="text-[11px] text-amber-700 dark:text-amber-300">
                      · {lang === 'en' ? w.en : w.bn}
                    </span>
                  ))}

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
