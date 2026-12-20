import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FolderUp,
  Loader2,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import {useMemo, useRef, useState} from 'react';
import {createDefaultProfile, DEMO_PROFILE_ID, IVAC_MISSIONS} from '../data/ivacCatalog';
import type {ApplicantPdfDetails, Language, ProfileSettings, WebfileSlot} from '../types';
import {
  computeBlobSha256,
  extractApplicantFromPdf,
  matchProfileFieldsFromApplicant,
  normalizeDateToIso,
  normalizeEmailForMatch,
  normalizeMobileForMatch,
} from '../utils/pdfExtractor';
import {formatBytes, savePdfFile} from '../utils/pdfStore';
import {syncProfileLabel} from '../utils/profileLabel';

interface ExtractedPdfItem {
  id: string;
  file: File;
  fileName: string;
  fileSize: number;
  fileHash: string;
  status: 'extracting' | 'ready' | 'error' | 'duplicate';
  error?: string;
  details?: ApplicantPdfDetails;
}

interface PlannedProfileGroup {
  key: string;
  targetExistingId: string | null;
  targetExistingLabel: string | null;
  items: ExtractedPdfItem[];
  mobileNo: string;
  email: string;
  primaryName: string;
  visaLabel: string;
  missionLabel: string;
  photoDataUrl: string | null;
}

interface BulkPdfImportModalProps {
  open: boolean;
  lang: Language;
  existingProfiles: ProfileSettings[];
  onClose: () => void;
  onCommitProfiles: (result: {
    newProfiles: ProfileSettings[];
    updatedProfiles: ProfileSettings[];
  }) => void;
  onLog: (level: 'info' | 'success' | 'warn' | 'error' | 'upload', en: string, bn: string) => void;
}

export function BulkPdfImportModal({
  open,
  lang,
  existingProfiles,
  onClose,
  onCommitProfiles,
  onLog,
}: BulkPdfImportModalProps) {
  const [items, setItems] = useState<ExtractedPdfItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [mergeIntoExisting, setMergeIntoExisting] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const realExistingProfiles = useMemo(
    () => existingProfiles.filter((p) => !p.isDemo && p.id !== DEMO_PROFILE_ID),
    [existingProfiles]
  );

  // Build hash set of already-stored PDFs across existing profiles
  const existingHashes = useMemo(() => {
    const set = new Set<string>();
    for (const p of realExistingProfiles) {
      for (const w of p.webfiles) {
        if (w.fileHash) set.add(w.fileHash);
      }
    }
    return set;
  }, [realExistingProfiles]);

  const handleFilesAdded = async (fileList: FileList | File[]) => {
    const pdfs = Array.from(fileList).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdfs.length === 0) return;

    const currentHashes = new Set<string>([
      ...existingHashes,
      ...items.map((it) => it.fileHash).filter(Boolean),
    ]);

    const queued: ExtractedPdfItem[] = [];
    for (const file of pdfs) {
      const id = `bulk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const fileHash = await computeBlobSha256(file);
      if (fileHash && currentHashes.has(fileHash)) {
        queued.push({
          id,
          file,
          fileName: file.name,
          fileSize: file.size,
          fileHash,
          status: 'duplicate',
          error:
            lang === 'en'
              ? 'Already uploaded (duplicate file skipped)'
              : 'ইতিমধ্যে আপলোড করা আছে (ডুপ্লিকেট বাদ দেওয়া হয়েছে)',
        });
        continue;
      }
      if (fileHash) currentHashes.add(fileHash);
      queued.push({
        id,
        file,
        fileName: file.name,
        fileSize: file.size,
        fileHash,
        status: 'extracting',
      });
    }

    setItems((prev) => [...prev, ...queued]);

    // Extract in controlled concurrency (2 at a time) for speed without browser freeze
    const toExtract = queued.filter((q) => q.status === 'extracting');
    const concurrency = 2;
    let cursor = 0;

    const worker = async () => {
      while (cursor < toExtract.length) {
        const current = toExtract[cursor++];
        try {
          const details = await extractApplicantFromPdf(current.file, current.fileName, 0);
          setItems((prev) =>
            prev.map((it) =>
              it.id === current.id ? {...it, status: 'ready', details} : it
            )
          );
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : lang === 'en'
              ? 'PDF scan failed'
              : 'PDF স্ক্যান করা যায়নি';
          setItems((prev) =>
            prev.map((it) =>
              it.id === current.id ? {...it, status: 'error', error: msg} : it
            )
          );
        }
      }
    };

    await Promise.all(Array.from({length: Math.min(concurrency, toExtract.length)}, () => worker()));
  };

  // Group extracted ready PDFs strictly by normalized (mobile + email) up to 4 PDFs per profile
  const plannedGroups = useMemo<PlannedProfileGroup[]>(() => {
    const readyItems = items.filter((it) => it.status === 'ready' && it.details);
    if (readyItems.length === 0) return [];

    // Bucket by contact key
    const buckets = new Map<string, ExtractedPdfItem[]>();
    for (const item of readyItems) {
      const d = item.details!;
      const normPhone = normalizeMobileForMatch(d.mobileNo);
      const normEmail = normalizeEmailForMatch(d.email);
      // If both mobile & email exist, group together; if missing either, keep isolated per PDF so rule #1 is never violated
      const contactKey =
        normPhone && normEmail ? `${normPhone}|${normEmail}` : `single:${item.id}`;
      const list = buckets.get(contactKey) || [];
      list.push(item);
      buckets.set(contactKey, list);
    }

    const groups: PlannedProfileGroup[] = [];
    for (const [contactKey, groupItems] of buckets.entries()) {
      let remaining = [...groupItems];

      // Check if an existing profile matches the exact mobile + email AND has free slots (< 4)
      if (mergeIntoExisting && !contactKey.startsWith('single:')) {
        const [normPhone, normEmail] = contactKey.split('|');
        const matchingProfile = realExistingProfiles.find((p) => {
          const mainInfo = p.webfiles?.[0]?.extractedApplicant || p.extractedApplicant;
          const pPhone = normalizeMobileForMatch(mainInfo?.mobileNo || p.phone);
          const pEmail = normalizeEmailForMatch(mainInfo?.email || p.email);
          const freeSlots = p.webfiles.filter((w) => !w.fileName && !w.fileId).length;
          return pPhone === normPhone && pEmail === normEmail && freeSlots > 0;
        });

        if (matchingProfile) {
          const freeSlots = matchingProfile.webfiles.filter((w) => !w.fileName && !w.fileId).length;
          const forExisting = remaining.slice(0, freeSlots);
          remaining = remaining.slice(freeSlots);
          const first = forExisting[0]?.details;
          const matched = first ? matchProfileFieldsFromApplicant(first) : null;
          groups.push({
            key: `merge:${matchingProfile.id}`,
            targetExistingId: matchingProfile.id,
            targetExistingLabel: matchingProfile.label,
            items: forExisting,
            mobileNo: first?.mobileNo || matchingProfile.phone,
            email: first?.email || matchingProfile.email,
            primaryName:
              matchingProfile.applicantName || first?.fullName || matchingProfile.label,
            visaLabel:
              (lang === 'bn' ? matched?.visaLabelBn : matched?.visaLabelEn) ||
              first?.visaCategory ||
              matchingProfile.visaCategory,
            missionLabel:
              (lang === 'bn' ? matched?.missionLabelBn : matched?.missionLabelEn) ||
              matchingProfile.missionId,
            photoDataUrl:
              matchingProfile.extractedApplicant?.photoDataUrl ||
              first?.photoDataUrl ||
              null,
          });
        }
      }

      // Chunk remaining items into groups of max 4 PDFs per profile
      let chunkIdx = 0;
      while (remaining.length > 0) {
        const chunk = remaining.slice(0, 4);
        remaining = remaining.slice(4);
        const first = chunk[0]?.details;
        const matched = first ? matchProfileFieldsFromApplicant(first) : null;
        groups.push({
          key: `new:${contactKey}:${chunkIdx++}`,
          targetExistingId: null,
          targetExistingLabel: null,
          items: chunk,
          mobileNo: first?.mobileNo || '',
          email: first?.email || '',
          primaryName: first?.fullName || chunk[0].fileName.replace(/\.pdf$/i, ''),
          visaLabel:
            (lang === 'bn' ? matched?.visaLabelBn : matched?.visaLabelEn) ||
            first?.visaCategory ||
            '—',
          missionLabel:
            (lang === 'bn' ? matched?.missionLabelBn : matched?.missionLabelEn) || 'Dhaka',
          photoDataUrl:
            chunk.find((c) => c.details?.photoDataUrl)?.details?.photoDataUrl || null,
        });
      }
    }

    return groups;
  }, [items, lang, mergeIntoExisting, realExistingProfiles]);

  const extractingCount = items.filter((it) => it.status === 'extracting').length;
  const readyCount = items.filter((it) => it.status === 'ready').length;

  const handleCommit = async () => {
    if (plannedGroups.length === 0 || extractingCount > 0 || committing) return;
    setCommitting(true);
    try {
      const newProfiles: ProfileSettings[] = [];
      const updatedProfiles: ProfileSettings[] = [];
      let profileCounter = realExistingProfiles.length + 1;

      for (const group of plannedGroups) {
        if (group.targetExistingId) {
          const existing = realExistingProfiles.find((p) => p.id === group.targetExistingId);
          if (!existing) continue;
          const nextWebfiles: WebfileSlot[] = existing.webfiles.map((w) => ({...w}));
          for (const item of group.items) {
            const emptySlot = nextWebfiles.find((w) => !w.fileName && !w.fileId);
            if (!emptySlot) break;
            const fileId = `pdf-${existing.id}-s${emptySlot.slotIndex}-${Date.now()}-${Math.random()
              .toString(36)
              .slice(2, 6)}`;
            await savePdfFile(fileId, item.file);
            emptySlot.fileId = fileId;
            emptySlot.fileName = item.fileName;
            emptySlot.fileSize = item.fileSize;
            emptySlot.fileHash = item.fileHash;
            emptySlot.uploadedAt = new Date().toISOString();
            emptySlot.status = 'queued';
            emptySlot.attempts = 0;
            emptySlot.lastError = null;
            emptySlot.extractedApplicant = item.details
              ? {...item.details, sourceSlotIndex: emptySlot.slotIndex}
              : null;
          }
          updatedProfiles.push(syncProfileLabel({...existing, webfiles: nextWebfiles}));
        } else {
          const base = createDefaultProfile(profileCounter++);
          const mainItem = group.items[0];
          const mainInfo = mainItem.details!;
          const matched = matchProfileFieldsFromApplicant(mainInfo);
          const mission =
            IVAC_MISSIONS.find((m) => m.id === matched.missionId) || IVAC_MISSIONS[0];
          const centerId =
            matched.centerId && mission.centers.some((c) => c.id === matched.centerId)
              ? matched.centerId
              : mission.centers[0]?.id || base.centerId;

          const nextWebfiles: WebfileSlot[] = base.webfiles.map((w) => ({...w}));
          for (let i = 0; i < Math.min(4, group.items.length); i++) {
            const item = group.items[i];
            const fileId = `pdf-${base.id}-s${i}-${Date.now()}-${Math.random()
              .toString(36)
              .slice(2, 6)}`;
            await savePdfFile(fileId, item.file);
            nextWebfiles[i] = {
              ...nextWebfiles[i],
              fileId,
              fileName: item.fileName,
              fileSize: item.fileSize,
              fileHash: item.fileHash,
              uploadedAt: new Date().toISOString(),
              status: 'queued',
              attempts: 0,
              lastError: null,
              extractedApplicant: item.details
                ? {...item.details, sourceSlotIndex: i}
                : null,
            };
          }

          const created = syncProfileLabel({
            ...base,
            applicantName: mainInfo.fullName || base.applicantName,
            dateOfBirth: normalizeDateToIso(mainInfo.dateOfBirth) || base.dateOfBirth || '',
            phone: mainInfo.mobileNo || base.phone,
            email: mainInfo.email || base.email,
            portalUserNote: mainInfo.bgdrNo
              ? `BGDR: ${mainInfo.bgdrNo}${mainInfo.passportNo ? ` | Passport: ${mainInfo.passportNo}` : ''}`
              : base.portalUserNote,
            missionId: mission.id,
            centerId,
            visaCategory: matched.visaCategory || base.visaCategory,
            webfiles: nextWebfiles,
            extractedApplicant: {...mainInfo, sourceSlotIndex: 0},
          });
          newProfiles.push(created);
        }
      }

      onCommitProfiles({newProfiles, updatedProfiles});
      onLog(
        'success',
        `Bulk PDF import complete: ${newProfiles.length} new profile(s) created, ${updatedProfiles.length} existing profile(s) updated from ${readyCount} PDF(s).`,
        `বাল্ক PDF ইমপোর্ট সম্পন্ন: ${readyCount}টি PDF থেকে ${newProfiles.length}টি নতুন প্রোফাইল তৈরি এবং ${updatedProfiles.length}টি প্রোফাইল আপডেট হয়েছে।`
      );
      setItems([]);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Bulk import failed';
      onLog('error', `Bulk PDF import error: ${msg}`, `বাল্ক PDF ইমপোর্ট ত্রুটি: ${msg}`);
    } finally {
      setCommitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'en' ? 'Bulk PDF Profile Creator' : 'বাল্ক PDF প্রোফাইল তৈরি'}
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1624] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FolderUp className="h-5 w-5 text-emerald-500 shrink-0" />
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {lang === 'en'
                  ? 'Bulk Drop Multiple PDFs — Auto-Create & Group Profiles'
                  : 'একসাথে একাধিক PDF ড্রপ — অটো প্রোফাইল তৈরি ও গ্রুপিং'}
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              {lang === 'en'
                ? 'PDFs with the exact same Mobile + Email are grouped into one profile (up to 4 PDFs). Different Mobile or Email automatically creates a separate profile.'
                : 'একই মোবাইল ও ইমেলের PDF গুলো (সর্বোচ্চ ৪টি) অটো ১ প্রোফাইলে যুক্ত হবে; ভিন্ন মোবাইল/ইমেল হলে আলাদা প্রোফাইল তৈরি হবে।'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Drag-and-Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (e.dataTransfer.files?.length) {
                void handleFilesAdded(e.dataTransfer.files);
              }
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer ${
              dragging
                ? 'border-emerald-500 bg-emerald-500/10'
                : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-[#08101C] hover:border-emerald-500/60'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void handleFilesAdded(e.target.files);
                }
                e.target.value = '';
              }}
            />
            <FolderUp className="h-8 w-8 mx-auto text-emerald-500" />
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'en'
                ? 'Drop multiple IVAC Webfile PDFs here, or click to browse'
                : 'এখানে একসাথে অনেকগুলো IVAC PDF ড্রপ করুন অথবা ক্লিক করে সিলেক্ট করুন'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'en'
                ? 'Auto-extracts Name, BGDR, Passport, Mobile, Email, Visa Category, Mission & Photo'
                : 'নাম, BGDR, পাসপোর্ট, মোবাইল, ইমেল, ভিসা ক্যাটাগরি, মিশন ও ছবি অটো স্ক্যান হবে'}
            </p>
          </div>

          {/* Merge option + Scanned Files List */}
          {items.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                  <span>
                    {lang === 'en' ? 'Files:' : 'ফাইল:'}{' '}
                    <strong className="text-slate-900 dark:text-slate-100">{items.length}</strong>
                  </span>
                  <span>·</span>
                  <span>
                    {lang === 'en' ? 'Ready:' : 'প্রস্তুত:'}{' '}
                    <strong className="text-emerald-600 dark:text-emerald-400">{readyCount}</strong>
                  </span>
                  {extractingCount > 0 && (
                    <>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-400">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        {lang === 'en'
                          ? `Scanning ${extractingCount}...`
                          : `স্ক্যান হচ্ছে ${extractingCount}...`}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mergeIntoExisting}
                      onChange={(e) => setMergeIntoExisting(e.target.checked)}
                      className="h-3.5 w-3.5 accent-emerald-600 cursor-pointer"
                    />
                    <span>
                      {lang === 'en'
                        ? 'Auto-merge matching Mobile + Email into existing profiles'
                        : 'একই মোবাইল ও ইমেল থাকলে আগের প্রোফাইলে যুক্ত করুন'}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setItems([])}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{lang === 'en' ? 'Clear All' : 'সব মুছুন'}</span>
                  </button>
                </div>
              </div>

              {/* Per-file extraction status */}
              <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden max-h-44 overflow-y-auto">
                {items.map((it) => (
                  <div
                    key={it.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs bg-white dark:bg-[#0B1422]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {it.status === 'extracting' ? (
                        <Loader2 className="h-3.5 w-3.5 text-cyan-500 animate-spin shrink-0" />
                      ) : it.status === 'ready' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                      )}
                      <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {it.fileName}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                        {formatBytes(it.fileSize)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {it.status === 'ready' && it.details && (
                        <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate max-w-[240px]">
                          {it.details.fullName || 'Applicant'} · {it.details.mobileNo || 'No mobile'}
                        </span>
                      )}
                      {it.error && (
                        <span className="text-[11px] text-amber-700 dark:text-amber-300">
                          {it.error}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))}
                        className="text-slate-400 hover:text-rose-500 cursor-pointer"
                        aria-label="Remove file"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Grouped Profile Preview */}
              {plannedGroups.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                    <Users className="h-4 w-4 text-emerald-500" />
                    <span>
                      {lang === 'en'
                        ? `Auto-Grouped Preview (${plannedGroups.length} profile action${
                            plannedGroups.length > 1 ? 's' : ''
                          })`
                        : `অটো-গ্রুপিং প্রিভিউ (${plannedGroups.length}টি প্রোফাইল প্রস্তুত)`}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                    {plannedGroups.map((grp, idx) => (
                      <div
                        key={grp.key}
                        className="flex items-center gap-3 px-3.5 py-2.5 bg-slate-50/70 dark:bg-[#09121F]"
                      >
                        <div className="h-11 w-9 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-[#070E17] overflow-hidden shrink-0 flex items-center justify-center">
                          {grp.photoDataUrl ? (
                            <img
                              src={grp.photoDataUrl}
                              alt={grp.primaryName}
                              className="h-full w-full object-cover object-top"
                            />
                          ) : (
                            <User className="h-4 w-4 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                              {grp.targetExistingId
                                ? `${lang === 'en' ? 'Merge into' : 'যুক্ত হবে:'} ${grp.targetExistingLabel}`
                                : `${lang === 'en' ? 'New Profile' : 'নতুন প্রোফাইল'} #${idx + 1} · ${grp.primaryName}`}
                            </span>
                            <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              · {grp.items.length} PDF
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              · {grp.visaLabel} · {grp.missionLabel}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                            <span>{grp.mobileNo || (lang === 'en' ? 'No mobile' : 'মোবাইল নেই')}</span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{grp.email || (lang === 'en' ? 'No email' : 'ইমেল নেই')}</span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate text-slate-500">
                              {grp.items.map((x) => x.details?.fullName || x.fileName).join(', ')}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0A1320]">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'en'
              ? 'All PDFs are stored locally in your browser IndexedDB.'
              : 'সব PDF আপনার ব্রাউজারের লোকাল IndexedDB-তে নিরাপদে সংরক্ষিত হবে।'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {lang === 'en' ? 'Cancel' : 'বাতিল'}
            </button>
            <button
              type="button"
              onClick={() => void handleCommit()}
              disabled={plannedGroups.length === 0 || extractingCount > 0 || committing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-4 py-2 text-xs font-bold text-white dark:text-slate-950 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              {committing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>
                {lang === 'en'
                  ? `Create / Update ${plannedGroups.length} Profile${plannedGroups.length === 1 ? '' : 's'}`
                  : `${plannedGroups.length}টি প্রোফাইল তৈরি / আপডেট করুন`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
