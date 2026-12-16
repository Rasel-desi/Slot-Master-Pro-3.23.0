import {Copy, Crop, Download, Eye, FileText, FileUp, Loader2, Pencil, Plus, Printer, RefreshCw, Search, Share2, Trash2, CheckCircle2, AlertCircle, CalendarDays, Upload, X} from 'lucide-react';
import {COPY} from '../data/i18n';
import {createDefaultProfile, DEFAULT_AVAILABLE_DATES, IVAC_MISSIONS, PAYMENT_PROVIDERS, VISA_CATEGORIES} from '../data/ivacCatalog';
import type {Language, PaymentProvider, ProfileSettings, VaultCredential, WebfileSlot} from '../types';
import {formatBytes, savePdfFile, getPdfFile, deletePdfFile} from '../utils/pdfStore';
import {computeBlobSha256, extractApplicantFromPdf, matchProfileFieldsFromApplicant, normalizeDateToIso} from '../utils/pdfExtractor';
import {ApplicantDetailsCard} from './ApplicantDetailsCard';
import {PdfPreviewModal} from './PdfPreviewModal';
import {PdfPhotoCropModal} from './PdfPhotoCropModal';
import {useEffect, useMemo, useRef, useState} from 'react';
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
  onImportProfiles: (imported: ProfileSettings[]) => void;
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
  onImportProfiles,
  onRunPdfUploadQueue,
  onDownloadSlip,
  onShareSlip,
  onLog,
}: ProfilesManagerProps) {
  const t = COPY[lang];
  const [newDateInput, setNewDateInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [jsonFeedback, setJsonFeedback] = useState<{ok: boolean; text: string} | null>(null);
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

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter((p) => {
      const mission = IVAC_MISSIONS.find((m) => m.id === p.missionId);
      const haystack = [
        p.label,
        p.applicantName,
        p.phone,
        p.email,
        p.portalUserNote,
        p.dateOfBirth || '',
        mission?.nameEn || '',
        mission?.nameBn || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [profiles, searchQuery]);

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
    const normalizedDob = normalizeDateToIso(info.dateOfBirth);
    const updated: ProfileSettings = {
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

  const slotStateKey = (profileId: string, slotIndex: number) => `${profileId}:${slotIndex}`;

  const runExtraction = async (
    targetProfileId: string,
    slotIndex: number,
    fileBlob: Blob,
    fileName: string,
    expectedFileId: string,
    baseProfileOverride?: ProfileSettings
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
          onUpdateProfile(withSlotData);
          if (activeProfileRef.current.id === targetProfileId) {
            activeProfileRef.current = withSlotData;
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
        (fastPartial) => applySlotInfo(fastPartial, true)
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

    const targetProfile = activeProfileRef.current;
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

      const previousSlot = targetProfile.webfiles[slotIndex];
      const fileId = `pdf-${targetProfile.id}-${slotIndex}-${Date.now()}`;
      await savePdfFile(fileId, file);
      if (previousSlot?.fileId) {
        deletePdfFile(previousSlot.fileId).catch(() => {});
      }

      const updatedSlots = targetProfile.webfiles.map((slot) =>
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
              maxRetries: targetProfile.maxPdfRetries,
              lastError: null,
              extractedApplicant: null,
            }
          : slot
      );
      const nextProfile: ProfileSettings = {...targetProfile, webfiles: updatedSlots};
      onUpdateProfile(nextProfile);
      activeProfileRef.current = nextProfile;
      onLog(
        'upload',
        `Saved PDF #${slotIndex + 1}: ${file.name} (${formatBytes(file.size)}) — extracting details...`,
        `PDF #${slotIndex + 1} সংরক্ষিত হয়েছে: ${file.name} (${formatBytes(file.size)}) — তথ্য পড়া হচ্ছে...`
      );
      await runExtraction(targetProfile.id, slotIndex, file, file.name, fileId, nextProfile);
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
      preferredSlot.fileId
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
    const shouldClearMain =
      slotIndex === 0 || latest.extractedApplicant?.sourceSlotIndex === slotIndex;
    const key = slotStateKey(latest.id, slotIndex);
    setExtractErrorBySlot((prev) => ({...prev, [key]: null}));
    setExtractingBySlot((prev) => ({...prev, [key]: false}));
    const nextProfile: ProfileSettings = {
      ...latest,
      webfiles: updatedSlots,
      extractedApplicant: shouldClearMain ? null : latest.extractedApplicant,
    };
    activeProfileRef.current = nextProfile;
    onUpdateProfile(nextProfile);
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
    const payload = {
      format: 'slot-master-pro-profiles-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      profiles: profiles.map((p) => ({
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
            label: typeof item.label === 'string' && item.label.trim() ? item.label.trim() : base.label,
            applicantName: typeof item.applicantName === 'string' ? item.applicantName : '',
            dateOfBirth: normalizeDateToIso(typeof item.dateOfBirth === 'string' ? item.dateOfBirth : ''),
            email: typeof item.email === 'string' ? item.email : '',
            phone: typeof item.phone === 'string' ? item.phone : '',
            portalUserNote: typeof item.portalUserNote === 'string' ? item.portalUserNote : '',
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
            onClick={handleExportProfilesJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{lang === 'en' ? 'Export JSON' : 'JSON এক্সপোর্ট'}</span>
          </button>
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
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
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-4 py-2 text-xs md:text-sm font-semibold text-white dark:text-slate-950 transition-colors cursor-pointer"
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

      {/* Main Split: Profile List + Editor */}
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
            <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400 px-0.5">
              <span>
                {filteredProfiles.length}/{profiles.length}{' '}
                {lang === 'en' ? 'profiles' : 'টি প্রোফাইল'}
              </span>
              {searchQuery && (
                <span>{lang === 'en' ? 'Filtered' : 'ফিল্টারড'}</span>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredProfiles.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {lang === 'en'
                  ? 'No matching profiles found.'
                  : 'খোঁজার সাথে কোনো প্রোফাইল মেলেনি।'}
              </p>
            ) : (
              filteredProfiles.map((p) => {
                const active = p.id === activeProfile.id;
                const confirmingDelete = pendingDeleteId === p.id;
                const mission = IVAC_MISSIONS.find((m) => m.id === p.missionId);
                const pdfReady = p.webfiles.filter((w) => w.status === 'uploaded').length;
                const pdfTotal = p.webfiles.filter((w) => Boolean(w.fileName)).length;
                return (
                  <div
                    key={p.id}
                    onClick={() => {
                      onSelectProfile(p.id);
                      if (pendingDeleteId && pendingDeleteId !== p.id) {
                        setPendingDeleteId(null);
                      }
                    }}
                    className={`p-4 cursor-pointer transition-all duration-300 ease-out ${
                      active
                        ? 'bg-emerald-500/8 dark:bg-emerald-500/12 inset-shadow-xs'
                        : 'hover:bg-slate-50/90 dark:hover:bg-slate-800/50 hover:pl-4.5'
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
                          onClick={() => focusEditProfile(p.id)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-cyan-600 dark:hover:text-cyan-400 hover:bg-cyan-500/10 cursor-pointer"
                          title={lang === 'en' ? 'Edit Profile' : 'প্রোফাইল এডিট'}
                          aria-label={`Edit ${p.label}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateProfile(p.id)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 cursor-pointer"
                          title={t.duplicate}
                          aria-label={`Clone ${p.label}`}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        {profiles.length > 1 && (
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

                    {confirmingDelete && profiles.length > 1 && (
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
                    className="mt-2.5 pt-2.5 border border-emerald-500/30 rounded-lg bg-emerald-50/65 dark:bg-emerald-950/30 px-2.5 py-2 flex flex-wrap items-center justify-between gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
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
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onDownloadSlip(p)}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-2.5 py-1 text-[10px] font-bold text-white dark:text-slate-950 shadow-xs cursor-pointer transition-colors"
                      >
                        <Download className="h-3 w-3" />
                        <span>{lang === 'en' ? 'Payment Slip' : 'পেমেন্ট স্লিপ'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onShareSlip(p)}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-white/85 dark:bg-[#0D1624] hover:bg-emerald-100 dark:hover:bg-emerald-900/40 px-2 py-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer transition-colors"
                        title={lang === 'en' ? 'Share Slip' : 'স্লিপ শেয়ার'}
                      >
                        <Share2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
            )}
          </div>
        </aside>

        {/* Right: Active Profile Settings + 4 PDFs */}
        <div className="lg:col-span-8 space-y-6">
          {/* Core Identity & Mission */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] p-5 md:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'en' ? 'Profile Details & Mission Auto-Selection' : 'প্রোফাইল তথ্য ও স্বয়ংক্রিয় মিশন নির্বাচন'}
              </h3>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#070E17] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                <span className="text-slate-500 dark:text-slate-400">
                  {lang === 'en' ? 'Label:' : 'প্রোফাইল লেবেল:'}
                </span>
                <span className="truncate max-w-[180px]">{activeProfile.label || (lang === 'en' ? 'Untitled' : 'নামহীন')}</span>
              </span>
            </div>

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
                      isMainPdfExtracting
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 cursor-wait'
                        : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 cursor-pointer'
                    }`}
                    title={
                      lang === 'en'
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
                      disabled={isMainPdfExtracting}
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
                  value={activeProfile.email}
                  onChange={(e) => handleField('email', e.target.value)}
                  placeholder="applicant@example.com"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#070E17] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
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
                  onClick={() => onRunPdfUploadQueue(activeProfile.id, false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-950 transition-colors cursor-pointer"
                >
                  <FileUp className="h-3.5 w-3.5" />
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
                        {mainSlot.lastError && (
                          <p className="text-[11px] text-rose-500 mt-1 flex items-center gap-1">
                            <AlertCircle className="h-3 w-3 shrink-0" />
                            <span className="truncate">{mainSlot.lastError}</span>
                          </p>
                        )}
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
                      onClick={() => mainPdfInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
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
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <span>
                  {lang === 'en'
                    ? 'Additional Applicants (Serial #2, #3, #4)'
                    : 'অতিরিক্ত আবেদনকারীর PDF (সিরিয়াল #2, #3, #4)'}
                </span>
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
                            {slot.lastError && (
                              <p className="text-[11px] text-rose-500 mt-1 flex items-center gap-1">
                                <AlertCircle className="h-3 w-3 shrink-0" />
                                <span className="truncate">{slot.lastError}</span>
                              </p>
                            )}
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
                        <label className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1624] hover:border-emerald-500/50 px-2.5 py-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 cursor-pointer transition-colors">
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
    </div>
  );
}
