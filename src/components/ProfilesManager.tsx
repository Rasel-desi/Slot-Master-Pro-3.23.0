import {AlertTriangle, Cloud, CloudOff, CloudUpload, Copy, Crop, Download, Eye, EyeOff, FileText, FileUp, FolderUp, Loader2, LogIn, Pencil, Pin, Plus, Printer, RefreshCw, Search, Send, Share2, ShieldCheck, Smartphone, Tag, Trash2, CheckCircle2, AlertCircle, CalendarDays, Upload, User, Wallet, X, Zap} from 'lucide-react';
import {
  loadPinnedProfileIds,
  subscribePinnedProfiles,
  togglePinnedProfileId,
} from '../utils/pinnedProfiles';
import {COPY} from '../data/i18n';
import {createDefaultProfile, DEFAULT_AVAILABLE_DATES, DEMO_PROFILE_ID, IVAC_MISSIONS, PAYMENT_PROVIDERS, VISA_CATEGORIES} from '../data/ivacCatalog';
import type {Language, LiveOtpTimerState, PaymentProvider, ProfilePriorityTag, ProfileSettings, RoundRobinState, VaultCredential, WebfileSlot} from '../types';
import {formatBytes, savePdfFile, getPdfFile, deletePdfFile} from '../utils/pdfStore';
import {computeBlobSha256, extractApplicantFromPdf, matchProfileFieldsFromApplicant, normalizeDateToIso, normalizeEmailForMatch, normalizeMobileForMatch, prewarmPdfWorker, validateAdditionalPdfContactMatch} from '../utils/pdfExtractor';
import {syncProfileLabel} from '../utils/profileLabel';
import {findDuplicateProfileIdentifiers, findProfileIdentityMismatches, getPdfSlotAgeDays} from './PreDropReadinessBar';
import {ApplicantDetailsCard} from './ApplicantDetailsCard';
import {BulkPdfImportModal} from './BulkPdfImportModal';
import {PdfPreviewModal} from './PdfPreviewModal';
import {PdfPhotoCropModal} from './PdfPhotoCropModal';
import {ProfileOtpTimerBar} from './ProfileOtpTimerBar';
import {CloudProfileSyncBar, type CloudProfileSyncStatus} from './CloudProfileSyncBar';
import {WebfileErrorTooltip} from './WebfileErrorTooltip';
import {WebfileRetryProgressPanel} from './WebfileRetryProgressPanel';
import {computeWebfileProgress, diagnoseWebfileError} from '../utils/webfileDiagnostics';
import {
  evaluateProfileQuickHealth,
  type ProfileHealthFilterId,
} from '../utils/profileHealthFilters';
import {
  findImportDuplicates,
  mergeImportedProfile,
  type DuplicateImportMatch,
} from '../utils/importMerge';
import {useEffect, useMemo, useRef, useState} from 'react';
import type {ApplicantPdfDetails} from '../types';

const PRIORITY_TAG_META: Record<
  ProfilePriorityTag,
  {labelEn: string; labelBn: string; badgeClass: string; order: number}
> = {
  urgent: {
    labelEn: 'Urgent',
    labelBn: 'জরুরি',
    badgeClass: 'border-rose-500/45 bg-rose-500/15 text-rose-700 dark:text-rose-300',
    order: 0,
  },
  medical: {
    labelEn: 'Medical',
    labelBn: 'মেডিকেল',
    badgeClass: 'border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300',
    order: 1,
  },
  family: {
    labelEn: 'Family',
    labelBn: 'ফ্যামিলি',
    badgeClass: 'border-indigo-500/45 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
    order: 2,
  },
  tourist: {
    labelEn: 'Tourist',
    labelBn: 'ট্যুরিস্ট',
    badgeClass: 'border-cyan-500/45 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
    order: 3,
  },
  normal: {
    labelEn: 'Normal',
    labelBn: 'সাধারণ',
    badgeClass: 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300',
    order: 4,
  },
};

function resolveProfilePriorityTag(p: ProfileSettings): ProfilePriorityTag {
  if (
    p.priorityTag === 'urgent' ||
    p.priorityTag === 'medical' ||
    p.priorityTag === 'family' ||
    p.priorityTag === 'tourist' ||
    p.priorityTag === 'normal'
  ) {
    return p.priorityTag;
  }
  const vc = String(p.visaCategory || '').toLowerCase();
  if (vc.includes('medical')) return 'medical';
  if (vc.includes('tourist')) return 'tourist';
  if ((p.webfiles || []).filter((w) => Boolean(w.fileName || w.fileId)).length > 1) return 'family';
  return 'normal';
}

interface ProfilesManagerProps {
  lang: Language;
  profiles: ProfileSettings[];
  activeProfile: ProfileSettings;
  activeProfileState?: RoundRobinState;
  liveOtpTimer?: LiveOtpTimerState | null;
  otpTimerNow?: number;
  vaultCredentials: VaultCredential[];
  onSelectProfile: (id: string) => void;
  onAddProfile: () => void;
  onDuplicateProfile: (id: string) => void;
  onDeleteProfile: (id: string) => void;
  onUpdateProfile: (profile: ProfileSettings) => void;
  onUpdateProfileOtp?: (profileId: string, otpCode: string, pushToLive?: boolean) => void;
  onHitProfileSignIn?: (profileId: string) => void;
  onResendProfileOtp?: (profileId: string) => void;
  onImportProfiles: (imported: ProfileSettings[]) => void;
  onBulkCreateOrMergeProfiles: (result: {
    newProfiles: ProfileSettings[];
    updatedProfiles: ProfileSettings[];
  }) => void;
  onRunPdfUploadQueue: (profileId: string, onlyFailed?: boolean) => void;
  onRunBatchPdfUploadQueue?: (profileIds: string[], onlyFailed?: boolean) => void;
  onDownloadSlip: (profile: ProfileSettings) => void;
  onPrintSlip?: (profile: ProfileSettings) => void;
  onShareSlip: (profile: ProfileSettings) => void;
  cloudSync?: CloudProfileSyncStatus;
  onLog: (level: 'info' | 'success' | 'warn' | 'error' | 'upload', en: string, bn: string) => void;
}

export function ProfilesManager({
  lang,
  profiles,
  activeProfile,
  activeProfileState,
  liveOtpTimer = null,
  otpTimerNow = Date.now(),
  vaultCredentials,
  onSelectProfile,
  onAddProfile,
  onDuplicateProfile,
  onDeleteProfile,
  onUpdateProfile,
  onUpdateProfileOtp,
  onHitProfileSignIn,
  onResendProfileOtp,
  onImportProfiles,
  onBulkCreateOrMergeProfiles,
  onRunPdfUploadQueue,
  onRunBatchPdfUploadQueue,
  onDownloadSlip,
  onPrintSlip,
  onShareSlip,
  cloudSync,
  onLog,
}: ProfilesManagerProps) {
  const t = COPY[lang];
  const [newDateInput, setNewDateInput] = useState('');
  const [bulkPdfOpen, setBulkPdfOpen] = useState(false);
  const [showPortalPassword, setShowPortalPassword] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<'all' | ProfilePriorityTag>('all');
  const [healthFilter, setHealthFilter] = useState<ProfileHealthFilterId>('all');
  const [sortUrgentFirst, setSortUrgentFirst] = useState(true);
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => loadPinnedProfileIds());
  useEffect(() => subscribePinnedProfiles(setPinnedIds), []);
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [jsonFeedback, setJsonFeedback] = useState<{ok: boolean; text: string} | null>(null);
  const [pendingImportPreview, setPendingImportPreview] = useState<{
    unique: ProfileSettings[];
    duplicates: DuplicateImportMatch[];
    all: ProfileSettings[];
  } | null>(null);
  const [extractingBySlot, setExtractingBySlot] = useState<Record<string, boolean>>({});
  const [extractErrorBySlot, setExtractErrorBySlot] = useState<Record<string, string | null>>({});
  const [pdfNotice, setPdfNotice] = useState<{kind: 'warn' | 'error' | 'info'; text: string} | null>(null);
  const [previewPdf, setPreviewPdf] = useState<{
    fileId: string;
    fileName: string;
    fileSize: number;
    serialNumber: number;
    autoPrint?: boolean;
  } | null>(null);
  const [photoCropTarget, setPhotoCropTarget] = useState<{
    slotIndex: number;
    fileId: string;
    fileName: string;
    serialNumber: number;
  } | null>(null);
  const activeProfileRef = useRef(activeProfile);
  const mainPdfInputRef = useRef<HTMLInputElement | null>(null);
  const labelInputRef = useRef<HTMLInputElement | null>(null);
  const inFlightPickRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    activeProfileRef.current = activeProfile;
  }, [activeProfile]);

  // Pre-warm PDF.js worker script on idle so the very first PDF upload is instantaneous
  useEffect(() => {
    const timer = window.setTimeout(() => prewarmPdfWorker(), 120);
    return () => window.clearTimeout(timer);
  }, []);

  const realProfiles = useMemo(
    () => profiles.filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID),
    [profiles]
  );
  const isDemoActive = Boolean(activeProfile.isDemo || activeProfile.id === DEMO_PROFILE_ID);

  useEffect(() => {
    if (realProfiles.length > 0 && isDemoActive) {
      onSelectProfile(realProfiles[0].id);
    }
  }, [realProfiles, isDemoActive, onSelectProfile]);

  const activeDuplicateConflicts = useMemo(() => {
    const map = findDuplicateProfileIdentifiers(realProfiles);
    return map[activeProfile.id] || [];
  }, [realProfiles, activeProfile.id]);

  const activeIdentityMismatches = useMemo(
    () => (isDemoActive ? [] : findProfileIdentityMismatches(activeProfile)),
    [activeProfile, isDemoActive]
  );

  const tagCounts = useMemo(() => {
    const counts: Record<'all' | ProfilePriorityTag, number> = {
      all: realProfiles.length,
      urgent: 0,
      medical: 0,
      family: 0,
      tourist: 0,
      normal: 0,
    };
    for (const p of realProfiles) {
      const tag = resolveProfilePriorityTag(p);
      counts[tag] += 1;
    }
    return counts;
  }, [realProfiles]);

  const healthByProfileId = useMemo(() => {
    const map: Record<string, ReturnType<typeof evaluateProfileQuickHealth>> = {};
    for (const p of realProfiles) {
      map[p.id] = evaluateProfileQuickHealth(p, otpTimerNow);
    }
    return map;
  }, [realProfiles, otpTimerNow]);

  const healthCounts = useMemo(() => {
    let needsFix = 0;
    let expiredPdf = 0;
    let cookieIssue = 0;
    for (const p of realProfiles) {
      const h = healthByProfileId[p.id];
      if (!h) continue;
      if (h.needsAttention) needsFix += 1;
      if (h.hasExpiredPdf) expiredPdf += 1;
      if (h.hasCookieIssue) cookieIssue += 1;
    }
    return {needsFix, expiredPdf, cookieIssue};
  }, [realProfiles, healthByProfileId]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = realProfiles.filter((p) => {
      if (tagFilter !== 'all' && resolveProfilePriorityTag(p) !== tagFilter) {
        return false;
      }
      if (healthFilter !== 'all') {
        const h = healthByProfileId[p.id];
        if (!h) return false;
        if (healthFilter === 'needs_fix' && !h.needsAttention) return false;
        if (healthFilter === 'expired_pdf' && !h.hasExpiredPdf) return false;
        if (healthFilter === 'cookie_issue' && !h.hasCookieIssue) return false;
      }
      if (!q) return true;
      const mission = IVAC_MISSIONS.find((m) => m.id === p.missionId);
      const tagMeta = PRIORITY_TAG_META[resolveProfilePriorityTag(p)];
      const haystack = [
        p.label,
        p.applicantName,
        p.phone,
        p.email,
        p.portalUserNote,
        p.dateOfBirth || '',
        mission?.nameEn || '',
        mission?.nameBn || '',
        tagMeta.labelEn,
        tagMeta.labelBn,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    return [...list].sort((a, b) => {
      const aPin = pinnedSet.has(a.id) ? 0 : 1;
      const bPin = pinnedSet.has(b.id) ? 0 : 1;
      if (aPin !== bPin) return aPin - bPin;
      if (!sortUrgentFirst) return 0;
      const aOrd = PRIORITY_TAG_META[resolveProfilePriorityTag(a)].order;
      const bOrd = PRIORITY_TAG_META[resolveProfilePriorityTag(b)].order;
      return aOrd - bOrd;
    });
  }, [realProfiles, searchQuery, tagFilter, healthFilter, healthByProfileId, sortUrgentFirst, pinnedSet]);

  const selectedMission =
    IVAC_MISSIONS.find((m) => m.id === activeProfile.missionId) || IVAC_MISSIONS[0];

  const handleField = <K extends keyof ProfileSettings>(key: K, value: ProfileSettings[K]) => {
    const next = {...activeProfile, [key]: value};
    onUpdateProfile(key === 'applicantName' ? syncProfileLabel(next) : next);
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
    const normalizedDob = normalizeDateToIso(info.dateOfBirth);
    const updated: ProfileSettings = syncProfileLabel({
      ...base,
      applicantName: info.fullName || base.applicantName,
      dateOfBirth: normalizedDob || base.dateOfBirth || '',
      phone: info.mobileNo || base.phone,
      email: info.email || base.email,
      portalUserNote: info.bgdrNo
        ? `BGDR: ${info.bgdrNo}${info.passportNo ? ` | Passport: ${info.passportNo}` : ''}`
        : base.portalUserNote,
      missionId: matched.missionId || base.missionId,
      centerId: matched.centerId || base.centerId,
      visaCategory: matched.visaCategory || base.visaCategory,
      extractedApplicant: info,
    });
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

  const slotStateKey = (profileId: string, slotIndex: number) => `${profileId}:${slotIndex}`;

  const runExtraction = async (
    targetProfileId: string,
    slotIndex: number,
    fileBlob: Blob,
    fileName: string,
    expectedFileId: string,
    baseProfileOverride?: ProfileSettings,
    forceServerOcr = false
  ) => {
    const key = slotStateKey(targetProfileId, slotIndex);
    setExtractingBySlot((prev) => ({...prev, [key]: true}));
    setExtractErrorBySlot((prev) => ({...prev, [key]: null}));
    try {
      const applySlotInfo = (details: ApplicantPdfDetails, isFastPreview: boolean) => {
        const latest =
          (activeProfileRef.current.id === targetProfileId
            ? activeProfileRef.current
            : baseProfileOverride || profiles.find((p) => p.id === targetProfileId));
        if (!latest) return;

        // Abort if user removed or replaced this PDF while extraction was still running
        const currentSlot = latest.webfiles.find((w) => w.slotIndex === slotIndex);
        if (!currentSlot || currentSlot.fileId !== expectedFileId) return;

        const updatedSlots = latest.webfiles.map((w) =>
          w.slotIndex === slotIndex ? {...w, extractedApplicant: details} : w
        );
        const withSlotData: ProfileSettings = {
          ...latest,
          webfiles: updatedSlots,
        };

        if (slotIndex === 0) {
          const {updated, summaryEn, summaryBn} = applyDetailsToProfile(withSlotData, details);
          onUpdateProfile(updated);
          if (activeProfileRef.current.id === targetProfileId) {
            activeProfileRef.current = updated;
          }
          if (!isFastPreview) {
            onLog(
              'success',
              `PDF #1 (Main Person) auto-filled profile${details.bgdrNo ? ` (${details.bgdrNo})` : ''}${summaryEn ? ` · ${summaryEn}` : ''}.`,
              `PDF #1 (মেইন পারসন) থেকে প্রোফাইল তথ্য ও মিশন স্বয়ংক্রিয়ভাবে পূরণ হয়েছে${details.bgdrNo ? ` (${details.bgdrNo})` : ''}${summaryBn ? ` · ${summaryBn}` : ''}।`
            );
          }
        } else {
          const syncedSlotProfile = syncProfileLabel(withSlotData);
          onUpdateProfile(syncedSlotProfile);
          if (activeProfileRef.current.id === targetProfileId) {
            activeProfileRef.current = syncedSlotProfile;
          }
          if (!isFastPreview) {
            onLog(
              'success',
              `Extracted details saved inside PDF #${slotIndex + 1} card${details.bgdrNo ? ` (${details.bgdrNo})` : ''}.`,
              `PDF #${slotIndex + 1} এর তথ্য PDF #${slotIndex + 1} কার্ডে সংরক্ষিত হয়েছে${details.bgdrNo ? ` (${details.bgdrNo})` : ''}।`
            );
          }
        }
      };

      const details = await extractApplicantFromPdf(
        fileBlob,
        fileName,
        slotIndex,
        (fastPartial) => applySlotInfo(fastPartial, true),
        {
          forceServerOcr,
          onEnriched: (enriched) => applySlotInfo(enriched, false),
        }
      );
      applySlotInfo(details, false);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : lang === 'en'
          ? 'Could not extract applicant details from PDF.'
          : 'PDF থেকে তথ্য বের করা যায়নি।';
      setExtractErrorBySlot((prev) => ({...prev, [key]: msg}));
      onLog('warn', `PDF #${slotIndex + 1} scan note: ${msg}`, `PDF #${slotIndex + 1} স্ক্যান তথ্য: ${msg}`);
    } finally {
      setExtractingBySlot((prev) => ({...prev, [key]: false}));
    }
  };

  const handleDownloadPdf = async (slot: WebfileSlot, serialNumber: number) => {
    if (!slot.fileId) return;
    try {
      const stored = await getPdfFile(slot.fileId);
      if (!stored?.blob) {
        setPdfNotice({
          kind: 'error',
          text:
            lang === 'en'
              ? `PDF #${serialNumber} file was not found in storage. Please re-upload.`
              : `PDF #${serialNumber} স্টোরেজে পাওয়া যায়নি। অনুগ্রহ করে আবার আপলোড করুন।`,
        });
        return;
      }
      const url = URL.createObjectURL(stored.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = slot.fileName || `webfile_${serialNumber}.pdf`;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setPdfNotice({
        kind: 'error',
        text:
          lang === 'en'
            ? `Failed to download PDF #${serialNumber}.`
            : `PDF #${serialNumber} ডাউনলোড করা যায়নি।`,
      });
    }
  };

  const handleViewPdf = (slot: WebfileSlot, serialNumber: number, autoPrint = false) => {
    if (!slot.fileId) return;
    setPreviewPdf({
      fileId: slot.fileId,
      fileName: slot.fileName || `webfile_${serialNumber}.pdf`,
      fileSize: slot.fileSize,
      serialNumber,
      autoPrint,
    });
  };

  const handleOpenPhotoPicker = (slot: WebfileSlot, serialNumber: number) => {
    if (!slot.fileId) return;
    setPhotoCropTarget({
      slotIndex: slot.slotIndex,
      fileId: slot.fileId,
      fileName: slot.fileName || `webfile_${serialNumber}.pdf`,
      serialNumber,
    });
  };

  const handleSavePickedPhoto = (photoDataUrl: string) => {
    if (!photoCropTarget) return;
    const {slotIndex, fileName, serialNumber} = photoCropTarget;
    const current = activeProfileRef.current;
    const existingSlot = current.webfiles.find((w) => w.slotIndex === slotIndex);
    const existingInfo: ApplicantPdfDetails = existingSlot?.extractedApplicant || {
      sourceSlotIndex: slotIndex,
      sourceFileName: fileName,
      fullName: slotIndex === 0 ? current.applicantName : '',
      bgdrNo: '',
      mobileNo: slotIndex === 0 ? current.phone : '',
      email: slotIndex === 0 ? current.email : '',
      passportNo: '',
      dateOfBirth: slotIndex === 0 ? current.dateOfBirth || '' : '',
      photoDataUrl: null,
      extractedAt: new Date().toISOString(),
    };
    const nextInfo: ApplicantPdfDetails = {...existingInfo, photoDataUrl};
    const updatedSlots = current.webfiles.map((w) =>
      w.slotIndex === slotIndex ? {...w, extractedApplicant: nextInfo} : w
    );
    const updatedProfile: ProfileSettings = {
      ...current,
      webfiles: updatedSlots,
      extractedApplicant: slotIndex === 0 ? nextInfo : current.extractedApplicant,
    };
    onUpdateProfile(updatedProfile);
    activeProfileRef.current = updatedProfile;
    onLog(
      'success',
      `Updated applicant photo for PDF #${serialNumber}.`,
      `PDF #${serialNumber} এর ব্যক্তির ছবি আপডেট হয়েছে।`
    );
  };

  const handlePdfPick = async (slotIndex: number, file: File | null) => {
    if (!file) return;
    setPdfNotice(null);

    const targetProfile = activeProfileRef.current;
    if (targetProfile.isDemo || targetProfile.id === DEMO_PROFILE_ID) {
      const msgEn =
        'Demo Test Profile is isolated for sandbox tests only. Switch to a real profile to upload date-hitting PDFs.';
      const msgBn =
        'ডেমো টেস্ট প্রোফাইলে আসল ডেট হিটের PDF আপলোড করা যাবে না। অনুগ্রহ করে আপনার আসল প্রোফাইলে গিয়ে PDF আপলোড করুন।';
      setPdfNotice({kind: 'warn', text: lang === 'en' ? msgEn : msgBn});
      onLog('warn', msgEn, msgBn);
      return;
    }

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      onLog('error', `Rejected non-PDF file: ${file.name}`, `অবৈধ ফাইল (শুধু PDF গ্রহণযোগ্য): ${file.name}`);
      setPdfNotice({
        kind: 'error',
        text:
          lang === 'en'
            ? `Rejected non-PDF file: ${file.name}`
            : `শুধুমাত্র PDF ফাইল আপলোড করা যাবে: ${file.name}`,
      });
      return;
    }

    const pickLockKey = slotStateKey(targetProfile.id, slotIndex);
    if (inFlightPickRef.current.has(pickLockKey)) {
      return;
    }
    inFlightPickRef.current.add(pickLockKey);

    try {
      const fileHash = await computeBlobSha256(file);

      // Block duplicate PDF across all 4 slots of this profile (by SHA-256 content hash or name+size)
      const duplicateSlot = targetProfile.webfiles.find((w) => {
        if (!w.fileId && !w.fileName) return false;
        if (w.fileHash && w.fileHash === fileHash) return true;
        if (
          !w.fileHash &&
          w.fileName &&
          w.fileName.toLowerCase() === file.name.toLowerCase() &&
          w.fileSize === file.size
        ) {
          return true;
        }
        return false;
      });

      if (duplicateSlot) {
        const dupSerial = duplicateSlot.slotIndex + 1;
        const isSameSlot = duplicateSlot.slotIndex === slotIndex;
        const msgEn = isSameSlot
          ? `"${file.name}" is already attached in PDF #${dupSerial}. Skipped duplicate upload.`
          : `Duplicate blocked: "${file.name}" is already uploaded in PDF #${dupSerial}. Each slot must have a different PDF.`;
        const msgBn = isSameSlot
          ? `"${file.name}" ইতিমধ্যেই PDF #${dupSerial} এ আপলোড করা আছে — পুনরায় আপলোড করা হয়নি।`
          : `একই PDF ২ বার আপলোড করা যাবে না! "${file.name}" ইতিমধ্যেই PDF #${dupSerial} এ আপলোড করা আছে।`;
        setPdfNotice({kind: 'warn', text: lang === 'en' ? msgEn : msgBn});
        onLog('warn', msgEn, msgBn);
        return;
      }

      let preExtractedDetails: ApplicantPdfDetails | null = null;

      // Strict contact verification for additional PDFs (#2, #3, #4):
      // Mobile number AND email MUST match Main PDF (#1) before allowing upload into the same profile!
      if (slotIndex > 0) {
        const serialNumber = slotIndex + 1;
        const mainSlotRef = targetProfile.webfiles[0];
        const mainSlotKeyRef = slotStateKey(targetProfile.id, 0);

        if (!mainSlotRef?.fileId && !mainSlotRef?.fileName) {
          const msgEn = `Upload blocked (PDF #${serialNumber}): Please upload Main PDF (#1) first. Additional PDFs must match Main PDF's mobile number & email.`;
          const msgBn = `PDF #${serialNumber} আপলোড বাতিল: আগে মেইন পিডিএফ (#1) আপলোড করুন। মেইন পিডিএফের মোবাইল নাম্বার ও ইমেইল মিললে তবেই বাকি ৩টি PDF আপলোড হবে।`;
          setPdfNotice({kind: 'error', text: lang === 'en' ? msgEn : msgBn});
          setExtractErrorBySlot((prev) => ({...prev, [pickLockKey]: lang === 'en' ? msgEn : msgBn}));
          onLog('error', msgEn, msgBn);
          return;
        }

        if (extractingBySlot[mainSlotKeyRef]) {
          const msgEn = `Please wait a moment while Main PDF (#1) finishes reading before uploading PDF #${serialNumber}.`;
          const msgBn = `মেইন পিডিএফ (#1)-এর তথ্য এখনো পড়া হচ্ছে — কয়েক সেকেন্ড অপেক্ষা করে PDF #${serialNumber} আপলোড দিন।`;
          setPdfNotice({kind: 'warn', text: lang === 'en' ? msgEn : msgBn});
          setExtractErrorBySlot((prev) => ({...prev, [pickLockKey]: lang === 'en' ? msgEn : msgBn}));
          onLog('warn', msgEn, msgBn);
          return;
        }

        const mainApplicantRef =
          mainSlotRef.extractedApplicant ||
          (targetProfile.extractedApplicant?.sourceSlotIndex === 0
            ? targetProfile.extractedApplicant
            : null);
        const mainMobileRaw =
          mainApplicantRef?.mobileNo ||
          (targetProfile.phone && targetProfile.phone !== '01700000000' ? targetProfile.phone : '');
        const mainEmailRaw =
          mainApplicantRef?.email ||
          (targetProfile.email && targetProfile.email !== 'applicant1@example.com'
            ? targetProfile.email
            : '');

        if (!normalizeMobileForMatch(mainMobileRaw) || !normalizeEmailForMatch(mainEmailRaw)) {
          const preCheck = validateAdditionalPdfContactMatch(
            {mobileNo: mainMobileRaw, email: mainEmailRaw},
            {mobileNo: '', email: ''},
            serialNumber
          );
          const msg = lang === 'en' ? preCheck.reasonEn : preCheck.reasonBn;
          setPdfNotice({kind: 'error', text: msg});
          setExtractErrorBySlot((prev) => ({...prev, [pickLockKey]: msg}));
          onLog('error', preCheck.reasonEn, preCheck.reasonBn);
          return;
        }

        setExtractingBySlot((prev) => ({...prev, [pickLockKey]: true}));
        setExtractErrorBySlot((prev) => ({...prev, [pickLockKey]: null}));
        try {
          let candidateDetails = await extractApplicantFromPdf(file, file.name, slotIndex);
          if (
            !normalizeMobileForMatch(candidateDetails.mobileNo) ||
            !normalizeEmailForMatch(candidateDetails.email)
          ) {
            try {
              candidateDetails = await extractApplicantFromPdf(file, file.name, slotIndex, undefined, {
                forceServerOcr: true,
              });
            } catch {
              // Keep local extraction result; validator below will reject clearly if contact is missing
            }
          }

          const contactCheck = validateAdditionalPdfContactMatch(
            {mobileNo: mainMobileRaw, email: mainEmailRaw},
            candidateDetails,
            serialNumber
          );
          if (!contactCheck.allowed) {
            const msg = lang === 'en' ? contactCheck.reasonEn : contactCheck.reasonBn;
            setPdfNotice({kind: 'error', text: msg});
            setExtractErrorBySlot((prev) => ({...prev, [pickLockKey]: msg}));
            onLog('error', contactCheck.reasonEn, contactCheck.reasonBn);
            return;
          }

          preExtractedDetails = candidateDetails;
        } catch (err) {
          const msgEn = `Could not verify PDF #${serialNumber} mobile & email against Main PDF (#1). Upload cancelled.`;
          const msgBn = `PDF #${serialNumber}-এর মোবাইল নাম্বার ও ইমেইল যাচাই করা যায়নি — আপলোড বাতিল করা হয়েছে।`;
          setPdfNotice({kind: 'error', text: lang === 'en' ? msgEn : msgBn});
          setExtractErrorBySlot((prev) => ({
            ...prev,
            [pickLockKey]: err instanceof Error && err.message ? `${lang === 'en' ? msgEn : msgBn} (${err.message})` : lang === 'en' ? msgEn : msgBn,
          }));
          onLog('error', msgEn, msgBn);
          return;
        } finally {
          setExtractingBySlot((prev) => ({...prev, [pickLockKey]: false}));
        }
      }

      const latestTarget =
        activeProfileRef.current.id === targetProfile.id ? activeProfileRef.current : targetProfile;
      const previousSlot = latestTarget.webfiles[slotIndex];
      const fileId = `pdf-${latestTarget.id}-${slotIndex}-${Date.now()}`;
      await savePdfFile(fileId, file);
      if (previousSlot?.fileId) {
        deletePdfFile(previousSlot.fileId).catch(() => {});
      }

      const updatedSlots = latestTarget.webfiles.map((slot) =>
        slot.slotIndex === slotIndex
          ? {
              ...slot,
              fileId,
              fileName: file.name,
              fileSize: file.size,
              fileHash,
              uploadedAt: new Date().toISOString(),
              status: 'queued' as const,
              attempts: 0,
              maxRetries: latestTarget.maxPdfRetries,
              lastError: null,
              extractedApplicant: preExtractedDetails,
            }
          : slot
      );
      const nextProfile: ProfileSettings = syncProfileLabel({
        ...latestTarget,
        webfiles: updatedSlots,
      });
      onUpdateProfile(nextProfile);
      activeProfileRef.current = nextProfile;

      if (slotIndex > 0 && preExtractedDetails) {
        setExtractErrorBySlot((prev) => ({...prev, [pickLockKey]: null}));
        onLog(
          'success',
          `Verified & saved PDF #${slotIndex + 1}: ${file.name} (${formatBytes(file.size)}) — mobile & email matched Main PDF (#1).`,
          `PDF #${slotIndex + 1} যাচাই ও সংরক্ষণ সম্পন্ন: ${file.name} (${formatBytes(file.size)}) — মোবাইল ও ইমেইল মেইন পিডিএফের সাথে মিলেছে।`
        );
        // Enrich silently in background if photo, fullName, or recognized visaCategory was still missing locally
        if (
          !preExtractedDetails.photoDataUrl ||
          !matchProfileFieldsFromApplicant(preExtractedDetails).visaCategory ||
          !preExtractedDetails.fullName
        ) {
          void runExtraction(latestTarget.id, slotIndex, file, file.name, fileId, nextProfile, true);
        }
      } else {
        onLog(
          'upload',
          `Saved PDF #${slotIndex + 1}: ${file.name} (${formatBytes(file.size)}) — extracting details...`,
          `PDF #${slotIndex + 1} সংরক্ষিত হয়েছে: ${file.name} (${formatBytes(file.size)}) — তথ্য পড়া হচ্ছে...`
        );
        await runExtraction(latestTarget.id, slotIndex, file, file.name, fileId, nextProfile);
      }
    } catch {
      onLog('error', 'Could not save PDF locally in IndexedDB.', 'ব্রাউজার স্টোরেজে PDF সেভ করা যায়নি।');
      setPdfNotice({
        kind: 'error',
        text:
          lang === 'en'
            ? 'Could not save PDF locally in browser storage.'
            : 'ব্রাউজার স্টোরেজে PDF সেভ করা যায়নি।',
      });
    } finally {
      inFlightPickRef.current.delete(pickLockKey);
    }
  };

  const handleRescanPdfSlot = async (slotIndex: number) => {
    const key = slotStateKey(activeProfile.id, slotIndex);
    const preferredSlot = activeProfile.webfiles.find((w) => w.slotIndex === slotIndex && w.fileId);
    if (!preferredSlot?.fileId || !preferredSlot.fileName) {
      setExtractErrorBySlot((prev) => ({
        ...prev,
        [key]:
          lang === 'en'
            ? 'Upload a PDF file in this slot first.'
            : 'প্রথমে এই স্লটে একটি PDF ফাইল আপলোড করুন।',
      }));
      return;
    }
    const stored = await getPdfFile(preferredSlot.fileId).catch(() => null);
    if (!stored?.blob) {
      setExtractErrorBySlot((prev) => ({
        ...prev,
        [key]:
          lang === 'en'
            ? 'Stored PDF not found — please re-upload the file.'
            : 'সংরক্ষিত PDF পাওয়া যায়নি — অনুগ্রহ করে পুনরায় আপলোড করুন।',
      }));
      return;
    }
    await runExtraction(
      activeProfile.id,
      preferredSlot.slotIndex,
      stored.blob,
      preferredSlot.fileName,
      preferredSlot.fileId,
      undefined,
      true
    );
  };

  const handleApplyApplicantToProfile = (info: ApplicantPdfDetails) => {
    const {updated, summaryEn, summaryBn} = applyDetailsToProfile(activeProfile, info);
    onUpdateProfile(updated);
    activeProfileRef.current = updated;
    onLog(
      'success',
      `Applied PDF #${info.sourceSlotIndex + 1} details & mission to ${activeProfile.label}${summaryEn ? ` (${summaryEn})` : ''}.`,
      `PDF #${info.sourceSlotIndex + 1} থেকে প্রাপ্ত তথ্য ও মিশন ${activeProfile.label} প্রোফাইলে বসানো হয়েছে${summaryBn ? ` (${summaryBn})` : ''}।`
    );
  };

  const handleRemovePdf = async (slotIndex: number) => {
    const target = activeProfileRef.current.webfiles[slotIndex];
    if (target?.fileId) {
      await deletePdfFile(target.fileId).catch(() => {});
    }
    const latest = activeProfileRef.current;
    const updatedSlots = latest.webfiles.map((slot) =>
      slot.slotIndex === slotIndex
        ? {
            ...slot,
            fileId: null,
            fileName: null,
            fileSize: 0,
            fileHash: null,
            uploadedAt: null,
            status: 'empty' as const,
            attempts: 0,
            lastError: null,
            extractedApplicant: null,
          }
        : slot
    );
    const hasRemainingPdf = updatedSlots.some((w) => Boolean(w.fileName || w.fileId));
    const shouldClearForm =
      slotIndex === 0 ||
      latest.extractedApplicant?.sourceSlotIndex === slotIndex ||
      !hasRemainingPdf;
    const key = slotStateKey(latest.id, slotIndex);
    setExtractErrorBySlot((prev) => ({...prev, [key]: null}));
    setExtractingBySlot((prev) => ({...prev, [key]: false}));

    const realIndex = Math.max(
      1,
      profiles
        .filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID)
        .findIndex((p) => p.id === latest.id) + 1
    );

    const clearedBase: ProfileSettings = shouldClearForm
      ? {
          ...latest,
          label: latest.isDemo || latest.id === DEMO_PROFILE_ID ? latest.label : `Person ${realIndex}`,
          applicantName: '',
          dateOfBirth: '',
          email: '',
          phone: '',
          portalPassword: '',
          portalUserNote: '',
          missionId: IVAC_MISSIONS[0].id,
          centerId: IVAC_MISSIONS[0].centers[0]?.id || '',
          visaCategory: 'medical',
          extractedApplicant: null,
          lastConfirmed: null,
          webfiles: updatedSlots,
        }
      : {
          ...latest,
          webfiles: updatedSlots,
          extractedApplicant: latest.extractedApplicant,
        };

    const nextProfile: ProfileSettings = syncProfileLabel(clearedBase);
    activeProfileRef.current = nextProfile;
    onUpdateProfile(nextProfile);
    if (shouldClearForm) {
      onUpdateProfileOtp?.(latest.id, '', false);
      onLog(
        'info',
        `Removed PDF #${slotIndex + 1} and cleared all form fields for ${nextProfile.label}.`,
        `PDF #${slotIndex + 1} রিমুভ করা হয়েছে এবং ফর্মের সকল তথ্য মুছে ফেলা হয়েছে।`
      );
    } else {
      onLog(
        'info',
        `Removed PDF #${slotIndex + 1} from ${nextProfile.label}.`,
        `${nextProfile.label} থেকে PDF #${slotIndex + 1} রিমুভ করা হয়েছে।`
      );
    }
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
  const totalSelectedPdfs = activeProfile.webfiles.filter((w) => Boolean(w.fileName)).length;
  const mainSlotKey = slotStateKey(activeProfile.id, 0);
  const mainSlot = activeProfile.webfiles[0];
  const additionalSlots = activeProfile.webfiles.slice(1, 4);
  const isMainPdfExtracting = Boolean(extractingBySlot[mainSlotKey]);
  const mainPdfError = extractErrorBySlot[mainSlotKey] || null;
  const mainSlotApplicant =
    mainSlot?.extractedApplicant ||
    (activeProfile.extractedApplicant?.sourceSlotIndex === 0
      ? activeProfile.extractedApplicant
      : null);

  const handleExportProfilesJson = () => {
    const exportable = profiles.filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID);
    const payload = {
      format: 'slot-master-pro-profiles-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      profiles: exportable.map((p) => ({
        ...p,
        cookieString: '',
        cookieUpdatedAt: null,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = `slot-master-pro-profiles-${stamp}.json`;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    const msg =
      lang === 'en'
        ? `Exported ${profiles.length} profile(s) to JSON backup.`
        : `${profiles.length}টি প্রোফাইল JSON ফাইলে এক্সপোর্ট হয়েছে।`;
    setJsonFeedback({ok: true, text: msg});
    onLog('success', msg, msg);
  };

  const handleImportProfilesJson = async (file: File | null) => {
    if (!file) return;
    setJsonFeedback(null);
    if (file.size > 5 * 1024 * 1024) {
      setJsonFeedback({
        ok: false,
        text: lang === 'en' ? 'JSON file exceeds 5 MB limit.' : 'JSON ফাইল ৫ MB এর বেশি হতে পারবে না।',
      });
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as {profiles?: unknown[]}).profiles)
        ? (parsed as {profiles: unknown[]}).profiles
        : null;
      if (!list || list.length === 0) {
        throw new Error(
          lang === 'en'
            ? 'No valid profiles array found in JSON file.'
            : 'JSON ফাইলে কোনো বৈধ প্রোফাইল তালিকা পাওয়া যায়নি।'
        );
      }

      const sanitized: ProfileSettings[] = list
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item, idx) => {
          const base = createDefaultProfile(profiles.length + idx + 1);
          const rawMission = typeof item.missionId === 'string' ? item.missionId : base.missionId;
          const mission = IVAC_MISSIONS.find((m) => m.id === rawMission) || IVAC_MISSIONS[0];
          const rawCenter = typeof item.centerId === 'string' ? item.centerId : mission.centers[0]?.id || '';
          const center = mission.centers.find((c) => c.id === rawCenter) || mission.centers[0];
          const preferredDates = Array.isArray(item.preferredDates)
            ? item.preferredDates.filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
            : base.preferredDates;
          return {
            ...base,
            priorityTag:
              item.priorityTag === 'urgent' ||
              item.priorityTag === 'medical' ||
              item.priorityTag === 'family' ||
              item.priorityTag === 'tourist' ||
              item.priorityTag === 'normal'
                ? item.priorityTag
                : undefined,
            label: typeof item.label === 'string' && item.label.trim() ? item.label.trim() : base.label,
            applicantName: typeof item.applicantName === 'string' ? item.applicantName : '',
            dateOfBirth: normalizeDateToIso(typeof item.dateOfBirth === 'string' ? item.dateOfBirth : ''),
            email: typeof item.email === 'string' ? item.email : '',
            phone: typeof item.phone === 'string' ? item.phone : '',
            simPhone: typeof item.simPhone === 'string' ? item.simPhone : undefined,
            portalUserNote: typeof item.portalUserNote === 'string' ? item.portalUserNote : '',
            serviceFeeBdt:
              typeof item.serviceFeeBdt === 'number' && Number.isFinite(item.serviceFeeBdt)
                ? Math.max(0, item.serviceFeeBdt)
                : undefined,
            paidAmountBdt:
              typeof item.paidAmountBdt === 'number' && Number.isFinite(item.paidAmountBdt)
                ? Math.max(0, item.paidAmountBdt)
                : undefined,
            billingNote: typeof item.billingNote === 'string' ? item.billingNote : undefined,
            missionId: mission.id,
            centerId: center?.id || base.centerId,
            visaCategory: typeof item.visaCategory === 'string' ? item.visaCategory : base.visaCategory,
            preferredDates: preferredDates.length > 0 ? preferredDates : base.preferredDates,
            retryIntervalSec: Math.min(60, Math.max(1, Number(item.retryIntervalSec) || 2)),
            maxAttemptsPerDate: Math.min(100, Math.max(1, Number(item.maxAttemptsPerDate) || 16)),
            autoPdfRetry: item.autoPdfRetry !== false,
            maxPdfRetries: Math.min(10, Math.max(1, Number(item.maxPdfRetries) || 3)),
            autoSelectMission: item.autoSelectMission !== false,
            autoFillOtp: item.autoFillOtp !== false,
            autoJumpToPayment: item.autoJumpToPayment !== false,
            paymentProvider:
              item.paymentProvider === 'bkash' ||
              item.paymentProvider === 'nagad' ||
              item.paymentProvider === 'rocket' ||
              item.paymentProvider === 'upay' ||
              item.paymentProvider === 'card'
                ? item.paymentProvider
                : base.paymentProvider,
            cookieString: '',
            cookieUpdatedAt: null,
            webfiles: base.webfiles,
            vaultCredentialId: null,
            extractedApplicant: null,
            createdAt: new Date().toISOString(),
          };
        });

      if (sanitized.length === 0) {
        throw new Error(
          lang === 'en' ? 'No importable profiles found.' : 'ইমপোর্ট করার মতো কোনো প্রোফাইল পাওয়া যায়নি।'
        );
      }

      const {unique, duplicates} = findImportDuplicates(realProfiles, sanitized);
      if (duplicates.length > 0) {
        setPendingImportPreview({unique, duplicates, all: sanitized});
        const warnMsg =
          lang === 'en'
            ? `Found ${duplicates.length} duplicate(s) in JSON import. Choose merge or skip.`
            : `JSON ইমপোর্টে ${duplicates.length}টি ডুপ্লিকেট পাওয়া গেছে। মার্জ বা বাদ দিন।`;
        setJsonFeedback({ok: true, text: warnMsg});
        onLog('warn', warnMsg, warnMsg);
        return;
      }

      onImportProfiles(sanitized);
      const msg =
        lang === 'en'
          ? `Imported ${sanitized.length} profile(s) from JSON.`
          : `JSON ফাইল থেকে ${sanitized.length}টি প্রোফাইল ইমপোর্ট হয়েছে।`;
      setJsonFeedback({ok: true, text: msg});
      onLog('success', msg, msg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : lang === 'en'
          ? 'Invalid JSON backup file.'
          : 'অবৈধ JSON ব্যাকআপ ফাইল।';
      setJsonFeedback({ok: false, text: msg});
      onLog('error', `Profile JSON import failed: ${msg}`, `JSON ইমপোর্ট ব্যর্থ: ${msg}`);
    }
  };

  const focusEditProfile = (profileId: string) => {
    onSelectProfile(profileId);
    setPendingDeleteId(null);
    window.setTimeout(() => {
      labelInputRef.current?.focus();
      labelInputRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
    }, 40);
  };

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
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBulkPdfOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/45 bg-cyan-500/12 hover:bg-cyan-500/20 px-3 py-2 text-xs font-bold text-cyan-800 dark:text-cyan-200 cursor-pointer whitespace-nowrap"
          >
            <FolderUp className="h-3.5 w-3.5 shrink-0" />
            <span>{lang === 'en' ? 'Bulk Drop PDFs' : 'বাল্ক PDF ড্রপ'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportProfilesJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{lang === 'en' ? 'Export JSON' : 'JSON এক্সপোর্ট'}</span>
          </button>
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap">
            <Upload className="h-3.5 w-3.5" />
            <span>{lang === 'en' ? 'Import JSON' : 'JSON ইমপোর্ট'}</span>
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                handleImportProfilesJson(e.target.files?.[0] || null);
                e.target.value = '';
              }}
            />
          </label>
          <button
            type="button"
            onClick={onAddProfile}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-4 py-2 text-xs md:text-sm font-semibold text-white dark:text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>{t.addProfile}</span>
          </button>
        </div>
      </div>

      {jsonFeedback && (
        <div
          className={`rounded-lg border px-3.5 py-2 flex items-center justify-between gap-2 text-xs ${
            jsonFeedback.ok
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {jsonFeedback.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{jsonFeedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setJsonFeedback(null)}
            className="p-0.5 hover:opacity-75 cursor-pointer"
            aria-label="Close"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {cloudSync && <CloudProfileSyncBar lang={lang} sync={cloudSync} />}

      {/* Main Split: Profile List + Editor (or Empty State when no real profiles exist) */}
      {realProfiles.length === 0 ? (
        <section className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-6 py-12 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <User className="h-6 w-6" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {lang === 'en' ? 'No applicant profiles yet' : 'এখনো কোনো প্রোফাইল যোগ করা হয়নি'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {lang === 'en'
                ? 'Start clean by creating a real applicant profile or dropping IVAC webfile PDFs in bulk. For testing, use the dedicated Demo Test menu.'
                : 'আসল আবেদনকারীর প্রোফাইল তৈরি করুন অথবা একসাথে অনেকগুলো IVAC PDF ড্রপ করে শুরু করুন। টেস্টিংয়ের জন্য আলাদা "ডেমো টেস্ট" মেনু ব্যবহার করুন।'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onAddProfile}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-4 py-2 text-xs font-bold text-white dark:text-slate-950 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{t.addProfile}</span>
            </button>
            <button
              type="button"
              onClick={() => setBulkPdfOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/45 bg-cyan-500/12 hover:bg-cyan-500/20 px-4 py-2 text-xs font-bold text-cyan-800 dark:text-cyan-200 transition-colors cursor-pointer"
            >
              <FolderUp className="h-4 w-4" />
              <span>{lang === 'en' ? 'Bulk Drop PDFs' : 'বাল্ক PDF ড্রপ'}</span>
            </button>
          </div>
        </section>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Searchable Unlimited Profiles List */}
        <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] overflow-hidden">
          <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0A1320]">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === 'en'
                    ? 'Search label, name, phone, mission...'
                    : 'লেবেল, নাম, ফোন বা মিশন খুঁজুন...'
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#070E17] pl-8 pr-7 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {/* Priority Tag Filter Strip */}
            <div className="mt-2 flex flex-wrap items-center gap-1">
              {(
                [
                  {id: 'all' as const, en: 'All', bn: 'সব'},
                  {id: 'urgent' as const, en: 'Urgent', bn: 'জরুরি'},
                  {id: 'medical' as const, en: 'Medical', bn: 'মেডিকেল'},
                  {id: 'family' as const, en: 'Family', bn: 'ফ্যামিলি'},
                  {id: 'tourist' as const, en: 'Tourist', bn: 'ট্যুরিস্ট'},
                ] as const
              ).map((chip) => {
                const activeChip = tagFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setTagFilter(chip.id)}
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      activeChip
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#070E17] text-slate-600 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-500'
                    }`}
                  >
                    {lang === 'en' ? chip.en : chip.bn}{' '}
                    <span className="font-mono opacity-75">{tagCounts[chip.id]}</span>
                  </button>
                );
              })}
            </div>
            {/* Health Quick Filters: Needs Fix / Expired PDF / Cookie Issue */}
            {(healthCounts.needsFix > 0 || healthFilter !== 'all') && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                {(
                  [
                    {
                      id: 'needs_fix' as const,
                      en: 'Needs Fix',
                      bn: 'তথ্য বাকি',
                      count: healthCounts.needsFix,
                      activeCls: 'border-amber-500 bg-amber-500/18 text-amber-800 dark:text-amber-200',
                    },
                    {
                      id: 'expired_pdf' as const,
                      en: 'PDF 25d+',
                      bn: 'পুরোনো PDF',
                      count: healthCounts.expiredPdf,
                      activeCls: 'border-rose-500 bg-rose-500/18 text-rose-700 dark:text-rose-200',
                    },
                    {
                      id: 'cookie_issue' as const,
                      en: 'Cookie Issue',
                      bn: 'কুকি সমস্যা',
                      count: healthCounts.cookieIssue,
                      activeCls: 'border-cyan-500 bg-cyan-500/18 text-cyan-800 dark:text-cyan-200',
                    },
                  ] as const
                ).map((chip) => {
                  const isActive = healthFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setHealthFilter(isActive ? 'all' : chip.id)}
                      className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        isActive
                          ? chip.activeCls
                          : chip.count > 0
                          ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#070E17] text-slate-700 dark:text-slate-300 hover:border-amber-400'
                          : 'border-slate-200/70 dark:border-slate-800 bg-transparent text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {lang === 'en' ? chip.en : chip.bn}{' '}
                      <span className="font-mono opacity-80">{chip.count}</span>
                    </button>
                  );
                })}
                {healthFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setHealthFilter('all')}
                    className="text-[10px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 px-1 cursor-pointer"
                  >
                    {lang === 'en' ? 'Clear' : 'রিসেট'}
                  </button>
                )}
              </div>
            )}
            <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400 px-0.5">
              <span>
                {filteredProfiles.length}/{realProfiles.length}{' '}
                {lang === 'en' ? 'profiles' : 'টি প্রোফাইল'}
              </span>
              <button
                type="button"
                onClick={() => setSortUrgentFirst((prev) => !prev)}
                className={`text-[10px] font-sans font-semibold cursor-pointer transition-colors ${
                  sortUrgentFirst
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                {sortUrgentFirst
                  ? lang === 'en'
                    ? 'Priority Sort: ON'
                    : 'অগ্রাধিকার সাজানো: চালু'
                  : lang === 'en'
                  ? 'Priority Sort: OFF'
                  : 'অগ্রাধিকার সাজানো: বন্ধ'}
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {realProfiles.length === 0 && !searchQuery && (
              <div className="p-4 text-center space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'en'
                    ? 'No real profile uploaded yet. Click "+ New Profile" or "Bulk PDF Upload" above.'
                    : 'এখনো কোনো প্রোফাইল আপলোড করা নেই। উপরের "নতুন প্রোফাইল" বা "বাল্ক PDF আপলোড" ব্যবহার করুন।'}
                </p>
              </div>
            )}
            {filteredProfiles.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {lang === 'en'
                  ? 'No matching profiles found.'
                  : 'খোঁজার সাথে কোনো প্রোফাইল মেলেনি।'}
              </p>
            ) : (
              filteredProfiles.map((p) => {
                const active = p.id === activeProfile.id;
                const isDemoRow = Boolean(p.isDemo || p.id === DEMO_PROFILE_ID);
                const confirmingDelete = pendingDeleteId === p.id;
                const mission = IVAC_MISSIONS.find((m) => m.id === p.missionId);
                const pdfReady = p.webfiles.filter((w) => w.status === 'uploaded').length;
                const pdfTotal = p.webfiles.filter((w) => Boolean(w.fileName)).length;
                const rowContent = (
                  <div
                    onClick={() => {
                      onSelectProfile(p.id);
                      if (pendingDeleteId && pendingDeleteId !== p.id) {
                        setPendingDeleteId(null);
                      }
                    }}
                    className={`cursor-pointer transition-all duration-300 ease-out ${
                      isDemoRow
                        ? `rounded-xl border-2 p-3.5 ${
                            active
                              ? 'border-violet-500 dark:border-violet-400 bg-violet-500/12 dark:bg-violet-500/15 shadow-xs'
                              : 'border-violet-500/50 dark:border-violet-400/45 bg-violet-50/55 dark:bg-violet-950/25 hover:border-violet-500/80'
                          }`
                        : `p-4 ${
                            active
                              ? 'bg-emerald-500/8 dark:bg-emerald-500/12 inset-shadow-xs'
                              : 'hover:bg-slate-50/90 dark:hover:bg-slate-800/50 hover:pl-4.5'
                          }`
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {(p.isDemo || p.id === DEMO_PROFILE_ID) && (
                            <span className="rounded border border-violet-500/45 bg-violet-500/15 px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase leading-none text-violet-700 dark:text-violet-300 shrink-0">
                              DEMO
                            </span>
                          )}
                          {!(p.isDemo || p.id === DEMO_PROFILE_ID) && (() => {
                            const pTag = resolveProfilePriorityTag(p);
                            if (pTag === 'normal') return null;
                            const meta = PRIORITY_TAG_META[pTag];
                            return (
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase leading-none shrink-0 ${meta.badgeClass}`}
                              >
                                {lang === 'en' ? meta.labelEn : meta.labelBn}
                              </span>
                            );
                          })()}
                          {!(p.isDemo || p.id === DEMO_PROFILE_ID) && (() => {
                            const maxAge = p.webfiles
                              .filter((w) => Boolean(w.fileName || w.fileId))
                              .reduce<number | null>((acc, w) => {
                                const age = getPdfSlotAgeDays(
                                  w.uploadedAt,
                                  w.extractedApplicant?.extractedAt || p.extractedApplicant?.extractedAt,
                                  otpTimerNow
                                );
                                if (age === null) return acc;
                                return acc === null ? age : Math.max(acc, age);
                              }, null);
                            if (maxAge === null || maxAge < 25) return null;
                            return (
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[9px] font-mono font-bold leading-none shrink-0 ${
                                  maxAge > 30
                                    ? 'border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                    : 'border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                }`}
                                title={
                                  lang === 'en'
                                    ? 'IVAC rejects webfile PDFs older than 30 days'
                                    : '৩০ দিনের পুরোনো Webfile PDF IVAC বাতিল করে'
                                }
                              >
                                {maxAge > 30
                                  ? lang === 'en'
                                    ? `PDF ${maxAge}d!`
                                    : `PDF ${maxAge}দিন!`
                                  : lang === 'en'
                                  ? `PDF ${maxAge}d`
                                  : `PDF ${maxAge}দিন`}
                              </span>
                            );
                          })()}
                          {!isDemoRow && pinnedSet.has(p.id) && (
                            <Pin
                              className="h-3 w-3 text-amber-500 fill-amber-500/80 shrink-0"
                              aria-label={lang === 'en' ? 'Pinned profile' : 'পিন করা প্রোফাইল'}
                            />
                          )}
                          <span className={`font-semibold text-sm truncate ${active ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-900 dark:text-slate-100'}`}>
                            {p.label}
                          </span>
                          {!(p.isDemo || p.id === DEMO_PROFILE_ID) && cloudSync?.canSync && (
                            cloudSync.cloudSyncedIds.includes(p.id) ? (
                              <span
                                className="inline-flex items-center gap-0.5 rounded border border-sky-500/40 bg-sky-500/12 px-1.5 py-0.5 text-[9px] font-bold uppercase leading-none text-sky-700 dark:text-sky-300 shrink-0"
                                title={
                                  lang === 'en'
                                    ? 'Synced to your private cloud across PCs'
                                    : 'আপনার প্রাইভেট ক্লাউডে সিঙ্ক আছে'
                                }
                              >
                                <Cloud className="h-2.5 w-2.5 shrink-0" />
                                <span>{lang === 'en' ? 'Cloud' : 'ক্লাউড'}</span>
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center gap-0.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 px-1.5 py-0.5 text-[9px] font-semibold uppercase leading-none text-slate-600 dark:text-slate-400 shrink-0"
                                title={
                                  lang === 'en'
                                    ? 'Stored locally only — click Sync to upload to Cloud'
                                    : 'শুধু এই পিসিতে আছে — ক্লাউডে পাঠাতে সিঙ্ক বাটনে ক্লিক করুন'
                                }
                              >
                                <CloudOff className="h-2.5 w-2.5 shrink-0" />
                                <span>{lang === 'en' ? 'Local' : 'লোকাল'}</span>
                              </span>
                            )
                          )}
                        </div>
                        {pdfTotal === 0 && (
                          <>
                            <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                              {p.applicantName || (lang === 'en' ? 'Unnamed applicant' : 'নাম দেওয়া হয়নি')}
                            </p>
                            <p className="mt-0.5 flex items-center gap-1 text-[11px] font-mono font-semibold tabular-nums text-cyan-700 dark:text-cyan-300 truncate">
                              <Smartphone className="h-3 w-3 shrink-0 text-cyan-600 dark:text-cyan-400" />
                              <span className="truncate">
                                {(p.phone || p.extractedApplicant?.mobileNo || '').trim() ||
                                  (lang === 'en' ? 'No mobile number' : 'মোবাইল নম্বর নেই')}
                              </span>
                            </p>
                          </>
                        )}
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {lang === 'en' ? mission?.nameEn : mission?.nameBn} · {p.preferredDates.length} {lang === 'en' ? 'dates' : 'তারিখ'} · {pdfReady}/{pdfTotal || 4} PDF
                        </p>
                        {pdfTotal > 0 && (() => {
                          const rowProg = computeWebfileProgress(p, otpTimerNow);
                          return (
                            <div className="mt-1.5 flex items-center gap-1.5">
                              <div className="h-1.5 flex-1 max-w-[140px] rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
                                {rowProg.segments.uploadedPct > 0 && (
                                  <div
                                    className="h-full bg-emerald-500 transition-all duration-300"
                                    style={{width: `${rowProg.segments.uploadedPct}%`}}
                                  />
                                )}
                                {rowProg.segments.uploadingPct > 0 && (
                                  <div
                                    className="h-full bg-cyan-500 animate-pulse transition-all duration-300"
                                    style={{width: `${rowProg.segments.uploadingPct}%`}}
                                  />
                                )}
                                {rowProg.segments.retryingPct > 0 && (
                                  <div
                                    className="h-full bg-amber-500 animate-pulse transition-all duration-300"
                                    style={{width: `${rowProg.segments.retryingPct}%`}}
                                  />
                                )}
                                {rowProg.segments.failedPct > 0 && (
                                  <div
                                    className="h-full bg-rose-500 transition-all duration-300"
                                    style={{width: `${rowProg.segments.failedPct}%`}}
                                  />
                                )}
                              </div>
                              <span className="font-mono text-[9px] font-bold tabular-nums text-slate-500 dark:text-slate-400">
                                {rowProg.percent}%
                              </span>
                              {rowProg.primaryDiagnostic && (
                                <WebfileErrorTooltip
                                  lang={lang}
                                  diagnostic={rowProg.primaryDiagnostic}
                                  align="left"
                                  placement="bottom"
                                  onRetry={
                                    rowProg.failedCount > 0
                                      ? () => onRunPdfUploadQueue(p.id, true)
                                      : undefined
                                  }
                                >
                                  <span
                                    className={`inline-flex items-center gap-0.5 font-mono text-[9px] font-bold ${
                                      rowProg.primaryDiagnostic.severity === 'error'
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : 'text-amber-700 dark:text-amber-400'
                                    }`}
                                  >
                                    <AlertCircle className="h-3 w-3 shrink-0" />
                                    <span>{rowProg.primaryDiagnostic.code}</span>
                                  </span>
                                </WebfileErrorTooltip>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        {!(p.isDemo || p.id === DEMO_PROFILE_ID) && cloudSync?.canSync && (
                          cloudSync.cloudSyncedIds.includes(p.id) ? (
                            <button
                              type="button"
                              disabled={cloudSync.busy}
                              onClick={() => cloudSync.onRemoveProfileFromCloud(p.id)}
                              className="p-1.5 rounded-md text-sky-600 dark:text-sky-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-500/10 disabled:opacity-45 cursor-pointer"
                              title={
                                lang === 'en'
                                  ? 'Remove from Cloud (keep locally on this PC)'
                                  : 'ক্লাউড থেকে সরান (এই পিসিতে থাকবে)'
                              }
                              aria-label={`Remove ${p.label} from cloud`}
                            >
                              <CloudOff className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={cloudSync.busy}
                              onClick={() => cloudSync.onSyncProfile(p.id)}
                              className="p-1.5 rounded-md text-slate-500 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-500/10 disabled:opacity-45 cursor-pointer"
                              title={
                                lang === 'en'
                                  ? 'Sync this profile to Cloud now'
                                  : 'এই প্রোফাইলটি এখনই ক্লাউডে সিঙ্ক করুন'
                              }
                              aria-label={`Sync ${p.label} to cloud`}
                            >
                              <CloudUpload className="h-3.5 w-3.5" />
                            </button>
                          )
                        )}
                        {!(p.isDemo || p.id === DEMO_PROFILE_ID) && (
                          <button
                            type="button"
                            onClick={() => setPinnedIds(togglePinnedProfileId(p.id))}
                            className={`p-1.5 rounded-md cursor-pointer ${
                              pinnedSet.has(p.id)
                                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 hover:bg-amber-500/25'
                                : 'text-slate-400 hover:text-amber-600 dark:hover:text-amber-300 hover:bg-amber-500/10'
                            }`}
                            title={
                              pinnedSet.has(p.id)
                                ? lang === 'en'
                                  ? 'Unpin from top'
                                  : 'টপ থেকে আনপিন করুন'
                                : lang === 'en'
                                ? 'Pin to top'
                                : 'টপে পিন করুন'
                            }
                            aria-label={pinnedSet.has(p.id) ? `Unpin ${p.label}` : `Pin ${p.label}`}
                          >
                            <Pin className={`h-3.5 w-3.5 ${pinnedSet.has(p.id) ? 'fill-current' : ''}`} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => focusEditProfile(p.id)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-cyan-600 dark:hover:text-cyan-400 hover:bg-cyan-500/10 cursor-pointer"
                          title={lang === 'en' ? 'Edit Profile' : 'প্রোফাইল এডিট'}
                          aria-label={`Edit ${p.label}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {!(p.isDemo || p.id === DEMO_PROFILE_ID) && (
                          <button
                            type="button"
                            onClick={() => onDuplicateProfile(p.id)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 cursor-pointer"
                            title={t.duplicate}
                            aria-label={`Clone ${p.label}`}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {!(p.isDemo || p.id === DEMO_PROFILE_ID) && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingDeleteId((prev) => (prev === p.id ? null : p.id))
                            }
                            className={`p-1.5 rounded-md cursor-pointer ${
                              confirmingDelete
                                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                : 'text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10'
                            }`}
                            title={t.delete}
                            aria-label={`Delete ${p.label}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Single unified Uploaded PDFs block with photo + details (no duplicate header photo/info) */}
                    {pdfTotal > 0 && (
                      <div className="mt-2 pt-2 border-t border-slate-200/80 dark:border-slate-800/80 space-y-1.5">
                        {p.webfiles
                          .filter((w) => Boolean(w.fileName))
                          .map((w) => {
                            const info =
                              w.extractedApplicant ||
                              (p.extractedApplicant?.sourceSlotIndex === w.slotIndex
                                ? p.extractedApplicant
                                : null);
                            const matchedVisa = info ? matchProfileFieldsFromApplicant(info) : null;
                            const visaBadge = info?.visaCategory
                              ? lang === 'bn' && matchedVisa?.visaLabelBn
                                ? matchedVisa.visaLabelBn
                                : matchedVisa?.visaLabelEn || info.visaCategory
                              : null;
                            const displayMobile =
                              info?.mobileNo || (w.slotIndex === 0 ? p.phone : '');
                            return (
                              <div
                                key={w.slotIndex}
                                className="rounded-md border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-[#070E17]/80 px-2 py-1.5 text-[10px] flex items-start gap-2"
                              >
                                <div className="w-10 h-12 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-[#0B1320] overflow-hidden shrink-0 flex items-center justify-center">
                                  {info?.photoDataUrl ? (
                                    <img
                                      src={info.photoDataUrl}
                                      alt={info.fullName || w.fileName || `PDF #${w.slotIndex + 1}`}
                                      className="h-full w-full object-cover object-top"
                                    />
                                  ) : (
                                    <User className="h-4 w-4 text-slate-400 dark:text-slate-600" />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex items-center justify-between gap-1.5 min-w-0">
                                    <div className="flex items-center gap-1 min-w-0">
                                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                                        PDF #{w.slotIndex + 1}
                                      </span>
                                      <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                        {info?.fullName || (w.slotIndex === 0 ? p.applicantName : '') || w.fileName}
                                      </span>
                                    </div>
                                    {visaBadge && (
                                      <span className="shrink-0 rounded bg-emerald-500/12 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 dark:text-emerald-300 leading-none">
                                        {visaBadge}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[9.5px] text-slate-600 dark:text-slate-400 tabular-nums">
                                    {info?.bgdrNo && <span>{info.bgdrNo}</span>}
                                    {info?.passportNo && <span>PP: {info.passportNo}</span>}
                                    {displayMobile && (
                                      <span className="text-cyan-700 dark:text-cyan-300 font-semibold">
                                        {displayMobile}
                                      </span>
                                    )}
                                    {info?.email && <span className="truncate max-w-[165px]">{info.email}</span>}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}

                    {confirmingDelete && !(p.isDemo || p.id === DEMO_PROFILE_ID) && (
                      <div
                        className="mt-2.5 rounded-lg border border-rose-500/40 bg-rose-500/8 p-2.5 space-y-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <p className="text-[11px] text-rose-700 dark:text-rose-300 leading-snug">
                          {lang === 'en'
                            ? `Delete "${p.label}" and clear its ${pdfTotal} attached PDF(s)?`
                            : `"${p.label}" ও সংযুক্ত ${pdfTotal}টি PDF স্থায়ীভাবে মুছবেন?`}
                        </p>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(null)}
                            className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            {lang === 'en' ? 'Cancel' : 'বাতিল'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPendingDeleteId(null);
                              onDeleteProfile(p.id);
                            }}
                            className="rounded bg-rose-600 hover:bg-rose-500 px-2 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
                          >
                            {lang === 'en' ? 'Confirm Delete' : 'ডিলিট নিশ্চিত'}
                          </button>
                        </div>
                      </div>
                    )}
                {p.lastConfirmed && (
                  <div
                    className="mt-2.5 pt-2.5 border border-emerald-500/35 rounded-lg bg-emerald-50/75 dark:bg-emerald-950/35 px-2.5 py-2 space-y-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 min-w-0">
                        <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                          <span className="stage-dot-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
                          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-500 status-led-glow-green" />
                        </span>
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate font-mono">
                          {p.lastConfirmed.date} · {p.lastConfirmed.paymentProvider.toUpperCase()} ·{' '}
                          {p.lastConfirmed.refId}
                        </span>
                      </div>
                      {p.lastConfirmed.autoDownloadedAt && (
                        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800 dark:text-emerald-200 shrink-0">
                          {lang === 'en' ? 'Auto-Saved' : 'অটো সেভ'}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onDownloadSlip(p)}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-2.5 py-1 text-[10px] font-bold text-white dark:text-slate-950 shadow-xs cursor-pointer transition-colors"
                      >
                        <Download className="h-3 w-3" />
                        <span>{lang === 'en' ? 'Download' : 'ডাউনলোড'}</span>
                      </button>
                      {onPrintSlip && (
                        <button
                          type="button"
                          onClick={() => onPrintSlip(p)}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-white/90 dark:bg-[#0D1624] hover:bg-emerald-100 dark:hover:bg-emerald-900/40 px-2.5 py-1 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 cursor-pointer transition-colors"
                          title={lang === 'en' ? 'Print Payment Slip' : 'পেমেন্ট স্লিপ প্রিন্ট'}
                        >
                          <Printer className="h-3 w-3" />
                          <span>{lang === 'en' ? 'Print' : 'প্রিন্ট'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onShareSlip(p)}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-white/90 dark:bg-[#0D1624] hover:bg-emerald-100 dark:hover:bg-emerald-900/40 px-2.5 py-1 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 cursor-pointer transition-colors"
                        title={lang === 'en' ? 'Share Payment Slip' : 'পেমেন্ট স্লিপ শেয়ার'}
                      >
                        <Share2 className="h-3 w-3" />
                        <span>{lang === 'en' ? 'Share' : 'শেয়ার'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
                );

                return <div key={p.id}>{rowContent}</div>;
              })
            )}
          </div>
        </aside>

        {/* Right: Active Profile Settings + 4 PDFs */}
        <div className="lg:col-span-8 space-y-6">

          {/* Prominent Downloaded Payment Slip Bar on Active Profile */}
          {activeProfile.lastConfirmed && (
            <div className="rounded-xl border-2 border-emerald-500/50 bg-emerald-50/85 dark:bg-emerald-950/35 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                    <span>
                      {lang === 'en'
                        ? 'Payment Slip Downloaded & Ready'
                        : 'পেমেন্ট স্লিপ ডাউনলোড সম্পন্ন ও প্রস্তুত'}
                    </span>
                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[11px]">
                      {activeProfile.lastConfirmed.refId}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-emerald-800/85 dark:text-emerald-300/85 truncate">
                    {activeProfile.lastConfirmed.date} · {activeProfile.lastConfirmed.timeSlot} ·{' '}
                    {activeProfile.lastConfirmed.paymentProvider.toUpperCase()}
                    {activeProfile.lastConfirmed.downloadedSlipFileName
                      ? ` · ${activeProfile.lastConfirmed.downloadedSlipFileName}`
                      : ''}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onDownloadSlip(activeProfile)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-3 py-1.5 text-xs font-bold text-white dark:text-slate-950 shadow-xs cursor-pointer transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{lang === 'en' ? 'Download Slip' : 'ডাউনলোড'}</span>
                </button>
                {onPrintSlip && (
                  <button
                    type="button"
                    onClick={() => onPrintSlip(activeProfile)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/45 bg-white dark:bg-[#0D1624] hover:bg-emerald-100 dark:hover:bg-emerald-900/40 px-3 py-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300 cursor-pointer transition-colors"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>{lang === 'en' ? 'Print' : 'প্রিন্ট'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onShareSlip(activeProfile)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/45 bg-white dark:bg-[#0D1624] hover:bg-emerald-100 dark:hover:bg-emerald-900/40 px-3 py-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300 cursor-pointer transition-colors"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>{lang === 'en' ? 'Share' : 'শেয়ার'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Core Identity & Mission */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 md:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'en' ? 'Profile Details & Mission Auto-Selection' : 'প্রোফাইল তথ্য ও স্বয়ংক্রিয় মিশন নির্বাচন'}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-mono font-bold tabular-nums text-cyan-800 dark:text-cyan-200">
                  <Smartphone className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
                  <span>
                    {(activeProfile.phone || activeProfile.extractedApplicant?.mobileNo || '').trim() ||
                      (lang === 'en' ? 'No mobile number' : 'মোবাইল নম্বর নেই')}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#070E17] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  <span className="text-slate-500 dark:text-slate-400">
                    {lang === 'en' ? 'Label:' : 'প্রোফাইল লেবেল:'}
                  </span>
                  <span className="truncate max-w-[260px]">{activeProfile.label || (lang === 'en' ? 'Untitled' : 'নামহীন')}</span>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#070F1A]/80 px-3 py-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Tag className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{lang === 'en' ? 'Client Queue Tag:' : 'ক্লায়েন্ট অগ্রাধিকার ট্যাগ:'}</span>
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['urgent', 'medical', 'family', 'tourist', 'normal'] as ProfilePriorityTag[]).map(
                  (tagKey) => {
                    const meta = PRIORITY_TAG_META[tagKey];
                    const selected = resolveProfilePriorityTag(activeProfile) === tagKey;
                    return (
                      <button
                        key={tagKey}
                        type="button"
                        onClick={() => handleField('priorityTag', tagKey)}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition-all cursor-pointer ${
                          selected
                            ? `${meta.badgeClass} ring-1 ring-current/40`
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-slate-600 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-500'
                        }`}
                      >
                        {lang === 'en' ? meta.labelEn : meta.labelBn}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {activeDuplicateConflicts.length > 0 && (
              <div className="rounded-lg border border-rose-500/55 bg-rose-500/10 px-3 py-2.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {lang === 'en'
                      ? 'Duplicate Passport / BGDR Detected Across Profiles'
                      : 'একাধিক প্রোফাইলে একই পাসপোর্ট বা BGDR পাওয়া গেছে'}
                  </span>
                </div>
                <div className="space-y-1">
                  {activeDuplicateConflicts.map((conflict) => (
                    <div
                      key={`${conflict.kind}-${conflict.value}-${conflict.otherProfileId}`}
                      className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-rose-800 dark:text-rose-200"
                    >
                      <span>
                        <strong className="font-mono">
                          {conflict.kind === 'passport' ? 'Passport' : 'BGDR'} {conflict.value}
                        </strong>{' '}
                        {lang === 'en' ? 'also exists in:' : 'আরও আছে:'}{' '}
                        {conflict.otherProfileLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectProfile(conflict.otherProfileId)}
                        className="rounded border border-rose-500/45 bg-white dark:bg-[#0D1624] px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                      >
                        {lang === 'en'
                          ? `Open ${conflict.otherProfileLabel}`
                          : `${conflict.otherProfileLabel} দেখুন`}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeIdentityMismatches.length > 0 && (
              <div className="rounded-lg border border-rose-500/60 bg-rose-500/10 px-3 py-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {lang === 'en'
                        ? 'Upload Blocked: Passport / Date of Birth Mismatch'
                        : 'আপলোড ব্লক করা হয়েছে: পাসপোর্ট বা জন্মতারিখে গরমিল'}
                    </span>
                  </div>
                  {mainSlotApplicant && activeIdentityMismatches.some((m) => m.canAutoSyncFromPdf) && (
                    <button
                      type="button"
                      onClick={() => handleApplyApplicantToProfile(mainSlotApplicant)}
                      className="inline-flex items-center gap-1 rounded-md bg-rose-600 hover:bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>{lang === 'en' ? 'Sync from PDF' : 'PDF থেকে ঠিক করুন'}</span>
                    </button>
                  )}
                </div>
                <div className="space-y-1">
                  {activeIdentityMismatches.map((mm, idx) => (
                    <div
                      key={`${mm.field}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-rose-900 dark:text-rose-200"
                    >
                      <span>{lang === 'en' ? mm.reasonEn : mm.reasonBn}</span>
                      <span className="font-mono text-[10px] tabular-nums text-rose-700 dark:text-rose-300">
                        {lang === 'en' ? 'Profile:' : 'প্রোফাইল:'} {mm.profileValue} · PDF: {mm.pdfValue}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!isDemoActive && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#070F1A]/80 px-3 py-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <Wallet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      {lang === 'en'
                        ? 'Agency Client Billing & Operator (BDT ৳)'
                        : 'ক্লায়েন্ট ফি, জমা, বাকি ও অপারেটর (৳)'}
                    </span>
                  </span>
                  {(() => {
                    const fee = Math.max(0, Number(activeProfile.serviceFeeBdt) || 0);
                    const paid = Math.max(0, Number(activeProfile.paidAmountBdt) || 0);
                    const due = Math.max(0, fee - paid);
                    return (
                      <span
                        className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                          due > 0
                            ? 'border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-300'
                            : fee > 0
                            ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {due > 0
                          ? `${lang === 'en' ? 'Due' : 'বাকি'}: ৳${due.toLocaleString()}`
                          : fee > 0
                          ? lang === 'en'
                            ? 'Fully Paid ✓'
                            : 'সম্পূর্ণ পরিশোধিত ✓'
                          : lang === 'en'
                          ? 'No fee set'
                          : 'ফি দেওয়া হয়নি'}
                      </span>
                    );
                  })()}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {lang === 'en' ? 'Total Fee (৳)' : 'মোট ফি (৳)'}
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={50}
                      value={activeProfile.serviceFeeBdt ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        handleField('serviceFeeBdt', raw === '' ? undefined : Math.max(0, Number(raw) || 0));
                      }}
                      placeholder="1500"
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {lang === 'en' ? 'Paid Advance (৳)' : 'জমা (৳)'}
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={50}
                      value={activeProfile.paidAmountBdt ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        handleField('paidAmountBdt', raw === '' ? undefined : Math.max(0, Number(raw) || 0));
                      }}
                      placeholder="500"
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {lang === 'en' ? 'Billing Note' : 'হিসাব নোট'}
                    </span>
                    <input
                      type="text"
                      value={activeProfile.billingNote || ''}
                      onChange={(e) => handleField('billingNote', e.target.value || undefined)}
                      placeholder={lang === 'en' ? 'e.g. bKash advance' : 'যেমন: বিকাশে জমা'}
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {lang === 'en' ? 'Assigned Operator' : 'অপারেটর / স্টাফ'}
                    </span>
                    <input
                      type="text"
                      value={activeProfile.assignedOperator || ''}
                      onChange={(e) => handleField('assignedOperator', e.target.value || undefined)}
                      placeholder={lang === 'en' ? 'e.g. Rasel' : 'যেমন: রাসেল'}
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </label>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'en' ? 'Profile Label' : 'প্রোফাইল লেবেল'}
                </span>
                <input
                  ref={labelInputRef}
                  type="text"
                  value={activeProfile.label}
                  onChange={(e) => handleField('label', e.target.value)}
                  placeholder={lang === 'en' ? 'e.g. Dhaka Family 1' : 'যেমন: ঢাকা ফ্যামিলি ১'}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </label>

              <div className="space-y-1.5">
                <label
                  htmlFor={`applicant-name-${activeProfile.id}`}
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  {lang === 'en' ? 'Main Applicant Full Name' : 'মেইন আবেদনকারীর পূর্ণ নাম'}
                </label>
                <div className="flex items-stretch rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] focus-within:border-emerald-500 overflow-hidden transition-colors">
                  {mainSlotApplicant?.photoDataUrl && (
                    <div className="shrink-0 flex items-center pl-1.5 pr-0.5 py-1 bg-slate-50 dark:bg-[#070E17]">
                      <img
                        src={mainSlotApplicant.photoDataUrl}
                        alt={activeProfile.applicantName || 'Applicant'}
                        className="h-7 w-6 rounded object-cover object-top border border-emerald-500/40"
                      />
                    </div>
                  )}
                  <input
                    id={`applicant-name-${activeProfile.id}`}
                    type="text"
                    value={activeProfile.applicantName}
                    onChange={(e) => handleField('applicantName', e.target.value)}
                    placeholder={
                      lang === 'en'
                        ? 'Enter name or upload PDF'
                        : 'নাম লিখুন বা PDF আপলোড দিন'
                    }
                    className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                  <label
                    className={`shrink-0 inline-flex items-center gap-1.5 border-l border-slate-300 dark:border-slate-700 px-3 text-xs font-semibold transition-colors select-none ${
                      isDemoActive
                        ? 'bg-slate-200/70 dark:bg-slate-800/70 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                        : isMainPdfExtracting
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 cursor-wait'
                        : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 cursor-pointer'
                    }`}
                    title={
                      isDemoActive
                        ? lang === 'en'
                          ? 'Real PDF upload is disabled on Demo Sandbox Profile'
                          : 'ডেমো প্রোফাইলে আসল PDF আপলোড বন্ধ রাখা হয়েছে'
                        : lang === 'en'
                        ? 'Upload Main Person PDF to auto-fill the form'
                        : 'মেইন পারসনের PDF আপলোড করে ফর্ম স্বয়ংক্রিয়ভাবে পূরণ করুন'
                    }
                  >
                    {isMainPdfExtracting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                    ) : (
                      <FileUp className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="whitespace-nowrap">
                      {isMainPdfExtracting
                        ? lang === 'en'
                          ? 'Reading...'
                          : 'পড়া হচ্ছে...'
                        : lang === 'en'
                        ? 'Upload PDF #1'
                        : 'PDF #1 আপলোড'}
                    </span>
                    <input
                      ref={mainPdfInputRef}
                      type="file"
                      accept=".pdf,application/pdf"
                      className="hidden"
                      disabled={isMainPdfExtracting || isDemoActive}
                      onChange={(e) => {
                        handlePdfPick(0, e.target.files?.[0] || null);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                {mainPdfError ? (
                  <p className="flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-400">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span className="truncate">{mainPdfError}</span>
                  </p>
                ) : mainSlotApplicant ? (
                  <p className="flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                    <span className="truncate">
                      {lang === 'en'
                        ? `Auto-filled from PDF #1${mainSlotApplicant.bgdrNo ? ` (${mainSlotApplicant.bgdrNo})` : ''}`
                        : `PDF #1 থেকে স্বয়ংক্রিয়ভাবে পূরণ হয়েছে${mainSlotApplicant.bgdrNo ? ` (${mainSlotApplicant.bgdrNo})` : ''}`}
                    </span>
                  </p>
                ) : null}
              </div>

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
                  name="applicant_contact_email"
                  autoComplete="off"
                  value={activeProfile.email}
                  onChange={(e) => handleField('email', e.target.value)}
                  onInput={(e) => handleField('email', (e.currentTarget as HTMLInputElement).value)}
                  placeholder="applicant@example.com"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'en'
                    ? 'IVAC Sign-In Password (Auto-Fill on Login)'
                    : 'IVAC সাইন-ইন পাসওয়ার্ড (লগইনে অটো ফিলাপ)'}
                </span>
                <div className="relative">
                  <input
                    type={showPortalPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={activeProfile.portalPassword || ''}
                    onChange={(e) => handleField('portalPassword', e.target.value)}
                    onInput={(e) => handleField('portalPassword', (e.currentTarget as HTMLInputElement).value)}
                    placeholder={
                      lang === 'en'
                        ? 'Password for appointment.ivacbd.com/signin'
                        : 'appointment.ivacbd.com/signin পাসওয়ার্ড'
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] pl-3 pr-9 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPortalPassword((prev) => !prev)}
                    aria-label={showPortalPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPortalPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'en' ? 'Date of Birth' : 'জন্মতারিখ'}
                </span>
                <input
                  type="date"
                  value={
                    activeProfile.dateOfBirth ||
                    normalizeDateToIso(mainSlotApplicant?.dateOfBirth) ||
                    ''
                  }
                  onChange={(e) => handleField('dateOfBirth', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
                {mainSlotApplicant?.dateOfBirth && (
                  <span className="block text-[10px] text-emerald-700 dark:text-emerald-400 font-mono truncate">
                    {lang === 'en' ? 'PDF detected:' : 'PDF থেকে প্রাপ্ত:'}{' '}
                    <strong>{mainSlotApplicant.dateOfBirth}</strong>
                  </span>
                )}
              </label>

              <div className="space-y-2 md:col-span-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#070F1A]/80 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {lang === 'en'
                      ? 'Sign-In OTP (Auto / Manual) · Live SMS Expiry & Resend'
                      : 'সাইন-ইন OTP (অটো / ম্যানুয়াল) · লাইভ SMS মেয়াদ ও রিসেন্ড'}
                  </span>
                  <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                    {lang === 'en'
                      ? 'Auto-fills & Signs In on Live IVAC Page'
                      : 'OTP এলে বা দিলে লাইভ পেজে অটো সাইন-ইন হবে'}
                  </span>
                </div>

                <ProfileOtpTimerBar
                  lang={lang}
                  profileLabel={activeProfile.label}
                  autoFillOtp={activeProfile.autoFillOtp !== false}
                  isTimerTarget={
                    Boolean(liveOtpTimer?.active) &&
                    (!liveOtpTimer?.profileId || liveOtpTimer.profileId === activeProfile.id)
                  }
                  liveOtpTimer={liveOtpTimer}
                  otpTimerNow={otpTimerNow}
                  onToggleOtpMode={(nextAuto) => handleField('autoFillOtp', nextAuto)}
                  onResendOtp={
                    onResendProfileOtp ? () => onResendProfileOtp(activeProfile.id) : undefined
                  }
                />

                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={activeProfileState?.loginOtp || ''}
                      onChange={(e) =>
                        onUpdateProfileOtp?.(activeProfile.id, e.target.value, false)
                      }
                      onKeyDown={(e) => {
                        if (
                          e.key === 'Enter' &&
                          (activeProfileState?.loginOtp || '').length >= 4 &&
                          onUpdateProfileOtp
                        ) {
                          e.preventDefault();
                          onUpdateProfileOtp(
                            activeProfile.id,
                            activeProfileState?.loginOtp || '',
                            true
                          );
                        }
                      }}
                      placeholder={
                        activeProfile.autoFillOtp === false
                          ? lang === 'en'
                            ? 'Enter OTP manually (auto-fills & signs in live)'
                            : 'ম্যানুয়ালি OTP লিখুন (লিখলেই লাইভ পেজে অটো সাইন-ইন)'
                          : lang === 'en'
                          ? 'Auto-filled from Android Webhook or type manually'
                          : 'Android Webhook থেকে অটো আসবে অথবা হাতে লিখুন'
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-3 py-2 pr-9 text-sm font-mono font-bold tracking-widest tabular-nums text-slate-900 dark:text-slate-100 placeholder:tracking-normal placeholder:font-normal focus:border-emerald-500 focus:outline-none"
                    />
                    {(activeProfileState?.loginOtp || '').length >= 4 && onUpdateProfileOtp && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateProfileOtp(
                            activeProfile.id,
                            activeProfileState?.loginOtp || '',
                            true
                          )
                        }
                        title={
                          lang === 'en'
                            ? 'Fill OTP & Sign-In on live IVAC server now'
                            : 'OTP লাইভ সার্ভারে ফিলাপ করে এখনই সাইন-ইন করুন'
                        }
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {onHitProfileSignIn && (
                    <button
                      type="button"
                      onClick={() => onHitProfileSignIn(activeProfile.id)}
                      className="inline-flex h-[38px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 px-3 text-xs font-bold text-white shadow-xs cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <LogIn className="h-3.5 w-3.5 shrink-0" />
                      <span>{lang === 'en' ? 'Hit Sign-In' : 'সাইন-ইন হিট'}</span>
                    </button>
                  )}
                </div>
              </div>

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
                {mainSlotApplicant?.visaCategory && (
                  <span className="block text-[10px] text-emerald-700 dark:text-emerald-400 truncate">
                    {lang === 'en' ? 'PDF detected:' : 'PDF থেকে প্রাপ্ত:'}{' '}
                    <strong>{mainSlotApplicant.visaCategory}</strong>
                  </span>
                )}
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

            {/* Automation Toggles (OTP Auto/Manual is controlled cleanly inside the Sign-In OTP box above) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              {[
                {
                  key: 'autoSelectMission' as const,
                  defaultTrue: true,
                  labelEn: 'Auto-select Mission & Center',
                  labelBn: 'স্বয়ংক্রিয় মিশন ও সেন্টার নির্বাচন',
                },
                {
                  key: 'autoPdfRetry' as const,
                  defaultTrue: true,
                  labelEn: 'Auto-retry failed PDF uploads',
                  labelBn: 'ফেইল PDF অটোমেটিক পুনরায় আপলোড',
                },
                {
                  key: 'autoJumpToPayment' as const,
                  defaultTrue: true,
                  labelEn: 'Auto-jump to Payment when slot found',
                  labelBn: 'স্লট পেলে পেমেন্ট পেজে অটো-জাম্প',
                },
                {
                  key: 'smartDateRotation' as const,
                  defaultTrue: true,
                  labelEn: 'Smart Preferred-Date Auto-Rotation',
                  labelBn: 'নির্ধারিত তারিখ অটো স্মার্ট রোটেশন',
                },
                {
                  key: 'autoFailoverOnBlock' as const,
                  defaultTrue: true,
                  labelEn: 'Auto-switch next profile if blocked/failed',
                  labelBn: 'ব্যর্থ/ব্লক হলে অটো পরের প্রোফাইলে সুইচ',
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    checked={
                      item.defaultTrue
                        ? activeProfile[item.key] !== false
                        : Boolean(activeProfile[item.key])
                    }
                    onChange={(e) => handleField(item.key, e.target.checked)}
                    className="h-4 w-4 rounded accent-emerald-500"
                  />
                  <span>{lang === 'en' ? item.labelEn : item.labelBn}</span>
                </label>
              ))}
            </div>
          </section>

          {/* 4 PDF Webfile Slots: Main PDF #1 (linked above) + Additional PDF #2, #3, #4 */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {t.pdfSectionTitle}
                  </h3>
                  <span className="rounded-md bg-emerald-500/12 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                    {totalSelectedPdfs}/4
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t.pdfAutoRetryNote}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={
                    isDemoActive ||
                    activeIdentityMismatches.length > 0 ||
                    totalSelectedPdfs === 0
                  }
                  title={
                    activeIdentityMismatches.length > 0
                      ? lang === 'en'
                        ? 'Fix Passport / DOB mismatch above before uploading PDFs'
                        : 'PDF আপলোডের আগে উপরের পাসপোর্ট বা জন্মতারিখ গরমিল ঠিক করুন'
                      : totalSelectedPdfs === 0
                      ? lang === 'en'
                        ? 'Attach at least one webfile PDF before starting upload'
                        : 'আপলোড শুরু করার আগে কমপক্ষে একটি Webfile PDF যুক্ত করুন'
                      : totalSelectedPdfs > 1
                      ? lang === 'en'
                        ? `Upload ${totalSelectedPdfs} webfiles sequentially with auto Confirm to Continue`
                        : `${totalSelectedPdfs}টি ওয়েবফাইল Confirm to Continue সহ সিরিয়ালি আপলোড হবে`
                      : undefined
                  }
                  onClick={() => onRunPdfUploadQueue(activeProfile.id, false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-950 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  <span>
                    {activeIdentityMismatches.length > 0
                      ? lang === 'en'
                        ? 'Upload Blocked (Mismatch)'
                        : 'আপলোড ব্লক (গরমিল)'
                      : lang === 'en'
                      ? 'Start Auto Upload'
                      : 'অটো আপলোড শুরু'}
                  </span>
                </button>
                {hasFailedPdfs && (
                  <button
                    type="button"
                    disabled={isDemoActive || activeIdentityMismatches.length > 0}
                    onClick={() => onRunPdfUploadQueue(activeProfile.id, true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{t.retryUpload}</span>
                  </button>
                )}
              </div>
            </div>

            <WebfileRetryProgressPanel
              lang={lang}
              profiles={realProfiles}
              activeProfile={activeProfile}
              nowMs={otpTimerNow}
              uploadBlocked={isDemoActive || activeIdentityMismatches.length > 0}
              onSelectProfile={onSelectProfile}
              onRunSingleProfileQueue={onRunPdfUploadQueue}
              onRunBatchQueue={onRunBatchPdfUploadQueue}
            />

            {pdfNotice && (
              <div
                className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                  pdfNotice.kind === 'error'
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                    : pdfNotice.kind === 'warn'
                    ? 'border-amber-500/45 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                    : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-800 dark:text-cyan-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{pdfNotice.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPdfNotice(null)}
                  aria-label="Dismiss"
                  className="p-0.5 hover:opacity-75 cursor-pointer shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* PDF #1 — Main Person (synced directly with the Main Applicant Full Name input above) */}
            {mainSlot && (() => {
              const statusText =
                mainSlot.status === 'uploaded'
                  ? lang === 'en' ? 'Uploaded' : 'আপলোড সম্পন্ন'
                  : mainSlot.status === 'uploading'
                  ? lang === 'en' ? 'Uploading...' : 'আপলোড হচ্ছে...'
                  : mainSlot.status === 'retrying'
                  ? lang === 'en'
                    ? `Retrying (${mainSlot.attempts}/${activeProfile.maxPdfRetries})`
                    : `পুনরায় চেষ্টা (${mainSlot.attempts}/${activeProfile.maxPdfRetries})`
                  : mainSlot.status === 'failed'
                  ? lang === 'en' ? 'Failed' : 'ব্যর্থ'
                  : mainSlot.status === 'queued'
                  ? lang === 'en' ? 'Queued' : 'অপেক্ষমান'
                  : lang === 'en' ? 'Empty slot' : 'খালি স্লট';

              return (
                <div className="rounded-lg border border-emerald-500/45 bg-emerald-500/[0.04] dark:bg-[#070E17] p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <FileText
                        className={`h-4 w-4 mt-0.5 shrink-0 ${
                          mainSlot.status === 'uploaded'
                            ? 'text-emerald-500'
                            : mainSlot.status === 'failed'
                            ? 'text-rose-500'
                            : mainSlot.status === 'retrying' || mainSlot.status === 'uploading'
                            ? 'text-amber-500'
                            : 'text-emerald-500/70'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                          <span>
                            PDF #1 · {statusText}
                          </span>
                          <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            ({lang === 'en' ? 'Main Person' : 'মেইন পারসন'})
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 font-mono">
                          {mainSlot.fileName ||
                            (lang === 'en'
                              ? 'Upload from Main Applicant Name field above'
                              : 'উপরের মেইন আবেদনকারীর পূর্ণ নামের ঘর থেকে PDF #1 আপলোড করুন')}
                        </p>
                        {mainSlot.fileSize > 0 && (
                          <p className="text-[10px] text-slate-400 tabular-nums mt-0.5">
                            {formatBytes(mainSlot.fileSize)}
                            {mainSlot.attempts > 0
                              ? ` · ${lang === 'en' ? 'Attempt' : 'চেষ্টা'} ${mainSlot.attempts}`
                              : ''}
                          </p>
                        )}
                        {mainSlot.lastError && (() => {
                          const mainDiag = diagnoseWebfileError(mainSlot.lastError, {
                            ageDays: getPdfSlotAgeDays(
                              mainSlot.uploadedAt,
                              mainSlot.extractedApplicant?.extractedAt || activeProfile.extractedApplicant?.extractedAt,
                              otpTimerNow
                            ),
                            attempts: mainSlot.attempts,
                            maxRetries: activeProfile.maxPdfRetries,
                          });
                          if (!mainDiag) return null;
                          return (
                            <div className="mt-1">
                              <WebfileErrorTooltip
                                lang={lang}
                                diagnostic={mainDiag}
                                align="left"
                                placement="top"
                                onRetry={
                                  mainSlot.status === 'failed' && !isDemoActive && activeIdentityMismatches.length === 0
                                    ? () => onRunPdfUploadQueue(activeProfile.id, true)
                                    : undefined
                                }
                              >
                                <span
                                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium max-w-full ${
                                    mainDiag.severity === 'error'
                                      ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                      : 'bg-amber-500/12 text-amber-800 dark:text-amber-300'
                                  }`}
                                >
                                  <AlertCircle className="h-3 w-3 shrink-0" />
                                  <span className="truncate">{mainSlot.lastError}</span>
                                  <span className="font-mono text-[9px] font-bold uppercase opacity-80 shrink-0">
                                    [{mainDiag.code}]
                                  </span>
                                </span>
                              </WebfileErrorTooltip>
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    {mainSlot.fileName && (
                      <button
                        type="button"
                        onClick={() => handleRemovePdf(0)}
                        title={t.removePdf}
                        className="shrink-0 inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-2 py-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>{t.removePdf}</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {mainSlot.fileId && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleViewPdf(mainSlot, 1, false)}
                          title={lang === 'en' ? 'View PDF #1' : 'PDF #1 দেখুন'}
                          className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-2 py-1 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 cursor-pointer"
                        >
                          <Eye className="h-3 w-3" />
                          <span>{lang === 'en' ? 'View' : 'দেখুন'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(mainSlot, 1)}
                          title={lang === 'en' ? 'Download PDF #1' : 'PDF #1 ডাউনলোড'}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:bg-slate-100 dark:hover:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          <Download className="h-3 w-3" />
                          <span className="hidden sm:inline">{lang === 'en' ? 'Download' : 'ডাউনলোড'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleViewPdf(mainSlot, 1, true)}
                          title={lang === 'en' ? 'Print PDF #1' : 'PDF #1 প্রিন্ট'}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:bg-slate-100 dark:hover:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          <Printer className="h-3 w-3" />
                          <span className="hidden sm:inline">{lang === 'en' ? 'Print' : 'প্রিন্ট'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenPhotoPicker(mainSlot, 1)}
                          title={lang === 'en' ? 'Pick or Crop Applicant Photo' : 'ব্যক্তির ছবি সিলেক্ট বা ক্রপ করুন'}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                        >
                          <Crop className="h-3 w-3" />
                          <span className="hidden sm:inline">{lang === 'en' ? 'Photo' : 'ছবি'}</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={isDemoActive}
                      onClick={() => mainPdfInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <FileUp className="h-3 w-3" />
                      <span>
                        {mainSlot.fileName
                          ? lang === 'en' ? 'Change #1' : '#1 পরিবর্তন'
                          : lang === 'en' ? 'Select #1' : '#1 নির্বাচন'}
                      </span>
                    </button>
                  </div>

                  {(mainSlotApplicant || isMainPdfExtracting || mainPdfError) && (
                    <ApplicantDetailsCard
                      lang={lang}
                      applicant={mainSlotApplicant}
                      extracting={isMainPdfExtracting}
                      error={mainPdfError}
                      variant="slot"
                      onApplyToProfile={handleApplyApplicantToProfile}
                      onRescan={mainSlot.fileId ? () => handleRescanPdfSlot(0) : undefined}
                      onPickPhoto={mainSlot.fileId ? () => handleOpenPhotoPicker(mainSlot, 1) : undefined}
                    />
                  )}
                </div>
              );
            })()}

            {/* Additional Applicant PDFs: Serial #2, #3, #4 */}
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <div>
                  <span>
                    {lang === 'en'
                      ? 'Additional Applicants (Serial #2, #3, #4)'
                      : 'অতিরিক্ত আবেদনকারীর PDF (সিরিয়াল #2, #3, #4)'}
                  </span>
                  <span className="block text-[10px] font-normal text-amber-700 dark:text-amber-300/90 mt-0.5">
                    {lang === 'en'
                      ? 'Mobile number & email must match Main PDF (#1) to upload in this profile.'
                      : 'মেইন পিডিএফ (#1)-এর মোবাইল নাম্বার ও ইমেইল না মিললে এই প্রোফাইলে বাকি ৩টি PDF আপলোড হবে না।'}
                  </span>
                </div>
                <span className="font-mono tabular-nums">
                  {additionalSlots.filter((s) => Boolean(s.fileName)).length}/3
                </span>
              </div>

              <div className="space-y-3">
                {additionalSlots.map((slot, idx) => {
                  const serialNumber = idx + 2; // Strictly 2, 3, 4
                  const key = slotStateKey(activeProfile.id, slot.slotIndex);
                  const slotApplicant =
                    slot.extractedApplicant ||
                    (activeProfile.extractedApplicant?.sourceSlotIndex === slot.slotIndex
                      ? activeProfile.extractedApplicant
                      : null);
                  const isExtracting = Boolean(extractingBySlot[key]);
                  const slotError = extractErrorBySlot[key] || null;
                  const statusText =
                    slot.status === 'uploaded'
                      ? lang === 'en' ? 'Uploaded' : 'আপলোড সম্পন্ন'
                      : slot.status === 'uploading'
                      ? lang === 'en' ? 'Uploading...' : 'আপলোড হচ্ছে...'
                      : slot.status === 'retrying'
                      ? lang === 'en'
                        ? `Retrying (${slot.attempts}/${activeProfile.maxPdfRetries})`
                        : `পুনরায় চেষ্টা (${slot.attempts}/${activeProfile.maxPdfRetries})`
                      : slot.status === 'failed'
                      ? lang === 'en' ? 'Failed' : 'ব্যর্থ'
                      : slot.status === 'queued'
                      ? lang === 'en' ? 'Queued' : 'অপেক্ষমান'
                      : lang === 'en' ? 'Empty slot' : 'খালি স্লট';

                  return (
                    <div
                      key={slot.slotIndex}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#070E17] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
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
                            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                              <span>
                                PDF #{serialNumber} · {statusText}
                              </span>
                              {slot.status === 'uploaded' && (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 font-mono">
                              {slot.fileName ||
                                (lang === 'en'
                                  ? 'No file selected'
                                  : 'কোনো ফাইল নির্বাচন করা হয়নি')}
                            </p>
                            {slot.fileSize > 0 && (
                              <p className="text-[10px] text-slate-400 tabular-nums mt-0.5">
                                {formatBytes(slot.fileSize)}
                                {slot.attempts > 0
                                  ? ` · ${lang === 'en' ? 'Attempt' : 'চেষ্টা'} ${slot.attempts}`
                                  : ''}
                              </p>
                            )}
                            {slot.lastError && (() => {
                              const slotDiag = diagnoseWebfileError(slot.lastError, {
                                ageDays: getPdfSlotAgeDays(
                                  slot.uploadedAt,
                                  slot.extractedApplicant?.extractedAt || activeProfile.extractedApplicant?.extractedAt,
                                  otpTimerNow
                                ),
                                attempts: slot.attempts,
                                maxRetries: activeProfile.maxPdfRetries,
                              });
                              if (!slotDiag) return null;
                              return (
                                <div className="mt-1">
                                  <WebfileErrorTooltip
                                    lang={lang}
                                    diagnostic={slotDiag}
                                    align="left"
                                    placement="top"
                                    onRetry={
                                      slot.status === 'failed' && !isDemoActive && activeIdentityMismatches.length === 0
                                        ? () => onRunPdfUploadQueue(activeProfile.id, true)
                                        : undefined
                                    }
                                  >
                                    <span
                                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium max-w-full ${
                                        slotDiag.severity === 'error'
                                          ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                          : 'bg-amber-500/12 text-amber-800 dark:text-amber-300'
                                      }`}
                                    >
                                      <AlertCircle className="h-3 w-3 shrink-0" />
                                      <span className="truncate">{slot.lastError}</span>
                                      <span className="font-mono text-[9px] font-bold uppercase opacity-80 shrink-0">
                                        [{slotDiag.code}]
                                      </span>
                                    </span>
                                  </WebfileErrorTooltip>
                                </div>
                              );
                            })()}
                          </div>
                        </div>

                        {slot.fileName && (
                          <button
                            type="button"
                            onClick={() => handleRemovePdf(slot.slotIndex)}
                            title={t.removePdf}
                            className="shrink-0 inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-2 py-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>{t.removePdf}</span>
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {slot.fileId && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleViewPdf(slot, serialNumber, false)}
                              title={lang === 'en' ? `View PDF #${serialNumber}` : `PDF #${serialNumber} দেখুন`}
                              className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-2 py-1 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 cursor-pointer"
                            >
                              <Eye className="h-3 w-3" />
                              <span>{lang === 'en' ? 'View' : 'দেখুন'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadPdf(slot, serialNumber)}
                              title={lang === 'en' ? `Download PDF #${serialNumber}` : `PDF #${serialNumber} ডাউনলোড`}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:bg-slate-100 dark:hover:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              <Download className="h-3 w-3" />
                              <span className="hidden sm:inline">{lang === 'en' ? 'Download' : 'ডাউনলোড'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleViewPdf(slot, serialNumber, true)}
                              title={lang === 'en' ? `Print PDF #${serialNumber}` : `PDF #${serialNumber} প্রিন্ট`}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:bg-slate-100 dark:hover:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              <Printer className="h-3 w-3" />
                              <span className="hidden sm:inline">{lang === 'en' ? 'Print' : 'প্রিন্ট'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenPhotoPicker(slot, serialNumber)}
                              title={lang === 'en' ? 'Pick or Crop Applicant Photo' : 'ব্যক্তির ছবি সিলেক্ট বা ক্রপ করুন'}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                            >
                              <Crop className="h-3 w-3" />
                              <span className="hidden sm:inline">{lang === 'en' ? 'Photo' : 'ছবি'}</span>
                            </button>
                          </>
                        )}
                        <label
                          className={`inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            isDemoActive
                              ? 'opacity-45 text-slate-400 cursor-not-allowed'
                              : 'hover:border-emerald-500/50 text-emerald-600 dark:text-emerald-400 cursor-pointer'
                          }`}
                        >
                          <FileUp className="h-3 w-3" />
                          <span>
                            {lang === 'en'
                              ? `Upload PDF #${serialNumber}`
                              : `PDF #${serialNumber} আপলোড`}
                          </span>
                          <input
                            type="file"
                            accept=".pdf,application/pdf"
                            className="hidden"
                            disabled={isDemoActive}
                            onChange={(e) => {
                              handlePdfPick(slot.slotIndex, e.target.files?.[0] || null);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>

                      {/* Per-Card Extracted Applicant Photo & Copyable Info */}
                      {(slotApplicant || isExtracting || slotError) && (
                        <ApplicantDetailsCard
                          lang={lang}
                          applicant={slotApplicant}
                          extracting={isExtracting}
                          error={slotError}
                          variant="slot"
                          onApplyToProfile={handleApplyApplicantToProfile}
                          onRescan={
                            slot.fileId ? () => handleRescanPdfSlot(slot.slotIndex) : undefined
                          }
                          onPickPhoto={
                            slot.fileId ? () => handleOpenPhotoPicker(slot, serialNumber) : undefined
                          }
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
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
              <div className="flex items-center gap-2 flex-wrap">
                {!(activeProfile.isDemo || activeProfile.id === DEMO_PROFILE_ID) &&
                  realProfiles.length > 1 &&
                  activeProfile.preferredDates.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const datesToCopy = [...activeProfile.preferredDates].sort();
                        let updatedCount = 0;
                        for (const target of realProfiles) {
                          if (target.id === activeProfile.id) continue;
                          onUpdateProfile({...target, preferredDates: datesToCopy});
                          updatedCount += 1;
                        }
                        if (updatedCount > 0) {
                          onLog(
                            'success',
                            `Copied ${datesToCopy.length} preferred date(s) from ${activeProfile.label} to ${updatedCount} other profile(s).`,
                            `${activeProfile.label}-এর ${datesToCopy.length}টি পছন্দের তারিখ অন্য ${updatedCount}টি প্রোফাইলে কপি হয়েছে।`
                          );
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer whitespace-nowrap"
                    >
                      <Copy className="h-3 w-3 shrink-0" />
                      <span>
                        {lang === 'en' ? 'Apply to All Profiles' : 'সব প্রোফাইলে কপি করুন'}
                      </span>
                    </button>
                  )}
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {activeProfile.preferredDates.length} {lang === 'en' ? 'selected' : 'নির্বাচিত'}
                </span>
              </div>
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
      )}

      <PdfPreviewModal
        open={Boolean(previewPdf)}
        lang={lang}
        fileId={previewPdf?.fileId || null}
        fileName={previewPdf?.fileName || null}
        fileSize={previewPdf?.fileSize || 0}
        serialNumber={previewPdf?.serialNumber || 1}
        autoPrint={Boolean(previewPdf?.autoPrint)}
        onClose={() => setPreviewPdf(null)}
      />

      <PdfPhotoCropModal
        open={Boolean(photoCropTarget)}
        lang={lang}
        fileId={photoCropTarget?.fileId || null}
        fileName={photoCropTarget?.fileName || null}
        serialNumber={photoCropTarget?.serialNumber || 1}
        onSelectPhoto={handleSavePickedPhoto}
        onClose={() => setPhotoCropTarget(null)}
      />

      <BulkPdfImportModal
        open={bulkPdfOpen}
        lang={lang}
        existingProfiles={realProfiles}
        onClose={() => setBulkPdfOpen(false)}
        onCommitProfiles={onBulkCreateOrMergeProfiles}
        onLog={onLog}
      />

      {pendingImportPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-amber-500/45 bg-white dark:bg-[#0D1624] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-amber-500/10">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <AlertTriangle className="h-4.5 w-4.5 text-amber-500 shrink-0" />
                  <span>
                    {lang === 'en'
                      ? 'Duplicate Profiles Detected Before Import'
                      : 'ইমপোর্টের আগে ডুপ্লিকেট প্রোফাইল শনাক্ত'}
                  </span>
                </h3>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  {lang === 'en'
                    ? `${pendingImportPreview.duplicates.length} match(es) existing profiles and ${pendingImportPreview.unique.length} unique profile(s) are new. Merging preserves existing PDFs, cookies & vault links.`
                    : `${pendingImportPreview.duplicates.length}টি প্রোফাইল আগেরগুলোর সাথে মিলে গেছে এবং ${pendingImportPreview.unique.length}টি নতুন। মার্জ করলে আগের PDF, কুকি ও ভল্ট লিংক অক্ষত থাকবে।`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingImportPreview(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 flex-1">
              {pendingImportPreview.duplicates.map((dup, idx) => (
                <div
                  key={`${dup.existing.id}-${idx}`}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                      {dup.incoming.applicantName || dup.incoming.label}
                      <span className="mx-1.5 text-slate-400">→</span>
                      <span className="text-emerald-700 dark:text-emerald-300">
                        {dup.existing.applicantName || dup.existing.label}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      {dup.matchedValue}
                    </div>
                  </div>
                  <span className="rounded-md border border-amber-500/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300 whitespace-nowrap">
                    {dup.matchedField === 'passport'
                      ? lang === 'en'
                        ? 'Passport'
                        : 'পাসপোর্ট'
                      : dup.matchedField === 'bgdr'
                      ? 'BGDR'
                      : dup.matchedField === 'phone'
                      ? lang === 'en'
                        ? 'Phone'
                        : 'মোবাইল'
                      : lang === 'en'
                      ? 'Email'
                      : 'ইমেইল'}
                  </span>
                </div>
              ))}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#08101C] flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const {all} = pendingImportPreview;
                  onImportProfiles(all);
                  const msg =
                    lang === 'en'
                      ? `Imported all ${all.length} profile(s) as new.`
                      : `সব ${all.length}টি প্রোফাইল নতুন হিসেবে ইমপোর্ট হয়েছে।`;
                  setJsonFeedback({ok: true, text: msg});
                  onLog('success', msg, msg);
                  setPendingImportPreview(null);
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {lang === 'en' ? 'Import All as New' : 'সব নতুন হিসেবে ইমপোর্ট'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const {unique} = pendingImportPreview;
                  if (unique.length > 0) {
                    onImportProfiles(unique);
                  }
                  const msg =
                    lang === 'en'
                      ? `Skipped duplicates and imported ${unique.length} unique profile(s).`
                      : `ডুপ্লিকেট বাদ দিয়ে ${unique.length}টি নতুন প্রোফাইল ইমপোর্ট হয়েছে।`;
                  setJsonFeedback({ok: true, text: msg});
                  onLog('success', msg, msg);
                  setPendingImportPreview(null);
                }}
                className="rounded-lg border border-amber-500/45 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-1.5 text-xs font-bold text-amber-800 dark:text-amber-300 cursor-pointer"
              >
                {lang === 'en'
                  ? `Skip Duplicates (${pendingImportPreview.unique.length})`
                  : `ডুপ্লিকেট বাদ (${pendingImportPreview.unique.length})`}
              </button>
              <button
                type="button"
                onClick={() => {
                  const {unique, duplicates} = pendingImportPreview;
                  const updatedProfiles = duplicates.map((d) =>
                    mergeImportedProfile(d.existing, d.incoming)
                  );
                  onBulkCreateOrMergeProfiles({newProfiles: unique, updatedProfiles});
                  const msg =
                    lang === 'en'
                      ? `Merged ${updatedProfiles.length} duplicate(s) and imported ${unique.length} new profile(s).`
                      : `${updatedProfiles.length}টি ডুপ্লিকেট মার্জ এবং ${unique.length}টি নতুন প্রোফাইল ইমপোর্ট হয়েছে।`;
                  setJsonFeedback({ok: true, text: msg});
                  onLog('success', msg, msg);
                  setPendingImportPreview(null);
                }}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                {lang === 'en'
                  ? `Merge (${pendingImportPreview.duplicates.length}) + Import (${pendingImportPreview.unique.length})`
                  : `মার্জ (${pendingImportPreview.duplicates.length}) + নতুন (${pendingImportPreview.unique.length})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
