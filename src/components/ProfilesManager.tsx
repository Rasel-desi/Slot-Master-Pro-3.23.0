import {Copy, Download, FileText, Plus, RefreshCw, Share2, Trash2, UploadCloud, CheckCircle2, AlertCircle, CalendarDays} from 'lucide-react';
import {COPY} from '../data/i18n';
import {DEFAULT_AVAILABLE_DATES, IVAC_MISSIONS, PAYMENT_PROVIDERS, VISA_CATEGORIES} from '../data/ivacCatalog';
import type {Language, PaymentProvider, ProfileSettings, VaultCredential} from '../types';
import {formatBytes, savePdfFile, getPdfFile, deletePdfFile} from '../utils/pdfStore';
import {extractApplicantFromPdf, matchProfileFieldsFromApplicant} from '../utils/pdfExtractor';
import {ApplicantDetailsCard} from './ApplicantDetailsCard';
import {useEffect, useRef, useState} from 'react';
import type {ApplicantPdfDetails} from '../types';

interface ProfilesManagerProps {
  lang: Language;
  profiles: ProfileSettings[];
  activeProfile: ProfileSettings;
  vaultCredentials: VaultCredential[];
  onSelectProfile: (id: string) => void;
  onAddProfile: () => void;
  onDuplicateProfile: (id: string) => void;
  onDeleteProfile: (id: string) => void;
  onUpdateProfile: (profile: ProfileSettings) => void;
  onRunPdfUploadQueue: (profileId: string, onlyFailed?: boolean) => void;
  onDownloadSlip: (profile: ProfileSettings) => void;
  onShareSlip: (profile: ProfileSettings) => void;
  onLog: (level: 'info' | 'success' | 'warn' | 'error' | 'upload', en: string, bn: string) => void;
}

export function ProfilesManager({
  lang,
  profiles,
  activeProfile,
  vaultCredentials,
  onSelectProfile,
  onAddProfile,
  onDuplicateProfile,
  onDeleteProfile,
  onUpdateProfile,
  onRunPdfUploadQueue,
  onDownloadSlip,
  onShareSlip,
  onLog,
}: ProfilesManagerProps) {
  const t = COPY[lang];
  const [newDateInput, setNewDateInput] = useState('');
  const [extractingByProfile, setExtractingByProfile] = useState<Record<string, boolean>>({});
  const [extractErrorByProfile, setExtractErrorByProfile] = useState<Record<string, string | null>>({});
  const activeProfileRef = useRef(activeProfile);
  useEffect(() => {
    activeProfileRef.current = activeProfile;
  }, [activeProfile]);

  const selectedMission =
    IVAC_MISSIONS.find((m) => m.id === activeProfile.missionId) || IVAC_MISSIONS[0];

  const handleField = <K extends keyof ProfileSettings>(key: K, value: ProfileSettings[K]) => {
    onUpdateProfile({...activeProfile, [key]: value});
  };

  const handleMissionChange = (missionId: string) => {
    const mission = IVAC_MISSIONS.find((m) => m.id === missionId) || IVAC_MISSIONS[0];
    onUpdateProfile({
      ...activeProfile,
      missionId,
      centerId: mission.centers[0]?.id || '',
    });
    onLog(
      'info',
      `Mission set to ${mission.nameEn} (${mission.centers[0]?.nameEn}).`,
      `মিশন সেট করা হয়েছে: ${mission.nameBn} (${mission.centers[0]?.nameBn})।`
    );
  };

  const applyDetailsToProfile = (
    base: ProfileSettings,
    info: ApplicantPdfDetails
  ): {updated: ProfileSettings; summaryEn: string; summaryBn: string} => {
    const matched = matchProfileFieldsFromApplicant(info);
    const updated: ProfileSettings = {
      ...base,
      applicantName: info.fullName || base.applicantName,
      phone: info.mobileNo || base.phone,
      email: info.email || base.email,
      portalUserNote: info.bgdrNo
        ? `BGDR: ${info.bgdrNo}${info.passportNo ? ` | Passport: ${info.passportNo}` : ''}`
        : base.portalUserNote,
      missionId: matched.missionId || base.missionId,
      centerId: matched.centerId || base.centerId,
      visaCategory: matched.visaCategory || base.visaCategory,
      extractedApplicant: info,
    };
    const partsEn: string[] = [];
    const partsBn: string[] = [];
    if (matched.missionLabelEn) {
      partsEn.push(`${matched.missionLabelEn}${matched.centerLabelEn ? ` / ${matched.centerLabelEn}` : ''}`);
      partsBn.push(`${matched.missionLabelBn || matched.missionLabelEn}${matched.centerLabelBn ? ` / ${matched.centerLabelBn}` : ''}`);
    }
    if (matched.visaLabelEn) {
      partsEn.push(matched.visaLabelEn);
      partsBn.push(matched.visaLabelBn || matched.visaLabelEn);
    }
    return {
      updated,
      summaryEn: partsEn.join(' · '),
      summaryBn: partsBn.join(' · '),
    };
  };

  const runExtraction = async (
    targetProfileId: string,
    slotIndex: number,
    fileBlob: Blob,
    fileName: string,
    baseProfileOverride?: ProfileSettings
  ) => {
    setExtractingByProfile((prev) => ({...prev, [targetProfileId]: true}));
    setExtractErrorByProfile((prev) => ({...prev, [targetProfileId]: null}));
    try {
      const details = await extractApplicantFromPdf(fileBlob, fileName, slotIndex);
      const latest =
        baseProfileOverride ||
        (activeProfileRef.current.id === targetProfileId
          ? activeProfileRef.current
          : profiles.find((p) => p.id === targetProfileId));
      if (latest) {
        const {updated, summaryEn, summaryBn} = applyDetailsToProfile(latest, details);
        onUpdateProfile(updated);
        if (activeProfileRef.current.id === targetProfileId) {
          activeProfileRef.current = updated;
        }
        onLog(
          'success',
          `Auto-filled profile from PDF #${slotIndex + 1}${details.bgdrNo ? ` (${details.bgdrNo})` : ''}${summaryEn ? ` · ${summaryEn}` : ''}.`,
          `PDF #${slotIndex + 1} থেকে প্রোফাইল তথ্য ও মিশন স্বয়ংক্রিয়ভাবে পূরণ হয়েছে${details.bgdrNo ? ` (${details.bgdrNo})` : ''}${summaryBn ? ` · ${summaryBn}` : ''}।`
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : lang === 'en'
          ? 'Could not extract applicant details from PDF.'
          : 'PDF থেকে তথ্য বের করা যায়নি।';
      setExtractErrorByProfile((prev) => ({...prev, [targetProfileId]: msg}));
      onLog('warn', `PDF extraction note: ${msg}`, `PDF স্ক্যান তথ্য: ${msg}`);
    } finally {
      setExtractingByProfile((prev) => ({...prev, [targetProfileId]: false}));
    }
  };

  const handlePdfPick = async (slotIndex: number, file: File | null) => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      onLog('error', `Rejected non-PDF file: ${file.name}`, `অবৈধ ফাইল (শুধু PDF গ্রহণযোগ্য): ${file.name}`);
      return;
    }
    const targetProfile = activeProfile;
    const fileId = `pdf-${targetProfile.id}-${slotIndex}-${Date.now()}`;
    try {
      await savePdfFile(fileId, file);
      const updatedSlots = targetProfile.webfiles.map((slot) =>
        slot.slotIndex === slotIndex
          ? {
              ...slot,
              fileId,
              fileName: file.name,
              fileSize: file.size,
              uploadedAt: new Date().toISOString(),
              status: 'queued' as const,
              attempts: 0,
              maxRetries: targetProfile.maxPdfRetries,
              lastError: null,
            }
          : slot
      );
      const nextProfile: ProfileSettings = {...targetProfile, webfiles: updatedSlots};
      onUpdateProfile(nextProfile);
      activeProfileRef.current = nextProfile;
      onLog(
        'upload',
        `Saved PDF #${slotIndex + 1}: ${file.name} (${formatBytes(file.size)}) — scanning photo & auto-filling profile...`,
        `PDF #${slotIndex + 1} সংরক্ষিত হয়েছে: ${file.name} (${formatBytes(file.size)}) — ছবি ও তথ্য অটো-পূরণ হচ্ছে...`
      );
      await runExtraction(targetProfile.id, slotIndex, file, file.name, nextProfile);
    } catch {
      onLog('error', 'Could not save PDF locally in IndexedDB.', 'ব্রাউজার স্টোরেজে PDF সেভ করা যায়নি।');
    }
  };

  const handleRescanPdf = async () => {
    const sourceSlotIdx = activeProfile.extractedApplicant?.sourceSlotIndex;
    const preferredSlot =
      (sourceSlotIdx !== undefined
        ? activeProfile.webfiles.find((w) => w.slotIndex === sourceSlotIdx && w.fileId)
        : undefined) || activeProfile.webfiles.find((w) => Boolean(w.fileId));
    if (!preferredSlot?.fileId || !preferredSlot.fileName) {
      setExtractErrorByProfile((prev) => ({
        ...prev,
        [activeProfile.id]:
          lang === 'en'
            ? 'Upload a PDF file first to scan applicant details.'
            : 'তথ্য স্ক্যান করতে প্রথমে একটি PDF ফাইল আপলোড করুন।',
      }));
      return;
    }
    const stored = await getPdfFile(preferredSlot.fileId).catch(() => null);
    if (!stored?.blob) {
      setExtractErrorByProfile((prev) => ({
        ...prev,
        [activeProfile.id]:
          lang === 'en'
            ? 'Stored PDF not found — please re-upload the file.'
            : 'সংরক্ষিত PDF পাওয়া যায়নি — অনুগ্রহ করে ফাইলটি পুনরায় আপলোড করুন।',
      }));
      return;
    }
    await runExtraction(activeProfile.id, preferredSlot.slotIndex, stored.blob, preferredSlot.fileName);
  };

  const handleApplyApplicantToProfile = (info: ApplicantPdfDetails) => {
    const {updated, summaryEn, summaryBn} = applyDetailsToProfile(activeProfile, info);
    onUpdateProfile(updated);
    onLog(
      'success',
      `Applied extracted details & mission to ${activeProfile.label}${summaryEn ? ` (${summaryEn})` : ''}.`,
      `PDF থেকে প্রাপ্ত তথ্য ও মিশন ${activeProfile.label} প্রোফাইলে বসানো হয়েছে${summaryBn ? ` (${summaryBn})` : ''}।`
    );
  };

  const handleRemovePdf = async (slotIndex: number) => {
    const target = activeProfile.webfiles[slotIndex];
    if (target?.fileId) {
      await deletePdfFile(target.fileId).catch(() => {});
    }
    const updatedSlots = activeProfile.webfiles.map((slot) =>
      slot.slotIndex === slotIndex
        ? {
            ...slot,
            fileId: null,
            fileName: null,
            fileSize: 0,
            uploadedAt: null,
            status: 'empty' as const,
            attempts: 0,
            lastError: null,
          }
        : slot
    );
    const shouldClearExtracted = activeProfile.extractedApplicant?.sourceSlotIndex === slotIndex;
    onUpdateProfile({
      ...activeProfile,
      webfiles: updatedSlots,
      extractedApplicant: shouldClearExtracted ? null : activeProfile.extractedApplicant,
    });
  };

  const toggleDate = (date: string) => {
    const exists = activeProfile.preferredDates.includes(date);
    const next = exists
      ? activeProfile.preferredDates.filter((d) => d !== date)
      : [...activeProfile.preferredDates, date].sort();
    handleField('preferredDates', next);
  };

  const addCustomDate = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDateInput)) return;
    if (!activeProfile.preferredDates.includes(newDateInput)) {
      handleField('preferredDates', [...activeProfile.preferredDates, newDateInput].sort());
    }
    setNewDateInput('');
  };

  const hasFailedPdfs = activeProfile.webfiles.some((w) => w.status === 'failed');

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {t.profilesTitle}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.profilesSubtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={onAddProfile}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-4 py-2 text-sm font-semibold text-white dark:text-slate-950 transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>{t.addProfile}</span>
        </button>
      </div>

      {/* Main Split: Profile List + Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Unlimited Profiles List */}
        <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] divide-y divide-slate-200 dark:divide-slate-800">
          {profiles.map((p) => {
            const active = p.id === activeProfile.id;
            const mission = IVAC_MISSIONS.find((m) => m.id === p.missionId);
            const pdfReady = p.webfiles.filter((w) => w.status === 'uploaded').length;
            const pdfTotal = p.webfiles.filter((w) => Boolean(w.fileName)).length;
            return (
              <div
                key={p.id}
                onClick={() => onSelectProfile(p.id)}
                className={`p-4 cursor-pointer transition-colors ${
                  active
                    ? 'bg-emerald-500/8 dark:bg-emerald-500/10'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`font-semibold text-sm truncate ${active ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-900 dark:text-slate-100'}`}>
                        {p.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                      {p.applicantName || (lang === 'en' ? 'Unnamed applicant' : 'নাম দেওয়া হয়নি')}
                    </p>
                    <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {lang === 'en' ? mission?.nameEn : mission?.nameBn} · {p.preferredDates.length} {lang === 'en' ? 'dates' : 'তারিখ'} · {pdfReady}/{pdfTotal || 4} PDF
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => onDuplicateProfile(p.id)}
                      className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 cursor-pointer"
                      title={t.duplicate}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    {profiles.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteProfile(p.id)}
                        className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        title={t.delete}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {p.lastConfirmed && (
                  <div
                    className="mt-2.5 pt-2 border-t border-cyan-500/25 flex flex-wrap items-center justify-between gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-cyan-700 dark:text-cyan-300 min-w-0">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate font-mono">
                        {p.lastConfirmed.date} · {p.lastConfirmed.paymentProvider.toUpperCase()} ·{' '}
                        {p.lastConfirmed.refId}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onDownloadSlip(p)}
                        className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-2 py-0.5 text-[10px] font-semibold text-cyan-700 dark:text-cyan-300 cursor-pointer"
                      >
                        <Download className="h-2.5 w-2.5" />
                        <span>{lang === 'en' ? 'Slip' : 'স্লিপ'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onShareSlip(p)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                        title={lang === 'en' ? 'Share Slip' : 'স্লিপ শেয়ার'}
                      >
                        <Share2 className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </aside>

        {/* Right: Active Profile Settings + 4 PDFs */}
        <div className="lg:col-span-8 space-y-6">
          {/* Core Identity & Mission */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 md:p-6 space-y-5">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {lang === 'en' ? 'Profile Details & Mission Auto-Selection' : 'প্রোফাইল তথ্য ও স্বয়ংক্রিয় মিশন নির্বাচন'}
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'en' ? 'Profile Label' : 'প্রোফাইলের নাম'}
                </span>
                <input
                  type="text"
                  value={activeProfile.label}
                  onChange={(e) => handleField('label', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'en' ? 'Applicant Full Name' : 'আবেদনকারীর পূর্ণ নাম'}
                </span>
                <input
                  type="text"
                  value={activeProfile.applicantName}
                  onChange={(e) => handleField('applicantName', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'en' ? 'Mobile Number (OTP)' : 'মোবাইল নম্বর (OTP)'}
                </span>
                <input
                  type="tel"
                  value={activeProfile.phone}
                  onChange={(e) => handleField('phone', e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'en' ? 'Email Address' : 'ইমেইল ঠিকানা'}
                </span>
                <input
                  type="email"
                  value={activeProfile.email}
                  onChange={(e) => handleField('email', e.target.value)}
                  placeholder="applicant@example.com"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'en' ? 'Indian Mission' : 'ইন্ডিয়ান মিশন'}
                </span>
                <select
                  value={activeProfile.missionId}
                  onChange={(e) => handleMissionChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  {IVAC_MISSIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {lang === 'en' ? m.nameEn : m.nameBn}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'en' ? 'Application Center (IVAC)' : 'আবেদন সেন্টার (আইভ্যাক)'}
                </span>
                <select
                  value={activeProfile.centerId}
                  onChange={(e) => handleField('centerId', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  {selectedMission.centers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'en' ? c.nameEn : c.nameBn}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'en' ? 'Visa Category' : 'ভিসা ক্যাটাগরি'}
                </span>
                <select
                  value={activeProfile.visaCategory}
                  onChange={(e) => handleField('visaCategory', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  {VISA_CATEGORIES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {lang === 'en' ? v.nameEn : v.nameBn}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'en' ? 'Payment Method' : 'পেমেন্ট মাধ্যম'}
                </span>
                <select
                  value={activeProfile.paymentProvider}
                  onChange={(e) => handleField('paymentProvider', e.target.value as PaymentProvider)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  {PAYMENT_PROVIDERS.map((pp) => (
                    <option key={pp.id} value={pp.id}>
                      {lang === 'en' ? pp.nameEn : pp.nameBn}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'en' ? 'Linked Vault Account' : 'লিংক করা ভল্ট অ্যাকাউন্ট'}
                </span>
                <select
                  value={activeProfile.vaultCredentialId || ''}
                  onChange={(e) => handleField('vaultCredentialId', e.target.value || null)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">
                    {lang === 'en' ? 'Select saved account (unlock Vault to view)' : 'সেভ করা অ্যাকাউন্ট নির্বাচন করুন'}
                  </option>
                  {vaultCredentials.map((cred) => (
                    <option key={cred.id} value={cred.id}>
                      {cred.label} ({cred.provider.toUpperCase()})
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {lang === 'en' ? 'Retry Delay (s)' : 'রিট্রাই বিরতি (সে)'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={activeProfile.retryIntervalSec}
                    onChange={(e) =>
                      handleField('retryIntervalSec', Math.min(30, Math.max(1, Number(e.target.value) || 2)))
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {lang === 'en' ? 'Max PDF Retries' : 'PDF রিট্রাই সীমা'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={activeProfile.maxPdfRetries}
                    onChange={(e) =>
                      handleField('maxPdfRetries', Math.min(10, Math.max(1, Number(e.target.value) || 3)))
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </label>
              </div>
            </div>

            {/* Automation Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              {[
                {
                  key: 'autoSelectMission' as const,
                  labelEn: 'Auto-select Mission & Center',
                  labelBn: 'স্বয়ংক্রিয় মিশন ও সেন্টার নির্বাচন',
                },
                {
                  key: 'autoPdfRetry' as const,
                  labelEn: 'Auto-retry failed PDF uploads',
                  labelBn: 'ফেইল PDF অটোমেটিক পুনরায় আপলোড',
                },
                {
                  key: 'autoFillOtp' as const,
                  labelEn: 'Auto-fill OTP from Android app',
                  labelBn: 'এন্ড্রোয়েড অ্যাপ থেকে OTP অটো-ফিলাপ',
                },
                {
                  key: 'autoJumpToPayment' as const,
                  labelEn: 'Auto-jump to Payment when slot found',
                  labelBn: 'স্লট পেলে পেমেন্ট পেজে অটো-জাম্প',
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    checked={activeProfile[item.key]}
                    onChange={(e) => handleField(item.key, e.target.checked)}
                    className="h-4 w-4 rounded accent-emerald-500"
                  />
                  <span>{lang === 'en' ? item.labelEn : item.labelBn}</span>
                </label>
              ))}
            </div>
          </section>

          {/* 4 PDF Webfile Slots */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {t.pdfSectionTitle}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t.pdfAutoRetryNote}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onRunPdfUploadQueue(activeProfile.id, false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-950 transition-colors cursor-pointer"
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  <span>{lang === 'en' ? 'Start Auto Upload' : 'অটো আপলোড শুরু'}</span>
                </button>
                {hasFailedPdfs && (
                  <button
                    type="button"
                    onClick={() => onRunPdfUploadQueue(activeProfile.id, true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{t.retryUpload}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {activeProfile.webfiles.map((slot) => {
                const statusText =
                  slot.status === 'uploaded'
                    ? lang === 'en' ? 'Uploaded' : 'আপলোড সম্পন্ন'
                    : slot.status === 'uploading'
                    ? lang === 'en' ? 'Uploading...' : 'আপলোড হচ্ছে...'
                    : slot.status === 'retrying'
                    ? lang === 'en' ? `Retrying (${slot.attempts}/${activeProfile.maxPdfRetries})` : `পুনরায় চেষ্টা (${slot.attempts}/${activeProfile.maxPdfRetries})`
                    : slot.status === 'failed'
                    ? lang === 'en' ? 'Failed' : 'ব্যর্থ'
                    : slot.status === 'queued'
                    ? lang === 'en' ? 'Queued' : 'অপেক্ষমান'
                    : lang === 'en' ? 'Empty slot' : 'খালি স্লট';

                return (
                  <div
                    key={slot.slotIndex}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#070E17] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <FileText
                          className={`h-4 w-4 mt-0.5 shrink-0 ${
                            slot.status === 'uploaded'
                              ? 'text-emerald-500'
                              : slot.status === 'failed'
                              ? 'text-rose-500'
                              : slot.status === 'retrying' || slot.status === 'uploading'
                              ? 'text-amber-500'
                              : 'text-slate-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            PDF #{slot.slotIndex + 1} · {statusText}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 font-mono">
                            {slot.fileName || (lang === 'en' ? 'No file selected' : 'কোনো ফাইল নির্বাচন করা হয়নি')}
                          </p>
                          {slot.fileSize > 0 && (
                            <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                              {formatBytes(slot.fileSize)}
                              {slot.attempts > 0 ? ` · ${lang === 'en' ? 'Attempt' : 'চেষ্টা'} ${slot.attempts}` : ''}
                            </p>
                          )}
                          {slot.lastError && (
                            <p className="text-[11px] text-rose-500 mt-1 flex items-center gap-1">
                              <AlertCircle className="h-3 w-3 shrink-0" />
                              <span className="truncate">{slot.lastError}</span>
                            </p>
                          )}
                        </div>
                      </div>
                      {slot.status === 'uploaded' && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/80">
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer">
                        <UploadCloud className="h-3.5 w-3.5" />
                        <span>{t.uploadPdf}</span>
                        <input
                          type="file"
                          accept=".pdf,application/pdf"
                          className="hidden"
                          onChange={(e) => {
                            handlePdfPick(slot.slotIndex, e.target.files?.[0] || null);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {slot.fileName && (
                        <button
                          type="button"
                          onClick={() => handleRemovePdf(slot.slotIndex)}
                          className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          {t.removePdf}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Extracted Applicant Photo & Copyable Fields */}
            <ApplicantDetailsCard
              lang={lang}
              applicant={activeProfile.extractedApplicant}
              extracting={Boolean(extractingByProfile[activeProfile.id])}
              error={extractErrorByProfile[activeProfile.id] || null}
              variant="full"
              onApplyToProfile={handleApplyApplicantToProfile}
              onRescan={handleRescanPdf}
            />
          </section>

          {/* Preferred Dates Selector */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-emerald-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'en' ? 'Preferred Round-Robin Dates' : 'পছন্দের রাউন্ড-রবিন তারিখসমূহ'}
                </h3>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {activeProfile.preferredDates.length} {lang === 'en' ? 'selected' : 'নির্বাচিত'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {Array.from(new Set([...DEFAULT_AVAILABLE_DATES, ...activeProfile.preferredDates]))
                .sort()
                .map((d) => {
                  const selected = activeProfile.preferredDates.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleDate(d)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                        selected
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                          : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-600'
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
            </div>

            <div className="flex items-center gap-2 pt-2">
              <input
                type="date"
                value={newDateInput}
                onChange={(e) => setNewDateInput(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={addCustomDate}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {lang === 'en' ? 'Add Date' : 'তারিখ যোগ'}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
